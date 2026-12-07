import React, { useEffect, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { isCapacitorNativeApp } from '../utils/notifications';

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

function checkIsInstalledPWA(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function checkFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  const root = document.documentElement as FullscreenElement | null;
  if (!root) return false;
  const hasMethod = Boolean(root.requestFullscreen || root.webkitRequestFullscreen);
  if (!hasMethod) return false;
  if (doc.fullscreenEnabled === false || doc.webkitFullscreenEnabled === false) {
    return false;
  }
  return true;
}

function getIsFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export const FullscreenButton: React.FC = () => {
  const [isInstalledPWA, setIsInstalledPWA] = useState<boolean>(() => checkIsInstalledPWA());
  const [supported] = useState<boolean>(() => checkFullscreenSupported());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => getIsFullscreen());

  useEffect(() => {
    const displayQueries = [
      window.matchMedia('(display-mode: fullscreen)'),
      window.matchMedia('(display-mode: standalone)'),
      window.matchMedia('(display-mode: minimal-ui)'),
    ];
    const handleDisplayChange = () => setIsInstalledPWA(checkIsInstalledPWA());
    const handleFullscreenChange = () => setIsFullscreen(getIsFullscreen());

    displayQueries.forEach((mq) => mq.addEventListener('change', handleDisplayChange));
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

    return () => {
      displayQueries.forEach((mq) => mq.removeEventListener('change', handleDisplayChange));
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  if (isCapacitorNativeApp() || isInstalledPWA || !supported) return null;

  const handleToggleFullscreen = async () => {
    const doc = document as FullscreenDocument;
    const root = document.documentElement as FullscreenElement;

    try {
      if (getIsFullscreen()) {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else if (root.requestFullscreen) {
        await root.requestFullscreen();
      } else if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen();
      }
    } catch {
      // Ignore browser fullscreen policy rejections gracefully
    }
  };

  const label = isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran';

  return (
    <button
      type="button"
      onClick={() => void handleToggleFullscreen()}
      title={label}
      aria-label={label}
      aria-pressed={isFullscreen}
      className="w-[38px] h-[38px] inline-flex items-center justify-center rounded-lg bg-[#1C2129] hover:bg-[#262C36] border border-white/10 transition-colors shrink-0 cursor-pointer"
    >
      {isFullscreen ? (
        <Minimize2 className="w-4 h-4 text-amber-400 shrink-0" />
      ) : (
        <Maximize2 className="w-4 h-4 text-amber-400 shrink-0" />
      )}
    </button>
  );
};
