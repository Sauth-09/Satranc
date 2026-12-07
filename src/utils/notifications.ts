export type NotificationPermissionState = NotificationPermission | 'unsupported';

export interface NotificationDeliveryResult {
  ok: boolean;
  via: 'sw' | 'window' | 'none';
  reason?: string;
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (!isNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return 'unsupported';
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
  if (!isNotificationSupported()) {
    return { ok: false, via: 'none', reason: 'Bu tarayıcı bildirimleri desteklemiyor.' };
  }
  if (window.Notification.permission !== 'granted') {
    return {
      ok: false,
      via: 'none',
      reason: 'Tarayıcı bildirim izni henüz verilmemiş.',
    };
  }

  const { title, body, tag } = params;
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
