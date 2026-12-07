import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export type NotificationPermissionState = NotificationPermission | 'unsupported';

interface NotificationDeliveryResult {
  ok: boolean;
  via: 'sw' | 'window' | 'capacitor' | 'bridge' | 'none';
  reason?: string;
}

type CapacitorPermissionStatus = 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied';

interface AndroidNotificationBridge {
  showNotification?: (title: string, body: string, tag?: string) => void;
}

interface WindowWithNativeBridges extends Window {
  AndroidNotificationBridge?: AndroidNotificationBridge;
  AndroidBridge?: AndroidNotificationBridge;
}

const CAPACITOR_CHANNEL_ID = 'satranc_alerts';
export const PUBLIC_APP_URL = 'https://sauth-09.github.io/Satranc/';

let cachedCapacitorPerm: NotificationPermissionState | null = null;
let capacitorChannelReady = false;

function getNativeWindow(): WindowWithNativeBridges | null {
  if (typeof window === 'undefined') return null;
  return window as WindowWithNativeBridges;
}

function getAndroidBridge(): AndroidNotificationBridge | null {
  const win = getNativeWindow();
  if (win?.AndroidNotificationBridge && typeof win.AndroidNotificationBridge.showNotification === 'function') {
    return win.AndroidNotificationBridge;
  }
  if (win?.AndroidBridge && typeof win.AndroidBridge.showNotification === 'function') {
    return win.AndroidBridge;
  }
  return null;
}

export function isCapacitorNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isAndroidWebViewEnvironment(): boolean {
  if (isCapacitorNativeApp()) return true;
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /android/i.test(ua) && /; wv\)/i.test(ua);
}

export function getPublicShareBaseUrl(): string {
  if (typeof window === 'undefined' || isAndroidWebViewEnvironment()) {
    return PUBLIC_APP_URL;
  }
  return `${window.location.origin}${window.location.pathname}`;
}

function mapCapacitorPermission(display?: CapacitorPermissionStatus): NotificationPermissionState {
  if (display === 'granted') return 'granted';
  if (display === 'denied') return 'denied';
  return 'default';
}

function hashTagToInt32(tag: string): number {
  let hash = 0;
  for (let i = 0; i < tag.length; i++) {
    hash = (hash * 31 + tag.charCodeAt(i)) | 0;
  }
  const positive = Math.abs(hash) % 2_000_000_000;
  return positive > 0 ? positive : 1;
}

async function ensureCapacitorChannel(): Promise<void> {
  if (capacitorChannelReady || !isCapacitorNativeApp()) return;
  try {
    if (Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: CAPACITOR_CHANNEL_ID,
        name: 'Satranç Bildirimleri',
        description: 'Arkadaşlık istekleri, maç davetleri, hamle sırası ve sohbet bildirimleri',
        importance: 4,
        visibility: 1,
        sound: 'default',
        vibration: true,
      });
    }
    capacitorChannelReady = true;
  } catch {
    // Ignore channel errors on unsupported OS versions
  }
}

export function isNotificationSupported(): boolean {
  if (isCapacitorNativeApp() || getAndroidBridge()) return true;
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (isCapacitorNativeApp()) {
    return cachedCapacitorPerm ?? 'default';
  }
  if (getAndroidBridge()) {
    return 'granted';
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    return window.Notification.permission;
  }
  return 'unsupported';
}

export async function syncNotificationPermission(): Promise<NotificationPermissionState> {
  if (isCapacitorNativeApp()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      cachedCapacitorPerm = mapCapacitorPermission(res?.display as CapacitorPermissionStatus | undefined);
      return cachedCapacitorPerm;
    } catch {
      return cachedCapacitorPerm ?? 'default';
    }
  }

  if (getAndroidBridge()) {
    return 'granted';
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    return window.Notification.permission;
  }

  return 'unsupported';
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (isCapacitorNativeApp()) {
    try {
      await ensureCapacitorChannel();
      const res = await LocalNotifications.requestPermissions();
      cachedCapacitorPerm = mapCapacitorPermission(res?.display as CapacitorPermissionStatus | undefined);
      return cachedCapacitorPerm;
    } catch {
      return cachedCapacitorPerm ?? 'denied';
    }
  }

  if (getAndroidBridge()) {
    return 'granted';
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }

  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

function resolveNotificationAssetUrl(file: string): string {
  try {
    const base = import.meta.env.BASE_URL || '/';
    const baseUrl = new URL(base, window.location.origin);
    return new URL(file, baseUrl).href;
  } catch {
    return `./${file}`;
  }
}

async function getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const baseScope = new URL(import.meta.env.BASE_URL || '/', window.location.origin).href;
    const directReg =
      (await navigator.serviceWorker.getRegistration(baseScope)) ??
      (await navigator.serviceWorker.getRegistration());

    if (directReg?.active && typeof directReg.showNotification === 'function') {
      return directReg;
    }

    const readyReg = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2500)),
    ]);

    if (readyReg && typeof readyReg.showNotification === 'function') {
      return readyReg;
    }

    if (directReg && typeof directReg.showNotification === 'function') {
      return directReg;
    }
  } catch {
    // Ignore SW lookup failures
  }

  return null;
}

interface ServiceWorkerNotificationOptions extends NotificationOptions {
  renotify?: boolean;
  vibrate?: number[];
}

export async function showAppNotification(params: {
  title: string;
  body: string;
  tag: string;
}): Promise<NotificationDeliveryResult> {
  const { title, body, tag } = params;

  if (isCapacitorNativeApp()) {
    try {
      const perm = await syncNotificationPermission();
      if (perm !== 'granted') {
        return {
          ok: false,
          via: 'none',
          reason: 'Uygulama bildirim izni henüz verilmemiş.',
        };
      }
      await ensureCapacitorChannel();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: hashTagToInt32(tag),
            title,
            body,
            channelId: CAPACITOR_CHANNEL_ID,
            extra: { tag },
          },
        ],
      });
      return { ok: true, via: 'capacitor' };
    } catch {
      return {
        ok: false,
        via: 'none',
        reason: 'Yerel Android bildirimi gönderilemedi.',
      };
    }
  }

  const bridge = getAndroidBridge();
  if (bridge?.showNotification) {
    try {
      bridge.showNotification(title, body, tag);
      return { ok: true, via: 'bridge' };
    } catch {
      return {
        ok: false,
        via: 'none',
        reason: 'Android bildirim köprüsü yanıt vermedi.',
      };
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      via: 'none',
      reason: 'Bu APK veya WebView ortamı yerel bildirim eklentisi içermiyor.',
    };
  }

  if (window.Notification.permission !== 'granted') {
    return {
      ok: false,
      via: 'none',
      reason: 'Tarayıcı bildirim izni henüz verilmemiş.',
    };
  }

  const iconUrl = resolveNotificationAssetUrl('pwa-192x192.png');
  const options: ServiceWorkerNotificationOptions = {
    body,
    tag,
    icon: iconUrl,
    badge: iconUrl,
    renotify: true,
    vibrate: [150, 75, 150],
    silent: false,
  };

  try {
    const reg = await getActiveServiceWorkerRegistration();
    if (reg) {
      await reg.showNotification(title, options);
      return { ok: true, via: 'sw' };
    }
  } catch {
    // Fallback to Notification constructor below on desktop browsers
  }

  try {
    const notif = new window.Notification(title, options);
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return { ok: true, via: 'window' };
  } catch {
    return {
      ok: false,
      via: 'none',
      reason: 'Servis çalışanı (Service Worker) henüz hazır değil. Sayfayı yenileyip tekrar deneyin.',
    };
  }
}
