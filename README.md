# 📦 Tabungan Digital API

REST API untuk sistem celengan digital berbasis ESP32 + sensor TCS34725.
**Stack:** Node.js · Express · Firebase Firestore

---

## 🚀 Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Setup Firebase
1. Buka [Firebase Console](https://console.firebase.google.com)
2. Buat project baru (atau pakai yang sudah ada)
3. Masuk ke **Project Settings → Service Accounts**
4. Klik **"Generate new private key"** → download file JSON
5. Salin nilai dari file JSON ke `.env`

### 3. Buat file `.env`
```bash
cp .env.example .env
```
Isi dengan kredensial Firebase dari file JSON yang didownload:
```
FIREBASE_PROJECT_ID=nama-project-kamu
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@nama-project.iam.gserviceaccount.com
ESP32_SECRET_TOKEN=bebas-isi-token-rahasia
PORT=3000
```

### 4. Jalankan server
```bash
# Development (auto-restart)
npm run dev

# Production
npm start
```

---

## 📡 API Endpoints

### Transaksi

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| GET | `/api/transaksi` | Ambil semua transaksi |
| GET | `/api/transaksi?type=deposit` | Filter masuk/keluar |
| GET | `/api/transaksi/summary` | Saldo + statistik |
| POST | `/api/transaksi` | Tambah transaksi (dari ESP32) |
| DELETE | `/api/transaksi/:id` | Hapus transaksi |

### Settings

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| GET | `/api/settings` | Baca semua settings |
| PUT | `/api/settings/target` | Update target tabungan |
| POST | `/api/settings/pin/verify` | Verifikasi PIN |
| PUT | `/api/settings/pin/change` | Ganti PIN |
| PUT | `/api/settings/device` | Update info device ESP32 |
| DELETE | `/api/settings/reset` | Reset saldo ke 0 |

---

## 🔌 Contoh Request dari ESP32 (Arduino/C++)

```cpp
// POST transaksi saat uang terdeteksi
HTTPClient http;
http.begin("http://192.168.18.25:3000/api/transaksi");
http.addHeader("Content-Type", "application/json");
http.addHeader("Authorization", "Bearer esp32-token-rahasia-kamu");

String body = "{\"nominal\":50000,\"type\":\"deposit\","
              "\"sensor\":{\"r\":" + String(r) + ",\"g\":" + String(g) +
              ",\"b\":" + String(b) + "}}";

int code = http.POST(body);
```

---

## 🔌 Contoh Request dari Frontend React

```js
// Ambil summary untuk dashboard
const res  = await fetch("http://localhost:3000/api/transaksi/summary");
const data = await res.json();
// data.data.saldo, data.data.target, data.data.totalIn, dll

// Ambil semua transaksi
const res2 = await fetch("http://localhost:3000/api/transaksi");
const { data: transaksi } = await res2.json();

// Ganti PIN
await fetch("http://localhost:3000/api/settings/pin/change", {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ pinLama: "000000", pinBaru: "123456" })
});
```

---

## 🗂 Struktur Firestore

```
firestore/
├── transaksi/          ← koleksi transaksi
│   ├── {docId}
│   │   ├── nominal: 50000
│   │   ├── type: "deposit"
│   │   ├── warna: "Biru"
│   │   ├── total_saldo: 200000
│   │   ├── waktu: Timestamp
│   │   └── sensor: { r, g, b, lux }
│   └── ...
└── settings/
    └── main/
        ├── saldo: 350000
        ├── target: 500000
        ├── pinHash: "sha256hash..."
        └── deviceInfo: { ip, mac, wifi, lastSeen }
```

---

## 🛡 Keamanan

- **ESP32 → API**: pakai Bearer token di header `Authorization`
- **PIN**: disimpan sebagai SHA-256 hash, tidak pernah plain text
- **CORS**: set `origin` ke URL frontend saat production

---

## 📦 Deploy ke Railway (gratis)

```bash
# Install Railway CLI
npm install -g @railway/cli

# Login & deploy
railway login
railway init
railway up
```
Lalu set environment variables di Railway dashboard.
