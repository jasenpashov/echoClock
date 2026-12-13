import { useEffect, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { Facing } from '../settings/types';
import { LocalViewerServer } from './LocalViewerServer';

export type LocalViewerState = {
  status: 'off' | 'starting' | 'running' | 'error';
  error?: string;
  /** e.g. http://192.168.1.43:8080, undefined while the IP is unknown */
  url?: string;
  viewers: number;
};

type Options = {
  enabled: boolean;
  pin: string;
  port: number;
  defaultFacing: Facing;
};

/** Runs the local viewer server while enabled and a valid PIN is set. */
export function useLocalViewer({
  enabled,
  pin,
  port,
  defaultFacing,
}: Options): LocalViewerState {
  const [status, setStatus] = useState<LocalViewerState['status']>('off');
  const [error, setError] = useState<string | undefined>();
  const [viewers, setViewers] = useState(0);
  const [ip, setIp] = useState<string | undefined>();
  // read when a viewer opens the camera; changing it must not restart the server
  const facingRef = useRef(defaultFacing);
  facingRef.current = defaultFacing;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const update = (s: any) => {
      const addr = s?.details?.ipAddress;
      setIp(typeof addr === 'string' && addr ? addr : undefined);
    };
    NetInfo.fetch()
      .then(update)
      .catch(() => {});
    return NetInfo.addEventListener(update);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setStatus('off');
      setError(undefined);
      setViewers(0);
      return;
    }
    if (!/^\d{4,8}$/.test(pin)) {
      setStatus('error');
      setError('Set a PIN of 4–8 digits');
      return;
    }
    let stopped = false;
    const server = new LocalViewerServer({
      port,
      pin,
      defaultFacing: () => facingRef.current,
      onViewers: n => !stopped && setViewers(n),
    });
    setStatus('starting');
    setError(undefined);
    server.start().then(
      () => !stopped && setStatus('running'),
      e => {
        if (!stopped) {
          setStatus('error');
          setError(`Can't listen on port ${port}: ${e?.message ?? e}`);
        }
      },
    );
    return () => {
      stopped = true;
      server.stop();
      setViewers(0);
    };
  }, [enabled, pin, port]);

  return {
    status,
    error,
    viewers,
    url: status === 'running' && ip ? `http://${ip}:${port}` : undefined,
  };
}
