import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ClockFace } from './src/clock/ClockFace';
import { useClock } from './src/clock/useClock';
import { EntityStates } from './src/ha/HaClient';
import {
  cameraSideEntity,
  cameraSideOption,
  lookEntityIds,
  lookPatchFromHa,
  lookServiceCalls,
} from './src/ha/lookEntities';
import { useHomeAssistant } from './src/ha/useHomeAssistant';
import { useLocalViewer } from './src/local/useLocalViewer';
import { SettingsScreen } from './src/settings/SettingsScreen';
import {
  Settings,
  buildWhipUrl,
  resolveFacing,
  sanitizeSettings,
} from './src/settings/types';
import { useSettings } from './src/settings/useSettings';
import { onFacingChange, setCameraFacing } from './src/stream/cameraSource';
import { ensureAvPermissions } from './src/stream/permissions';
import { useCameraStream } from './src/stream/useCameraStream';

function Main() {
  const { settings, save, loaded } = useSettings();
  const [showSettings, setShowSettings] = useState(false);
  const [testStream, setTestStream] = useState(false);
  const now = useClock(settings.showSeconds);

  const ha = useHomeAssistant(settings.ha);
  const { switchEntity } = settings.ha;
  const facingEntity = cameraSideEntity(settings.ha);
  // Last known state is kept during short reconnects, so a Wi-Fi blip doesn't cut the stream.
  const haUsable = ha.status !== 'off' && ha.status !== 'auth_failed';
  const haWantsStream = haUsable && ha.states[switchEntity] === 'on';
  const facing = resolveFacing(
    facingEntity ? ha.states[facingEntity] : undefined,
    settings.defaultFacing,
  );

  const { turnOff, callService } = ha;

  // Camera side from HA: switch the shared capture in place (HA stream and local
  // viewers keep running), and report switches made from the viewer page back to HA.
  useEffect(() => {
    setCameraFacing(facing).catch(e =>
      console.warn('[camera] switch failed', e),
    );
  }, [facing]);
  const facingStateRef = useRef<string | undefined>(undefined);
  facingStateRef.current = facingEntity ? ha.states[facingEntity] : undefined;
  useEffect(
    () =>
      onFacingChange(f => {
        const state = facingStateRef.current;
        if (
          !facingEntity ||
          !state ||
          state === 'unavailable' ||
          state === 'unknown' ||
          resolveFacing(state, f) === f
        ) {
          return;
        }
        callService(facingEntity.split('.')[0], 'select_option', {
          entity_id: facingEntity,
          option: cameraSideOption(f, state),
        });
      }),
    [facingEntity, callService],
  );

  // Clock look from HA helpers: apply what changed there, keep it saved on the phone.
  const lookPrefix = settings.ha.lookPrefix;
  const seedLookRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const prevStatesRef = useRef<EntityStates>({});
  useEffect(() => {
    const prev = prevStatesRef.current;
    prevStatesRef.current = ha.states;
    if (!loaded) {
      return;
    }
    if (seedLookRef.current) {
      // Prefix just set on the phone: copy the phone's look to the new helpers
      // once they show up, instead of taking their fresh default values.
      const calls = lookServiceCalls(
        lookPrefix,
        settingsRef.current,
        ha.states,
      );
      const seen = lookEntityIds(lookPrefix).some(id => id in ha.states);
      if (seen) {
        seedLookRef.current = false;
        calls.forEach(c => callService(c.domain, c.service, c.data));
      }
      return;
    }
    const patch = lookPatchFromHa(lookPrefix, prev, ha.states);
    const cur = settingsRef.current;
    if (
      patch &&
      Object.entries(patch).some(([k, v]) => cur[k as keyof Settings] !== v)
    ) {
      save({ ...cur, ...patch });
    }
  }, [ha.states, lookPrefix, loaded, save, callService]);
  const onFatal = useCallback(() => {
    // Can't stream (no permission) – flip the HA switch back so HA shows the truth.
    if (switchEntity) {
      turnOff(switchEntity);
    }
    setTestStream(false);
  }, [switchEntity, turnOff]);

  const stream = useCameraStream({
    enabled: haWantsStream || testStream,
    whipUrl: buildWhipUrl(settings.ha),
    facing,
    onFatal,
  });

  const localViewer = useLocalViewer({
    enabled: loaded && settings.localViewer.enabled,
    pin: settings.localViewer.pin,
    port: settings.localViewer.port,
    defaultFacing: facing,
  });

  // Ask for camera/mic while someone is at the phone, not when a viewer starts it remotely.
  const streamConfigured =
    !!buildWhipUrl(settings.ha) || settings.localViewer.enabled;
  useEffect(() => {
    if (loaded && streamConfigured) {
      ensureAvPermissions().catch(() => {});
    }
  }, [loaded, streamConfigured]);

  const saveAndClose = useCallback(
    (next: Settings) => {
      const clean = sanitizeSettings(next);
      if (clean.ha.lookPrefix !== settingsRef.current.ha.lookPrefix) {
        seedLookRef.current = !!clean.ha.lookPrefix;
      }
      save(clean);
      setShowSettings(false);
      // keep the HA helpers in step with what was chosen on the phone
      for (const c of lookServiceCalls(clean.ha.lookPrefix, clean, ha.states)) {
        callService(c.domain, c.service, c.data);
      }
    },
    [save, callService, ha.states],
  );

  if (!loaded) {
    return <View style={styles.black} />;
  }

  const showDot =
    settings.showStreamIndicator &&
    (stream.state === 'live' ||
      stream.state === 'starting' ||
      localViewer.viewers > 0);

  return (
    <SafeAreaView
      style={[styles.fill, { backgroundColor: settings.background }]}
    >
      <StatusBar hidden />
      {showSettings ? (
        <SettingsScreen
          settings={settings}
          now={now}
          onSave={saveAndClose}
          onCancel={() => setShowSettings(false)}
          haStatus={ha.status}
          haError={ha.error}
          streamState={stream.state}
          streamError={stream.error}
          testStream={testStream}
          onTestStream={setTestStream}
          localViewer={localViewer}
        />
      ) : (
        <Pressable style={styles.fill} onPress={() => setShowSettings(true)}>
          <ClockFace settings={settings} now={now} />
          {showDot && (
            <View
              style={[
                styles.recDot,
                stream.state === 'starting' &&
                  localViewer.viewers === 0 &&
                  styles.recDotStarting,
              ]}
            />
          )}
        </Pressable>
      )}
    </SafeAreaView>
  );
}

const App = () => (
  <SafeAreaProvider>
    <Main />
  </SafeAreaProvider>
);

const styles = StyleSheet.create({
  fill: { flex: 1 },
  black: { flex: 1, backgroundColor: '#000' },
  recDot: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#ff3b30',
  },
  recDotStarting: { opacity: 0.4 },
});

export default App;
