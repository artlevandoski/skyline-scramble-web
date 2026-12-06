// Platform abstraction layer.
// Everything the game needs from the host environment goes through here, so a port to
// Capacitor (iOS/Android), Electron/Tauri (desktop) or a console wrapper only needs to
// swap this file (e.g. Capacitor Preferences for storage, Haptics plugin for vibration).
import { STORAGE_PREFIX } from '../config.js';

export const platform = {
  name: 'web',

  storage: {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(STORAGE_PREFIX + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
      } catch {
        /* storage unavailable (private mode etc.) */
      }
    },
  },

  isTouchDevice() {
    return (window.matchMedia && matchMedia('(pointer: coarse)').matches) || false;
  },

  haptic(ms = 20) {
    try {
      // Browsers reject vibrate() before the first user gesture; skip quietly until then.
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      if (navigator.vibrate) navigator.vibrate(ms);
    } catch {
      /* ignore */
    }
  },

  canFullscreen() {
    const el = document.documentElement;
    return !!(el.requestFullscreen || el.webkitRequestFullscreen);
  },

  isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  },

  async toggleFullscreen() {
    try {
      if (this.isFullscreen()) {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        const el = document.documentElement;
        await (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
        try {
          await screen.orientation?.lock?.('landscape');
        } catch {
          /* orientation lock not supported */
        }
      }
    } catch {
      /* user agent refused */
    }
  },

  // Called when the app goes to background (tab hidden, window blurred, mobile app paused).
  onBackground(cb) {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cb();
    });
    window.addEventListener('blur', cb);
  },
};
