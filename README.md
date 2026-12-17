<div align="center">
  <img src="public/pwa-512x512.png" alt="Satranç Logo" width="84" height="84" />
  <h1>Satranç</h1>
  <p>
    <strong>Sade, modern, yapay zekâ ve gerçek zamanlı online destekli PWA satranç uygulaması</strong>
  </p>

  <p>
    <a href="https://sauth-09.github.io/Satranc/">
      <img src="https://img.shields.io/badge/Canlı_Uygulama-sauth--09.github.io%2FSatranc-FBBF24?style=for-the-badge&logo=githubpages&logoColor=12151A" alt="Canlı Uygulama" />
    </a>
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/Lisans-GPL--3.0-blue?style=for-the-badge" alt="GPL-3.0 Lisansı" />
    </a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 6" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Firebase-Firestore_%26_Auth-FFCA28?style=flat-square&logo=firebase&logoColor=black" alt="Firebase" />
    <img src="https://img.shields.io/badge/Maia--3-ONNX_WebAssembly-10B981?style=flat-square" alt="Maia-3 ONNX" />
    <img src="https://img.shields.io/badge/PWA-Çevrimdışı_Destek-8B5CF6?style=flat-square" alt="PWA" />
  </p>
</div>

---

## Genel Bakış

**Satranç**, gereksiz karmaşıklıktan uzak, hem masaüstünde hem mobilde akıcı çalışan; tarayıcı içinde **Maia-3 sinir ağı** ile insan benzeri yapay zekâya karşı oynayabileceğiniz, aynı ekranda 2 kişilik maç yapabileceğiniz ve **Firebase** altyapısı üzerinden arkadaşlarınızla gerçek zamanlı online karşılaşmalar düzenleyebileceğiniz modern bir web ve **PWA** uygulamasıdır.

