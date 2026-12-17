import React, { useEffect, useState } from 'react';
import { X, RotateCcw, BookOpen, Hash, Scale, Shield, Bell } from 'lucide-react';
import { AppSettings, DEFAULT_SETTINGS } from '../types/settings';
import { BOARD_THEME_OPTIONS, BOARD_THEMES } from './ChessBoard';
import { ChessPiece, PIECE_SET_OPTIONS } from './ChessPiece';
import { PWAInstallButton } from './PWAInstallButton';
import { InfoTopic } from './InfoModal';
import {
  getNotificationPermission,
  isAndroidWebViewEnvironment,
  isNotificationSupported,
  NotificationPermissionState,
  requestNotificationPermission,
  showAppNotification,
  syncNotificationPermission,
} from '../utils/notifications';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
  onOpenInfo: (topic: Exclude<InfoTopic, null>) => void;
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
  onOpenInfo,
  onClose,
}) => {
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission(),
  );
  const [notifTestStatus, setNotifTestStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [testingNotif, setTestingNotif] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setNotifPermission(getNotificationPermission());
    setNotifTestStatus(null);
    void syncNotificationPermission().then((perm) => {
      if (active) setNotifPermission(perm);
    });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const handleToggleNotifications = async (nextEnabled: boolean) => {
    update('notificationsEnabled', nextEnabled);
    setNotifTestStatus(null);
    if (nextEnabled && isNotificationSupported()) {
      const current = await syncNotificationPermission();
      setNotifPermission(current);
      if (current === 'default') {
        const result = await requestNotificationPermission();
        setNotifPermission(result);
      }
    }
  };

  const handleRequestPermission = async () => {
    const result = await requestNotificationPermission();
    setNotifPermission(result);
    setNotifTestStatus(null);
  };

  const handleSendTestNotification = async () => {
    setTestingNotif(true);
    setNotifTestStatus(null);
    try {
      let currentPerm = await syncNotificationPermission();
      setNotifPermission(currentPerm);
      if (currentPerm === 'default') {
        currentPerm = await requestNotificationPermission();
        setNotifPermission(currentPerm);
      }
      if (currentPerm !== 'granted') {
        setNotifTestStatus({
          ok: false,
          message:
            currentPerm === 'denied'
              ? 'Bildirim izni engellenmiş. Uygulama veya tarayıcı ayarlarından izin verin.'
              : currentPerm === 'unsupported'
                ? 'Bu APK veya WebView ortamında bildirim desteği bulunamadı.'
                : 'Bildirim göndermek için izin verilmesi gerekiyor.',
        });
        return;
      }

      const res = await showAppNotification({
        title: 'Satranç Bildirim Testi',
        body: 'Bildirimler cihazınızda aktif olarak çalışıyor.',
        tag: `test-${Date.now()}`,
      });
      if (res.ok) {
        setNotifTestStatus({
          ok: true,
          message: 'Test bildirimi gönderildi.',
        });
      } else {
        setNotifTestStatus({
          ok: false,
          message: res.reason || 'Bildirim gönderilemedi.',
        });
      }
    } finally {
      setTestingNotif(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="w-full max-w-lg bg-[#1C2129] border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90dvh]"
      >
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10 shrink-0">
          <h2 id="settings-modal-title" className="font-display text-lg sm:text-xl font-semibold text-gray-100">
            Ayarlar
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

        <div className="p-4 sm:p-6 space-y-5 sm:space-y-6 overflow-y-auto">
          {/* Bilgisayar Ayarları */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-amber-400">Bilgisayar Ayarları</h3>

            <div>
              <label className="block text-sm font-medium text-gray-100 mb-2">
                Bilgisayarın Oyun Tarzı
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/6">
                {[
                  { value: 0, label: 'En İyi Hamle' },
                  { value: 0.15, label: 'Dengeli' },
                  { value: 0.45, label: 'Sürprizli' },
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
                Bilgisayarın Düşünme Süresi
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/6">
                {[
                  { value: 0, label: 'Hızlı' },
                  { value: 350, label: 'Normal' },
                  { value: 800, label: 'Sakin' },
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

            {/* Live Preview Strip */}
            {(() => {
              const previewPalette = BOARD_THEMES[settings.boardTheme] ?? BOARD_THEMES.walnut;
              const previewPieces: { type: 'k' | 'n' | 'q' | 'r'; color: 'w' | 'b'; isLight: boolean }[] = [
                { type: 'k', color: 'w', isLight: true },
                { type: 'n', color: 'w', isLight: false },
                { type: 'q', color: 'b', isLight: true },
                { type: 'r', color: 'b', isLight: false },
              ];
              return (
                <div
                  style={{
                    backgroundColor: previewPalette.frame,
                    borderColor: previewPalette.border,
                  }}
                  className="p-2 rounded-xl border"
                  aria-label="Seçili tahta ve taş önizlemesi"
                >
                  <div className="grid grid-cols-4 rounded-lg overflow-hidden ring-1 ring-black/35">
                    {previewPieces.map((sq, idx) => (
                      <div
                        key={idx}
                        style={{
                          backgroundColor: sq.isLight ? previewPalette.light : previewPalette.dark,
                        }}
                        className="h-12 sm:h-14 flex items-center justify-center p-1.5"
                      >
                        <ChessPiece
                          type={sq.type}
                          color={sq.color}
                          pieceSet={settings.pieceSet}
                          className="w-9 h-9 sm:w-10 sm:h-10"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div>
              <label className="block text-sm font-medium text-gray-100 mb-2">Tahta Teması</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 bg-[#12151A] rounded-xl border border-white/8">
                {BOARD_THEME_OPTIONS.map((th) => {
                  const active = settings.boardTheme === th.value;
                  return (
                    <button
                      key={th.value}
                      type="button"
                      onClick={() => update('boardTheme', th.value)}
                      className={`min-h-[42px] py-1.5 px-3 sm:px-2.5 rounded-lg flex items-center justify-start gap-2.5 sm:gap-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#262C36] text-white ring-1 ring-amber-400/70 shadow-sm'
                          : 'text-gray-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <span
                        className="grid grid-cols-2 w-4 h-4 rounded-[3px] overflow-hidden border border-black/35 shrink-0"
                        aria-hidden="true"
                      >
                        <span style={{ backgroundColor: th.palette.light }} />
                        <span style={{ backgroundColor: th.palette.dark }} />
                        <span style={{ backgroundColor: th.palette.dark }} />
                        <span style={{ backgroundColor: th.palette.light }} />
                      </span>
                      <span>{th.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-100 mb-2">Taş Tasarımı</label>
              <div className="flex flex-wrap justify-center gap-1.5 p-1.5 bg-[#12151A] rounded-xl border border-white/8">
                {PIECE_SET_OPTIONS.map((ps) => {
                  const active = (settings.pieceSet ?? 'classic') === ps.value;
                  return (
                    <button
                      key={ps.value}
                      type="button"
                      onClick={() => update('pieceSet', ps.value)}
                      className={`w-[calc(33.333%-4px)] sm:w-[calc(20%-5px)] min-h-[60px] py-1.5 px-1.5 rounded-lg flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#262C36] text-white ring-1 ring-amber-400/70 shadow-sm'
                          : 'text-gray-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <span className="flex items-center justify-center gap-1" aria-hidden="true">
                        <span className="w-6 h-6 rounded bg-[#181C22] border border-white/10 p-0.5 flex items-center justify-center">
                          <ChessPiece type="n" color="w" pieceSet={ps.value} />
                        </span>
                        <span className="w-6 h-6 rounded bg-[#F4F4F5] border border-white/25 p-0.5 flex items-center justify-center">
                          <ChessPiece type="k" color="b" pieceSet={ps.value} />
                        </span>
                      </span>
                      <span>{ps.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <ToggleRow
                label="Kare Harf ve Rakamları (a–h / 1–8)"
                description="Tahtanın kenarındaki kare koordinatlarını gösterir"
                checked={settings.showCoordinates}
                onToggle={(v) => update('showCoordinates', v)}
              />
              <ToggleRow
                label="Gidilebilecek Kareleri Göster"
                description="Taşa dokunduğunuzda oynanabilecek kareleri işaretler"
                checked={settings.showLegalMoves}
                onToggle={(v) => update('showLegalMoves', v)}
              />
              <ToggleRow
                label="Son Hamleyi Vurgula"
                description="Oynanan son hamlenin karelerini hafifçe aydınlatır"
                checked={settings.showLastMove}
                onToggle={(v) => update('showLastMove', v)}
              />
              <ToggleRow
                label="Otomatik Vezir Terfisi"
                description="Piyon son sıraya ulaştığında sormadan Vezire çevirir"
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
                description="Oyun sırasında tahmini kazanma yüzdesini üstte gösterir"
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

          {/* Uygulama Kurulumu ve Bildirimler */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-amber-400">
              Cihaz, Bildirimler ve Kurulum
            </h3>
            <div className="space-y-2.5">
              <ToggleRow
                label="Mobil Bildirimler"
                description="Arkadaşlık isteği, maç daveti, davet onayı, mesaj ve hamle sırası bildirimleri"
                checked={settings.notificationsEnabled}
                onToggle={handleToggleNotifications}
              />
              {notifPermission === 'unsupported' && (
                <p className="text-xs text-amber-200/90 leading-relaxed bg-amber-500/10 border border-amber-400/25 rounded-lg px-3 py-2.5">
                  {isAndroidWebViewEnvironment()
                    ? 'Bu APK / Android WebView sürümünde yerel bildirim eklentisi bulunamadı. APK derlemesinde bildirimlerin çalışması için Capacitor LocalNotifications eklentisi ve Android bildirim izni (POST_NOTIFICATIONS) eklenmelidir.'
                    : 'Bu tarayıcı veya ortam sistem bildirimlerini desteklemiyor. Bildirimler için güncel Chrome veya masaüstü/mobil tarayıcı kullanabilirsiniz.'}
                </p>
              )}
              {notifPermission !== 'unsupported' && settings.notificationsEnabled && notifPermission === 'default' && (
                <button
                  type="button"
                  onClick={handleRequestPermission}
                  className="w-full min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#12151A] hover:bg-[#262C36] border border-amber-400/35 text-xs font-semibold text-amber-300 transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4 shrink-0" />
                  <span>Bildirim İzni Ver</span>
                </button>
              )}
              {notifPermission !== 'unsupported' && settings.notificationsEnabled && notifPermission !== 'denied' && (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={testingNotif}
                    onClick={() => void handleSendTestNotification()}
                    className="w-full min-h-[40px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#12151A] hover:bg-[#262C36] border border-white/10 text-xs font-medium text-gray-200 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Bell className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>{testingNotif ? 'Gönderiliyor...' : 'Test Bildirimi Gönder'}</span>
                  </button>
                  {notifTestStatus && (
                    <p
                      className={`text-xs rounded-lg px-3 py-2 border ${
                        notifTestStatus.ok
                          ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
                          : 'text-rose-300 bg-rose-500/10 border-rose-500/25'
                      }`}
                    >
                      {notifTestStatus.message}
                    </p>
                  )}
                  <p className="text-[11px] text-gray-400 leading-relaxed">
                    Not: Android pil tasarrufu nedeniyle uygulama arka planda uzun süre
                    beklediğinde bağlantı uyutulabilir.
                  </p>
                </div>
              )}
              {notifPermission === 'denied' && (
                <p className="text-xs text-rose-300/90 leading-relaxed bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                  Bildirim izni engellenmiş görünüyor. Bildirim almak için cihazınızın uygulama
                  ayarlarından veya tarayıcı site ayarlarından bildirimlere izin verebilirsiniz.
                </p>
              )}
            </div>
            <div className="pt-2 border-t border-white/6">
              <label className="block text-sm font-medium text-gray-100 mb-1">
                Online Maç Otomatik Kapanma Süresi
              </label>
              <p className="text-xs text-gray-400 mb-2">
                İki taraftan biri hamle yapmadığında aktif maç bu süre sonunda otomatik kapanır
              </p>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/6">
                {[
                  { value: 72, label: '72 Saat' },
                  { value: 120, label: '5 Gün' },
                  { value: 168, label: '1 Hafta' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => update('onlineAutoCloseHours', opt.value)}
                    className={`min-h-[40px] py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      (settings.onlineAutoCloseHours ?? 72) === opt.value
                        ? 'bg-[#262C36] text-white shadow-sm'
                        : 'text-gray-400 hover:text-gray-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <PWAInstallButton />
          </section>

          <hr className="border-white/8" />

          {/* Bilgi ve Kurallar */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-amber-400">Bilgi ve Kurallar</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => onOpenInfo('rules')}
                className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#12151A] hover:bg-[#262C36] border border-white/10 text-xs font-medium text-gray-200 transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Kurallar</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenInfo('notation')}
                className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#12151A] hover:bg-[#262C36] border border-white/10 text-xs font-medium text-gray-200 transition-colors cursor-pointer"
              >
                <Hash className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Notasyon</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenInfo('privacy')}
                className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#12151A] hover:bg-[#262C36] border border-white/10 text-xs font-medium text-gray-200 transition-colors cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Gizlilik</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenInfo('license')}
                className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#12151A] hover:bg-[#262C36] border border-white/10 text-xs font-medium text-gray-200 transition-colors cursor-pointer"
              >
                <Scale className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Lisans</span>
              </button>
            </div>
          </section>

          <p className="pt-1 text-center text-[11px] font-medium tracking-wider text-gray-500">
            Powered by S.ERKUT
          </p>
        </div>

        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-white/10 bg-[#171B22] flex flex-wrap items-center justify-between gap-3 shrink-0">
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
