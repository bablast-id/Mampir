# Mampir 🍢

**Mampir** adalah aplikasi web mobile (PWA) hyperlocal untuk menemukan **warung & UMKM micro terdekat** dengan **Rp 0 komisi**, **Rp 0 ongkir (ambil jalan kaki)**, dan **tanpa sistem rating publik** — 100% uang belanja langsung diterima penjual.

## Fitur MVP
- **Radar Sekitar (Titik Kita & UMKM)** — Visualisasi radar interaktif berbasis arah kompas & jarak GPS nyata dari posisi pengguna, lengkap dengan tata letak anti-tumpuk.
- **Peta Jalan & Satelit Asli** — Menggunakan OpenStreetMap & Esri Satellite dengan pelacakan GPS real-time (`watchPosition`), tombol *Posisi Saya*, dan dukungan tempel link Google Maps asli.
- **Pesan Ambil Sendiri (Rp 0 Fee)** — Pembeli dapat membuat tiket *Titip Siapkan* (`#JZ-...`) atau langsung chat WhatsApp, lalu membayar tunai/QRIS langsung di warung.
- **Buka Lapak 90 Detik & Lapak Saya** — Onboarding 3 langkah ramah penjual usia 50+ (foto opsional, pin GPS/link Google Maps) serta panel 1-ketukan untuk status *Buka / Hampir Habis / Tutup*, kelola stok, dan terima pesanan warga.
- **Tanpa Rating Publik** — Diganti dengan kurasi positif *Hidden Gem*, *Sorotan Warga* (gratis untuk penjual), dan *Saran Privat via WhatsApp*.
- **Dashboard Dampak Ekonomi Lokal** — Melacak uang utuh ke penjual, penghematan ongkir warga, dan efek multiplier lokal (`1,8×`).
- **PWA Installable + Akses HP** — Mendukung instalasi ke layar utama Android & iPhone, modal QR Code, dan skrip tunnel HTTPS otomatis.

## Cara Menjalankan

```powershell
# 1. Instal dependensi
npm.cmd install

# 2. Build aplikasi
npm.cmd run build

# 3. Jalankan lokal (http://localhost:3000)
npm.cmd start

# Atau jalankan beserta link HTTPS & QR Code untuk tes di HP
npm.cmd run mobile
```

Di Windows, tersedia juga peluncur 1-klik:
- `jalankan-jajanz.bat` — menjalankan server lokal & membuka browser.
- `jalankan-di-hp.bat` — menjalankan server + tunnel HTTPS publik + QR Code untuk HP.
