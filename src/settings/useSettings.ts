import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_SETTINGS, Settings, sanitizeSettings } from './types';

const STORAGE_KEY = 'echoClock.settings.v1';

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then(json => {
        if (!cancelled && json) {
          setSettings(sanitizeSettings(JSON.parse(json)));
        }
      })
      .catch(e => console.warn('[settings] load failed', e))
      .finally(() => !cancelled && setLoaded(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const save = useCallback((next: Settings) => {
    const clean = sanitizeSettings(next);
    setSettings(clean);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(clean)).catch(e =>
      console.warn('[settings] save failed', e),
    );
  }, []);

  return { settings, save, loaded };
}