**Oyun Sayfası:** [https://sauth-09.github.io/Satranc/](https://sauth-09.github.io/Satranc/)

---

## Öne Çıkan Özellikler

### Oyun Modları
- **Bilgisayara Karşı (Maia-3 Yapay Zekâ):** Tarayıcıda doğrudan **ONNX Runtime WebAssembly** üzerinde çalışan **CSSLab Maia-3 (5M)** sinir ağı ile gerçekçi hamleler ve internet bağlantısı olmadığında bile devreye giren yedek Minimax motoru.
  - **4 Zorluk Seviyesi:** `Kolay (850)` · `Orta (1500)` · `Zor (1900)` · `Usta (2200)`
  - **Oyun Tarzı ve Düşünme Süresi:** En İyi Hamle / Dengeli / Sürprizli tarz seçimi ve Hızlı / Normal / Sakin yanıt süreleri.
- **Online Çok Oyunculu:**
  - Tek tıkla oda oluşturma ve `?oda=...` bağlantısı ile davet etme.
  - 6 haneli benzersiz arkadaş koduyla arkadaş ekleme, gerçek zamanlı çevrimiçi durum takibi ve anlık maç daveti.
  - Canlı saat senkronizasyonu, beraberlik teklifi, rövanş isteği ve anlık maç içi sohbet (okunmamış mesaj uyarısı ve mesaj zaman damgası ile).
- **Aynı Ekran (2 Kişilik):** Tek cihazda karşılıklı oynama ve isteğe bağlı her hamlede tahtayı otomatik çevirme seçeneği.

### Süre ve Oyun Kontrolleri
- **Süre Kontrolleri:** `Süresiz`, `3+2`, `5+0`, `10+0`
- **Oyun İçi Yardımcılar:** Hamle geri alma (yerel/bot), ipucu önerisi, tahtayı çevirme, alınan/kaptırılan taş ve materyal puan farkı takibi, son hamle tarih/saat bilgisi.
- **Konum Analizi ve Dışa Aktarım:**
  - Tek tıkla konum değerlendirmesi (Kazanma / Berabere / Kaybetme yüzdeleri ve aday hamle önerileri).
  - Başlangıç zamanı ve canlı oynama süresi takibi.
  - İlk/önceki/sonraki/son hamleler arasında gezinme ve tek dokunuşla **FEN** ile **PGN** kopyalama.

### Arayüz, Özelleştirme ve PWA
- **Duyarlı Tasarım:** Telefon (dikey & kısa yatay), tablet ve geniş masaüstü ekranlara özel optimize edilmiş yerleşim.
- **Kişiselleştirme:** Farklı tahta temaları, yasal hamle noktaları, son hamle vurgusu, koordinat gösterimi, otomatik vezir terfisi ve Web Audio API ses efektleri.
- **Kurulabilir PWA & Tam Ekran:** Çevrimdışı önbellekleme, ana ekrana kurulum, tarayıcıda tam ekran düğmesi ve oturumu kaybetmeden güncellemeleri alan **Uygulamayı Yenile** butonu.

---

## Teknoloji Yığını

| Alan | Kullanılan Teknoloji |
| :--- | :--- |
| **Ön Yüz (UI)** | React 19, TypeScript, Tailwind CSS v4, Lucide React |
| **Derleme & PWA** | Vite 6, `vite-plugin-pwa` (Workbox) |
| **Satranç Kuralları** | `chess.js` |
| **Yapay Zekâ Motoru** | `maia3-js`, `onnxruntime-web` (WASM) |
| **Online Altyapı** | Firebase Authentication (Misafir, E-posta & Google) & Cloud Firestore |
| **Kod Kalitesi** | ESLint, `@firebase/eslint-plugin-security-rules` |

---

## Kurulum ve Geliştirme

Projeyi yerel ortamınızda çalıştırmak için **Node.js 20+** (önerilen: Node 22) gereklidir.

```bash
# 1. Depoyu klonlayın
git clone https://github.com/Sauth-09/Satranc.git
cd Satranc

# 2. Bağımlılıkları yükleyin
npm install

# 3. Geliştirme sunucusunu başlatın (http://localhost:3000)
npm run dev
```

### Diğer Komutlar

```bash
# Tip kontrolü ve üretim derlemesi
npm run build

# Derlenen paketi yerel olarak önizleme
npm run preview

# ESLint ve Firestore güvenlik kuralları kontrolü
npm run lint
```

---

## Dağıtım (GitHub Pages & Android)

- **Web / PWA:** `.github/workflows/deploy.yml` iş akışı sayesinde `main` dalına yapılan her gönderimde uygulama otomatik olarak `VITE_BASE_PATH=/Satranc/` yapılandırmasıyla derlenir ve **GitHub Pages** üzerine yayınlanır.
- **Android Debug APK:** `.github/workflows/android-apk.yml` her `main` güncellemesinde test amaçlı Debug APK üretir.
- **Google Play Store Release (`.aab`):** `.github/workflows/android-release.yml` manuel çalıştırma (`workflow_dispatch`) veya `v*` etiketiyle API 35+ uyumlu Android App Bundle (`.aab`) üretir. Play Console hesabı açtığınızda imzalı `.aab` almak için depo **Settings → Secrets and variables → Actions** altına şu 4 gizli anahtarı eklemeniz yeterlidir:
  - `ANDROID_KEYSTORE_BASE64` (`.jks` dosyasının base64 çıktısı)
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`
- **Google Play Politika Sayfaları:**
  - Gizlilik Politikası: `https://sauth-09.github.io/Satranc/privacy.html`
  - Hesap ve Veri Silme: `https://sauth-09.github.io/Satranc/account-deletion.html`

---

## Proje Yapısı

```text
Satranc/
├── .github/workflows/    # GitHub Pages otomatik derleme ve yayınlama akışı
├── public/               # PWA ikonları, Maia-3 ONNX modeli ve ORT WASM dosyaları
├── src/
│   ├── components/       # Tahta, modallar, sohbet, analiz, profil ve görünüm bileşenleri
│   ├── contexts/         # Firebase kimlik doğrulama ve gerçek zamanlı abonelik bağlamı
│   ├── engine/           # Maia-3 ONNX ve yedek Minimax motor katmanı
│   ├── services/         # Firestore online oda, arkadaşlık ve sohbet servisleri
│   ├── types/            # Oyun, ayar ve online veri tipleri
│   └── utils/            # Yardımcı hesaplamalar, ses, tarih/süre ve yerel depolama
├── firestore.rules       # Doğrulanmış Firestore güvenlik kuralları
└── vite.config.ts        # Vite ve Workbox PWA yapılandırması
```

---

## Lisans

Bu proje **GNU General Public License v3.0 (GPL-3.0)** altında lisanslanmıştır. Ayrıntılar için [`LICENSE`](LICENSE) dosyasına bakabilirsiniz.

<div align="center">
  <sub>Powered by <strong>S.ERKUT</strong></sub>
</div>
