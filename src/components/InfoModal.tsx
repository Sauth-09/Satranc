import React from 'react';
import { X } from 'lucide-react';

export type InfoTopic = 'rules' | 'notation' | 'license' | null;

interface InfoModalProps {
  topic: InfoTopic;
  onClose: () => void;
}

export const InfoModal: React.FC<InfoModalProps> = ({ topic, onClose }) => {
  if (!topic) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg bg-[#1C2129] border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88dvh]"
      >
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10 shrink-0">
          <h2 className="font-display text-lg sm:text-xl font-semibold text-gray-100">
            {topic === 'rules' && 'Nasıl Oynanır?'}
            {topic === 'notation' && 'Cebirsel Notasyon'}
            {topic === 'license' && 'Lisans ve Motor Bilgisi'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-100 hover:bg-white/5 transition-colors cursor-pointer"
            aria-label="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 text-sm text-gray-300 leading-relaxed space-y-3 flex-1 overflow-y-auto">
          {topic === 'rules' && (
            <>
              <p>
                Hamle yapmak için herhangi bir taşınıza dokunun (veya sürükleyin); yasal kareler nokta veya halka ile gösterilir. Rok yapmak için şahınızı kale yönüne iki kare ilerletin.
              </p>
              <p>
                Geçerken alma (en passant) ve piyon terfisi (Vezir, Kale, Fil veya At) standart FIDE kurallarına göre otomatik uygulanır.
              </p>
              <p>
                Bilgisayar rakip, seçtiğiniz zorluk derecesine uygun şekilde insan oyunlarına yakın, doğal hamleler üretir.
              </p>
            </>
          )}

          {topic === 'notation' && (
            <>
              <p>
                Hamleler Standart Cebirsel Notasyon ile kaydedilir. Dikeyler soldan sağa{' '}
                <span className="font-mono-tabular text-gray-100">a–h</span>, yataylar aşağıdan yukarıya{' '}
                <span className="font-mono-tabular text-gray-100">1–8</span> olarak adlandırılır.
              </p>
              <ul className="space-y-1.5 text-gray-300 list-disc pl-5">
                <li>
                  <span className="font-mono-tabular text-gray-100">K, Q, R, B, N</span> simgeleri sırasıyla Şah, Vezir, Kale, Fil ve At taşlarını gösterir; piyon hamlelerinde harf yazılmaz.
                </li>
                <li>
                  <span className="font-mono-tabular text-gray-100">x</span> taş almayı,{' '}
                  <span className="font-mono-tabular text-gray-100">+</span> şah çekmeyi ve{' '}
                  <span className="font-mono-tabular text-gray-100">#</span> matı belirtir.
                </li>
                <li>
                  <span className="font-mono-tabular text-gray-100">O-O</span> kısa rok,{' '}
                  <span className="font-mono-tabular text-gray-100">O-O-O</span> uzun rok anlamına gelir.
                </li>
              </ul>
              <p>
                Geçmişteki herhangi bir hamleye dokunarak o anki tahta konumunu inceleyebilir, istediğiniz zaman canlı oyuna dönebilirsiniz.
              </p>
            </>
          )}

          {topic === 'license' && (
            <>
              <p>
                Bu uygulama, depoda yer alan GNU Genel Kamu Lisansı v3 (GPLv3) şartları kapsamında özgür yazılım olarak sunulmaktadır.
              </p>
              <p>
                Yapay zekâ motoru olarak CSSLab tarafından geliştirilen güncel Maia-3 (Chessformer 5M) ONNX modeli doğrudan cihazınız üzerinde WebAssembly ile çalışır; ilk yüklemeden sonra tarayıcı önbelleğinden çevrimdışı da oynanabilir.
              </p>
            </>
          )}
        </div>

        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-white/10 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
