import { useCallback, useEffect, useRef, useState } from 'react';
import { HaSettings } from '../settings/types';
import { EntityStates, HaClient, HaStatus } from './HaClient';

export function useHomeAssistant(ha: HaSettings) {
  const [status, setStatus] = useState<HaStatus>('off');
  const [error, setError] = useState<string | undefined>();
  const [states, setStates] = useState<EntityStates>({});
  const clientRef = useRef<HaClient | null>(null);

  const entityKey = [ha.switchEntity, ha.facingEntity]
    .filter(Boolean)
    .join(',');

  useEffect(() => {
    setStates({});
    setError(undefined);
    if (!ha.url || !ha.token || !entityKey) {
      setStatus('off');
      return;
    }
    const client = new HaClient(ha.url, ha.token, entityKey.split(','), {
      onStatus: (s, err) => {
        setStatus(s);
        setError(err);
      },
      onStates: setStates,
    });
    clientRef.current = client;
    client.start();
    return () => {
      client.stop();
      clientRef.current = null;
    };
  }, [ha.url, ha.token, entityKey]);

  const turnOff = useCallback((entityId: string) => {
    clientRef.current?.callService('homeassistant', 'turn_off', {
      entity_id: entityId,
    });
  }, []);

  return { status, error, states, turnOff };
}
