import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ClockFace } from './src/clock/ClockFace';
import { useClock } from './src/clock/useClock';
import { useHomeAssistant } from './src/ha/useHomeAssistant';
import { useLocalViewer } from './src/local/useLocalViewer';
import { SettingsScreen } from './src/settings/SettingsScreen';
import { Settings, buildWhipUrl, resolveFacing } from './src/settings/types';
import { useSettings } from './src/settings/useSettings';
import { ensureAvPermissions } from './src/stream/permissions';
import { useCameraStream } from './src/stream/useCameraStream';

function Main() {
  const { settings, save, loaded } = useSettings();
  const [showSettings, setShowSettings] = useState(false);
  const [testStream, setTestStream] = useState(false);
  const now = useClock(settings.showSeconds);

  const ha = useHomeAssistant(settings.ha);
  const { switchEntity, facingEntity } = settings.ha;
  // Last known state is kept during short reconnects, so a Wi-Fi blip doesn't cut the stream.
  const haUsable = ha.status !== 'off' && ha.status !== 'auth_failed';
  const haWantsStream = haUsable && ha.states[switchEntity] === 'on';
  const facing = resolveFacing(
    facingEntity ? ha.states[facingEntity] : undefined,
    settings.defaultFacing,
  );

  const { turnOff } = ha;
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
    defaultFacing: settings.defaultFacing,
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
      save(next);
      setShowSettings(false);
    },
    [save],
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
