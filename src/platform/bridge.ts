export type HapticStyle = 'light' | 'medium' | 'heavy' | 'success' | 'error';

export interface SharePayload {
  title: string;
  text: string;
  url: string;
}

/**
 * Decoupled platform abstraction so Web, Capacitor (iOS/Android),
 * AdMob, and Poki/CrazyGames SDKs can be swapped via a single adapter.
 */
export interface PlatformBridge {
  readonly name: string;
  getStorage(key: string): string | null;
  setStorage(key: string, value: string): void;
  removeStorage(key: string): void;
  copyToClipboard(text: string): Promise<boolean>;
  share(payload: SharePayload): Promise<boolean>;
  haptic(style: HapticStyle): void;
  triggerRewardedHint(roomId: string): Promise<boolean>;
}

const HAPTIC_PATTERNS: Record<HapticStyle, number | number[]> = {
  light: 10,
  medium: 24,
  heavy: [35, 18, 45],
  success: [15, 25, 35],
  error: [25, 15, 25],
};

export class WebPlatformBridge implements PlatformBridge {
  readonly name = 'web';
  private memoryFallback = new Map<string, string>();

  getStorage(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return this.memoryFallback.get(key) ?? null;
    }
  }

  setStorage(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      this.memoryFallback.set(key, value);
    }
  }

  removeStorage(key: string): void {
    try {
      window.localStorage.removeItem(key);
    } catch {
      this.memoryFallback.delete(key);
    }
  }

  async copyToClipboard(text: string): Promise<boolean> {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.left = '-9999px';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  }

  async share(payload: SharePayload): Promise<boolean> {
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share(payload);
        return true;
      }
    } catch {
      // User canceled or share unsupported -> fallback to copy
    }
    return this.copyToClipboard(payload.url);
  }

  haptic(style: HapticStyle): void {
    try {
      if (typeof navigator.vibrate === 'function') {
        navigator.vibrate(HAPTIC_PATTERNS[style]);
      }
    } catch {
      // Ignore on unsupported browsers (iOS Safari)
    }
  }

  async triggerRewardedHint(_roomId: string): Promise<boolean> {
    // Web prototype simulation of a Rewarded Video trigger (swap for AdMob / Poki rewardedBreak).
    await new Promise((resolve) => window.setTimeout(resolve, 260));
    this.haptic('success');
    return true;
  }
}

let activeBridge: PlatformBridge = new WebPlatformBridge();

export function getPlatformBridge(): PlatformBridge {
  return activeBridge;
}

export function setPlatformBridge(bridge: PlatformBridge): void {
  activeBridge = bridge;
}
