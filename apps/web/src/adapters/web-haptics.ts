import type { HapticsAdapter } from '@jaugo/core';

/** Vibration courte là où le navigateur la supporte (Android). iOS Safari : sans effet. */
export const webHaptics: HapticsAdapter = {
  tap() {
    try {
      navigator.vibrate?.(8);
    } catch {
      /* non supporté */
    }
  },
};
