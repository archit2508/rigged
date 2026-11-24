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
  shareImage(blob: Blob, filename: string, text: string, url?: string): Promise<boolean>;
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

export function isNativeAndroidPlatform(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    RiggedNative?: unknown;
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  if (win.RiggedNative) return true;
  try {
    return Boolean(win.Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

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

  private async blobToBase64(blob: Blob): Promise<string> {
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
      binary += String.fromCharCode(...slice);
    }
    return btoa(binary);
  }

  async shareImage(blob: Blob, filename: string, text: string, url?: string): Promise<boolean> {
    const fullText = url ? `${text}\n${url}` : text;
    const mimeType = blob.type || 'image/png';

    // 1. Native Android Capacitor bridge (opens real Android Share Sheet with PNG/Video attached!)
    try {
      const nativeBridge = (
        window as unknown as {
          RiggedNative?: {
            shareFile?: (b64: string, name: string, mime: string, caption: string) => boolean;
          };
        }
      ).RiggedNative;
      if (nativeBridge && typeof nativeBridge.shareFile === 'function') {
        const b64 = await this.blobToBase64(blob);
        const ok = nativeBridge.shareFile(b64, filename, mimeType, fullText);
        if (ok) return true;
      }
    } catch {
      // Fall through to Web Share API / download fallback
    }

    // 2. Web Share Level 2 file sharing (mobile browsers / Safari / Android Chrome)
    try {
      if (typeof File !== 'undefined' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const file = new File([blob], filename, { type: mimeType });
        const canShareFiles =
          typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
        if (canShareFiles) {
          await navigator.share({
            files: [file],
            text,
            ...(url ? { url } : {}),
          });
          return true;
        }
      }
    } catch (err) {
      // If user explicitly dismissed native share sheet, don't force an unwanted download
      if (err instanceof Error && err.name === 'AbortError') {
        return false;
      }
    }

    // 3. Desktop Web fallback: instant PNG download + copy challenge text/link to clipboard
    let downloaded = false;
    try {
      if (typeof document !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
        downloaded = true;
      }
    } catch {
      downloaded = false;
    }

    const copied = await this.copyToClipboard(fullText);
    return downloaded || copied;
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
