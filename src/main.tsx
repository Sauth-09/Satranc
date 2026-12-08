import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthProvider } from './contexts/AuthContext.tsx';
import { isCapacitorNativeApp } from './utils/notifications.ts';
import './index.css';

const SW_UPDATE_INTERVAL_MS = 15 * 60 * 1000;
const SW_CHECK_THROTTLE_MS = 60 * 1000;

if (!isCapacitorNativeApp() && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  let hadController = Boolean(navigator.serviceWorker.controller);
  let isReloading = false;
  let lastCheckAt = 0;

  const reloadOnce = () => {
    if (isReloading) return;
    isReloading = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    reloadOnce();
  });

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      void updateSW(true);
    },
    onRegisteredSW(swUrl, registration) {
      if (!registration) return;

      const checkForUpdate = async (force = false) => {
        if (registration.installing) return;
        if (navigator.onLine === false) return;

        const now = Date.now();
        if (!force && now - lastCheckAt < SW_CHECK_THROTTLE_MS) return;
        lastCheckAt = now;

        try {
          const resp = await fetch(swUrl, {
            cache: 'no-store',
            headers: {
              cache: 'no-store',
              'cache-control': 'no-cache',
            },
          });
          if (resp.status === 200) {
            await registration.update();
          }
        } catch {
          // Ignore transient network errors during update checks
        }
      };

      void checkForUpdate(true);

      window.setInterval(() => {
        void checkForUpdate();
      }, SW_UPDATE_INTERVAL_MS);

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          void checkForUpdate();
        }
      });

      window.addEventListener('online', () => {
        void checkForUpdate();
      });
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
