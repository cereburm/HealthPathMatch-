# HealthPathMatch — Bütünleşik Yetenek ve Kariyer Platformu

HealthPathMatch, iki ayrı modülü (HEALTH ve PATHMATCH) tek bir React/TypeScript uygulamasında birleştiren platformdur.

## Modüller

### 1. HEALTH — Yetkinlik Yönetimi
- Genel görünüm ve KPI'lar
- Açık pozisyonlar ve pozisyon detayları
- Aday ve çalışan havuzu
- Yetkinlik havuzu
- Ağırlıklı eşleştirme motoru
- Yetkinlik açığı ve analitik
- Aday detayları, favoriler, mülakat ve aktivite geçmişi

### 2. PATHMATCH — Kariyer ve İç Mobilite
- İK dashboard'u
- Çalışanlar ve yetenek envanteri
- Açık pozisyonlar
- Akıllı eşleştirme ve eşleşme detayları
- Kariyer gelişim haritası
- Yetenek havuzu ve risk analizi
- Raporlar ve ROI simülatörü
- Algoritma ağırlıkları ve ayarlar
- Ürün tanıtım ekranı

Üst menüdeki modül seçicisi ile iki modül arasında geçiş yapılır. İki modülün kendi sayfaları, bileşenleri, veri modelleri ve kullanıcı akışları ayrı tutulmuştur.

## Teknoloji
- React 19 + TypeScript
- Vite
- Tailwind CSS v4
- Express
- Lucide React
- Google Gemini API (isteğe bağlı)

## Yerel çalıştırma

```bash
npm install
cp .env.example .env
npm run dev
```

Uygulama `http://localhost:3000` adresinde açılır.

## Production / Render

- Build Command: `npm install && npm run build`
- Start Command: `npm start`
- Environment:
  - `NODE_ENV=production`
  - `GEMINI_API_KEY` (isteğe bağlı; PATHMATCH derin AI değerlendirmeleri için)
  - `PORT` (Render otomatik sağlar)

Render'da tek bir Web Service ve tek bir GitHub deposu kullanılır. Her iki modül aynı Express sunucusunu ve aynı frontend build'ini kullanır.

## API uçları
HEALTH modülünün mevcut API uçları korunmuştur. PATHMATCH'in AI değerlendirmesi için `/api/ai/match-analysis` uç noktası aynı sunucuya eklenmiştir. `/api/health` birleşik servis sağlık kontrolüdür.

## Notlar
- PATHMATCH modülünün çalışan/pozisyon demo verileri mevcut `localStorage` anahtarları üzerinden saklanmaya devam eder.
- HEALTH modülünün mevcut Express servisleri ve demo veri modeli korunmuştur.
- Gemini anahtarı tanımlı değilse PATHMATCH AI değerlendirmesi yerel metin senteziyle çalışır.
- Bu paket kaynak kodudur; mevcut Render sitelerine otomatik deploy yapmaz. Yayına almak için bu klasörü yeni HealthPathMatch GitHub deposuna yükleyip Render'da yeni Web Service oluşturun.
