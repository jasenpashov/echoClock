import { useEffect, useRef, useState } from 'react';
import { Facing } from '../settings/types';
import { ensureAvPermissions } from './permissions';
import { PublisherState, WhipPublisher } from './WhipPublisher';

type Options = {
  enabled: boolean;
  whipUrl: string | null;
  facing: Facing;
  /** Called when streaming can't work at all (e.g. permission denied). */
  onFatal?: (reason: string) => void;
};

/**
 * Keeps a WHIP publisher running while `enabled` is true.
 * Restarts with back-off on errors. `facing` is used when the stream starts;
 * switching a running camera is done on the shared capture (cameraSource).
 */
export function useCameraStream({
  enabled,
  whipUrl,
  facing,
  onFatal,
}: Options) {
  const [state, setState] = useState<PublisherState>('idle');
  const [error, setError] = useState<string | undefined>();
  const onFatalRef = useRef(onFatal);
  onFatalRef.current = onFatal;
  const facingRef = useRef(facing);
  facingRef.current = facing;

  useEffect(() => {
    if (!enabled || !whipUrl) {
      setState('idle');
      return;
    }

    let cancelled = false;
    let attempt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let current: WhipPublisher | null = null;

    const fail = (p: WhipPublisher, message: string) => {
      if (cancelled || current !== p) {
        return; // already handled or stopped
      }
      current = null;
      p.stop();
      setState('error');
      setError(message);
      const delay = Math.min(30000, 3000 * 2 ** attempt);
      attempt++;
      retryTimer = setTimeout(run, delay);
    };

    const run = async () => {
      if (cancelled) {
        return;
      }
      const granted = await ensureAvPermissions().catch(() => false);
      if (cancelled) {
        return;
      }
      if (!granted) {
        setState('error');
        setError('Camera/microphone permission denied');
        onFatalRef.current?.('permission');
        return;
      }

      const p = new WhipPublisher((s, err) => {
        if (cancelled || current !== p || s === 'idle') {
          return;
        }
        if (s === 'error') {
          fail(p, err ?? 'stream error');
          return;
        }
        setState(s);
        if (s === 'live') {
          attempt = 0;
          setError(undefined);
        }
      });
      current = p;
      try {
        await p.start({ whipUrl, facing: facingRef.current });
      } catch (e: any) {
        fail(p, String(e?.message ?? e));
      }
    };

    run();

    return () => {
      cancelled = true;
      if (retryTimer) {
        clearTimeout(retryTimer);
      }
      const p = current;
      current = null;
      p?.stop();
      setState('idle');
    };
  }, [enabled, whipUrl]);

  return { state, error: enabled ? error : undefined };
}
