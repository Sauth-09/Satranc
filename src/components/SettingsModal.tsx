import React from 'react';
import { X, RotateCcw } from 'lucide-react';
import { AppSettings, DEFAULT_SETTINGS } from '../types/settings';
import { BoardTheme } from './ChessBoard';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
  onClose: () => void;
}

const ToggleRow: React.FC<{
  label: string;
  description: string;
  checked: boolean;
  onToggle: (val: boolean) => void;
}> = ({ label, description, checked, onToggle }) => (
  <button
    type="button"
    onClick={() => onToggle(!checked)}
    className="w-full flex items-center justify-between gap-4 py-3 text-left border-b border-white/6 last:border-b-0 cursor-pointer"
    role="switch"
    aria-checked={checked}
  >
    <div className="min-w-0">
      <p className="text-sm font-medium text-gray-100">{label}</p>
      <p className="text-xs text-gray-400 mt-0.5">{description}</p>
    </div>
    <span
      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border border-transparent transition-colors ${
        checked ? 'bg-amber-400' : 'bg-[#2B323D]'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-[#12151A] shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        } mt-0.5`}
      />
    </span>
  </button>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onChange,
  onClose,
}) => {
  if (!open) return null;

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="w-full max-w-lg bg-[#1C2129] border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
          <h2 id="settings-modal-title" className="font-display text-xl font-semibold text-gray-100">
            Ayrıntılı Ayarlar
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

        <div className="p-6 space-y-6 overflow-y-auto">
          {/* Motor Ayarları */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-amber-400">Yapay Zekâ ve Motor</h3>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="elo-slider" className="text-sm font-medium text-gray-100">
                  Hedef Elo Gücü
                </label>
                <span className="font-mono-tabular text-sm font-semibold text-amber-300">
                  {settings.maiaElo} Elo
                </span>
              </div>
              <input
                id="elo-slider"
                type="range"
                min={600}
                max={2600}
                step={50}
                value={settings.maiaElo}
                onChange={(e) => update('maiaElo', Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11px] text-gray-500 mt-1 font-mono-tabular">
                <span>600 (Acemi)</span>
                <span>1500 (Orta)</span>
                <span>2600 (Büyükusta)</span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-100 mb-2">
                Hamle Çeşitliliği (Sıcaklık)
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/6">
                {[
                  { value: 0, label: 'En Güçlü (0.0)' },
                  { value: 0.15, label: 'Dengeli (0.15)' },
                  { value: 0.45, label: 'Yaratıcı (0.45)' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => update('temperature', opt.value)}
                    className={`min-h-[40px] py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      Math.abs(settings.temperature - opt.value) < 0.05
                        ? 'bg-[#262C36] text-white shadow-sm'
                        : 'text-gray-400 hover:text-gray-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-100 mb-2">
                Rakip Yanıt Hızı
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/6">
                {[
                  { value: 0, label: 'Anında' },
                  { value: 350, label: 'Doğal (0.35s)' },
                  { value: 800, label: 'Yavaş (0.8s)' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => update('botDelayMs', opt.value)}
                    className={`min-h-[40px] py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      settings.botDelayMs === opt.value
                        ? 'bg-[#262C36] text-white shadow-sm'
                        : 'text-gray-400 hover:text-gray-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <hr className="border-white/8" />

          {/* Tahta Görünümü */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-amber-400">Tahta ve Görünüm</h3>

            <div>
              <label className="block text-sm font-medium text-gray-100 mb-2">Tahta Teması</label>
              <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/6">
                {(
                  [
                    { value: 'walnut', label: 'Ceviz' },
                    { value: 'green', label: 'Turnuva' },
                    { value: 'slate', label: 'Kayrak' },
                    { value: 'ebony', label: 'Abanoz' },
                  ] as { value: BoardTheme; label: string }[]
                ).map((th) => (
                  <button
                    key={th.value}
                    type="button"
                    onClick={() => update('boardTheme', th.value)}
                    className={`min-h-[40px] py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      settings.boardTheme === th.value
                        ? 'bg-[#262C36] text-white shadow-sm'
                        : 'text-gray-400 hover:text-gray-200'
                    }`}
                  >
                    {th.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <ToggleRow
                label="Kare Koordinatları (a–h / 1–8)"
                description="Tahtanın kenarındaki harf ve rakam etiketlerini gösterir"
                checked={settings.showCoordinates}
                onToggle={(v) => update('showCoordinates', v)}
              />
              <ToggleRow
                label="Yasal Hamle İşaretleri"
                description="Seçilen taşın gidebileceği kareleri nokta veya halka ile belirtir"
                checked={settings.showLegalMoves}
                onToggle={(v) => update('showLegalMoves', v)}
              />
              <ToggleRow
                label="Son Hamle Vurgusu"
                description="Oynanan son hamlenin başlangıç ve bitiş karelerini aydınlatır"
                checked={settings.showLastMove}
                onToggle={(v) => update('showLastMove', v)}
              />
              <ToggleRow
                label="Otomatik Vezir Terfisi"
                description="Piyon son sıraya ulaştığında sormadan doğrudan Vezir yapar"
                checked={settings.autoQueen}
                onToggle={(v) => update('autoQueen', v)}
              />
              <ToggleRow
                label="2 Kişilik Modda Tahtayı Çevir"
                description="Aynı ekranda oynarken her hamlede tahtayı sıradaki oyuncuya çevirir"
                checked={settings.autoFlipLocal}
                onToggle={(v) => update('autoFlipLocal', v)}
              />
              <ToggleRow
                label="Kazanma Şansını Üstte Göster"
                description="Ana panel başlığında tahmini kazanma yüzdesini gösterir"
                checked={settings.showWinChanceInHeader}
                onToggle={(v) => update('showWinChanceInHeader', v)}
              />
            </div>
          </section>

          <hr className="border-white/8" />

          {/* Ses Ayarları */}
          <section>
            <h3 className="text-xs font-semibold text-amber-400 mb-2">Ses</h3>
            <ToggleRow
              label="Hamle ve Taş Alma Sesleri"
              description="Taş hareketi, taş alma ve rok ses efektleri"
              checked={settings.soundMove}
              onToggle={(v) => update('soundMove', v)}
            />
            <ToggleRow
              label="Şah ve Oyun Sonu Uyarıları"
              description="Şah çekildiğinde ve oyun bittiğinde sesli uyarı"
              checked={settings.soundAlerts}
              onToggle={(v) => update('soundAlerts', v)}
            />
          </section>

          <hr className="border-white/8" />

          {/* Uygulama Kurulumu */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-amber-400">Cihaz ve Kurulum</h3>
            <PWAInstallButton />
          </section>
        </div>

        <div className="px-6 py-4 border-t border-white/10 bg-[#171B22] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_SETTINGS)}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-400 hover:text-gray-100 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Varsayılana Dön</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
          >
            Tamam
          </button>
        </div>
      </div>
    </div>
  );
};
