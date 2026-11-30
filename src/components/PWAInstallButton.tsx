import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="w-full flex items-center justify-center gap-2 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/30 px-4 py-2.5 text-sm font-medium text-amber-300 transition-colors cursor-pointer"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Telefona Uygulama Olarak Yükle</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="w-full flex items-center justify-center gap-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 px-4 py-2.5 text-xs font-medium text-gray-300 transition-colors cursor-pointer"
      >
        <Smartphone className="w-4 h-4 shrink-0 text-amber-400" />
        <span>Android / Ana Ekrana Ekle</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#1C2129] border border-white/10 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-lg font-semibold text-gray-100">
                Ana Ekrana Ekle
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 cursor-pointer"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <p className="text-sm text-gray-300 leading-relaxed">
                1. Safari araç çubuğundaki <strong>Paylaş</strong> simgesine dokunun.<br />
                2. Aşağı kaydırıp <strong>Ana Ekrana Ekle</strong> seçeneğine dokunun.
              </p>
            ) : (
              <p className="text-sm text-gray-300 leading-relaxed">
                Android Chrome tarayıcısında sağ üstteki <strong>⋮</strong> menüsünü açın ve{' '}
                <strong>Uygulamayı yükle</strong> veya <strong>Ana ekrana ekle</strong> seçeneğine dokunun.
                Maia-3 modeli cihazınızda çevrimdışı da çalışır.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-amber-400 hover:bg-amber-300 py-2.5 text-sm font-semibold text-[#12151A] transition-colors cursor-pointer"
            >
              Anladım
            </button>
          </div>
        </div>
      )}
    </>
  );
};
