export type NotificationPermissionState = NotificationPermission | 'unsupported';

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

export async function showAppNotification(params: {
  title: string;
  body: string;
  tag: string;
}): Promise<void> {
  if (!isNotificationSupported() || window.Notification.permission !== 'granted') return;

  const { title, body, tag } = params;
  const options: NotificationOptions = {
    body,
    tag,
    icon: './pwa-192x192.png',
    badge: './pwa-192x192.png',
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch {
    // Fallback to Notification constructor below
  }

  try {
    const notif = new window.Notification(title, options);
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
  } catch {
    // Ignore restricted contexts (e.g. Android without SW Notification constructor support)
  }
}
