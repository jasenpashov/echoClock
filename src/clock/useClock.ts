import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Current time, re-rendered exactly on the next second/minute boundary
 * (the old version used a plain 60 s interval and could lag up to 59 s).
 */
export function useClock(withSeconds: boolean): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const schedule = () => {
      const d = new Date();
      setNow(d);
      const msToNext = withSeconds
        ? 1000 - d.getMilliseconds()
        : 60000 - (d.getSeconds() * 1000 + d.getMilliseconds());
      timer = setTimeout(schedule, msToNext + 15);
    };

    schedule();

    // Timers are paused in background; refresh right away when we come back.
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        if (timer) {
          clearTimeout(timer);
        }
        schedule();
      }
    });

    return () => {
      if (timer) {
        clearTimeout(timer);
      }
      sub.remove();
    };
  }, [withSeconds]);

  return now;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function formatTime(d: Date, use24h: boolean) {
  let h = d.getHours();
  let suffix = '';
  if (!use24h) {
    suffix = h < 12 ? 'AM' : 'PM';
    h = h % 12 || 12;
  }
  return {
    hours: pad(h),
    minutes: pad(d.getMinutes()),
    seconds: pad(d.getSeconds()),
    suffix,
  };
}

export function formatDate(d: Date): string {
  try {
    return d.toLocaleDateString(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  } catch {
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
  }
}
