import type { AlertSettings } from '../types/irrigation';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/** تفعيل الصوت بعد أول لمسة للمستخدم (مطلوب في أندرويد Chrome) */
export function unlockAudio(): void {
  getAudioContext();
}

/**
 * عزف نغمة تنبيه واضحة بدون ملفات خارجية (تعمل 100% دون إنترنت)
 */
export function playWaterAlertTone(kind: 'start' | 'warning' = 'start'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes =
    kind === 'start'
      ? [
          { freq: 587.33, start: 0, dur: 0.22 }, // D5
          { freq: 880.0, start: 0.24, dur: 0.28 }, // A5
          { freq: 1174.66, start: 0.54, dur: 0.42 }, // D6
        ]
      : [
          { freq: 659.25, start: 0, dur: 0.2 }, // E5
          { freq: 523.25, start: 0.25, dur: 0.3 }, // C5
        ];

  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'start' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(note.freq, now + note.start);

    gain.gain.setValueAtTime(0.001, now + note.start);
    gain.gain.linearRampToValueAtTime(0.32, now + note.start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + note.start + note.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + note.start);
    osc.stop(now + note.start + note.dur + 0.05);
  }
}

export function triggerVibration(kind: 'start' | 'warning' = 'start'): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(kind === 'start' ? [300, 140, 300, 140, 450] : [200, 100, 200]);
    } catch {
      // ignore
    }
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function showLocalNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      dir: 'rtl',
      lang: 'ar',
      tag: title,
    });
  } catch {
    // Fallback via Service Worker if constructor disallowed on Android Chrome
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) => {
          reg.showNotification(title, {
            body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            dir: 'rtl',
            lang: 'ar',
            tag: title,
          });
        })
        .catch(() => {});
    }
  }
}

export function fireWaterAlert(
  settings: AlertSettings,
  kind: 'start' | 'warning',
  title: string,
  body: string
): void {
  if (settings.soundEnabled) {
    playWaterAlertTone(kind);
  }
  if (settings.vibrationEnabled) {
    triggerVibration(kind);
  }
  if (settings.notificationsEnabled) {
    showLocalNotification(title, body);
  }
}

export interface WakeLockController {
  release: () => Promise<void>;
}

export async function acquireWakeLock(): Promise<WakeLockController | null> {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as unknown as {
    wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
  };
  if (!nav.wakeLock) return null;
  try {
    return await nav.wakeLock.request('screen');
  } catch {
    return null;
  }
}
