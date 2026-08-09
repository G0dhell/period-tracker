# Siklus — Aplikasi Pelacak & Prediksi Menstruasi

Aplikasi web full-stack untuk mencatat siklus menstruasi dan memprediksi:
- Perkiraan tanggal menstruasi berikutnya
- Rata-rata panjang siklus & lama haid
- Perkiraan masa subur & ovulasi
- Riwayat catatan siklus, dengan login per-pengguna

**Stack:** Node.js + Express (backend & API) · PostgreSQL (database) · HTML/CSS/JS murni (frontend, tanpa framework, jadi ringan).

---

## 1. Struktur Proyek

```
period-tracker/
├── server.js          → Server Express + semua API endpoint
├── db.js              → Koneksi ke PostgreSQL
├── schema.sql          → Skema tabel (referensi; otomatis dibuat saat server start)
├── package.json
├── .env.example        → Contoh isi file .env
└── public/
    ├── index.html
    ├── style.css
    └── app.js
```

## 2. Menjalankan di Komputer Lokal (opsional, untuk coba-coba dulu)

1. Install Node.js versi 18+ dari https://nodejs.org
2. Install dependency:
   ```bash
   npm install
   ```
3. Siapkan PostgreSQL lokal (atau langsung pakai Neon dari langkah 3 di bawah — lebih gampang).
4. Salin `.env.example` menjadi `.env`, lalu isi `DATABASE_URL` dan `JWT_SECRET`.
5. Jalankan:
   ```bash
   npm start
   ```
6. Buka `http://localhost:3000` di browser.

Kalau kamu ingin langsung publish tanpa setup lokal, lewati bagian ini dan langsung ke Langkah 3.

---

## 3. Deploy Gratis — Step by Step

Kita pakai 2 layanan gratis:
- **Neon** (https://neon.tech) → database PostgreSQL gratis
- **Render** (https://render.com) → hosting web service Node.js gratis

Kedua layanan ini punya free tier tanpa perlu kartu kredit untuk Neon, dan Render juga tidak wajib kartu kredit untuk web service gratis.

### Langkah A — Upload kode ke GitHub

1. Buat akun di https://github.com kalau belum punya.
2. Klik tombol **"New repository"** (ikon `+` di pojok kanan atas → "New repository").
3. Isi nama repo, misal `period-tracker`. Set ke **Public** atau **Private** (bebas). Jangan centang "Add README" karena kita sudah punya. Klik **Create repository**.
4. Di komputer, masuk ke folder project ini lalu jalankan (ganti URL dengan punya kamu, ada di halaman repo setelah dibuat):
   ```bash
   cd period-tracker
   git init
   git add .
   git commit -m "Initial commit: aplikasi pelacak menstruasi"
   git branch -M main
   git remote add origin https://github.com/USERNAME-KAMU/period-tracker.git
   git push -u origin main
   ```
   > File `.env` tidak akan ikut ter-upload karena sudah masuk `.gitignore` — aman, karena isinya rahasia.

### Langkah B — Buat Database PostgreSQL Gratis di Neon

1. Buka https://neon.tech → klik **Sign Up** (bisa langsung pakai akun GitHub).
2. Setelah masuk dashboard, klik **Create a project**.
3. Isi nama project (misal `period-tracker-db`), pilih region terdekat (misal Singapore), lalu klik **Create project**.
4. Setelah project dibuat, Neon akan menampilkan **Connection String**, contohnya:
   ```
   postgresql://namauser:password@ep-xxxx-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```
5. **Copy connection string ini** — kamu akan pakai sebagai `DATABASE_URL` di langkah berikutnya. Simpan sementara di notepad.

> Kamu tidak perlu membuat tabel manual — aplikasi ini otomatis membuat tabel `users` dan `cycles` saat pertama kali start (lihat fungsi `initDb()` di `server.js`).

### Langkah C — Deploy Web App di Render

1. Buka https://render.com → **Sign Up** (bisa pakai akun GitHub, ini juga akan memudahkan koneksi repo).
2. Di dashboard Render, klik **New +** → pilih **Web Service**.
3. Hubungkan akun GitHub kamu kalau diminta, lalu pilih repository `period-tracker` yang tadi kamu push.
4. Isi konfigurasi berikut:
   - **Name**: bebas, misal `period-tracker`
   - **Region**: pilih yang terdekat (misal Singapore)
   - **Branch**: `main`
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: pilih **Free**
5. Scroll ke bagian **Environment Variables**, klik **Add Environment Variable**, lalu tambahkan:
   | Key | Value |
   |---|---|
   | `DATABASE_URL` | (paste connection string dari Neon di Langkah B) |
   | `JWT_SECRET` | string acak bebas, misal `siklus-app-secret-2026-xyz123` (semakin acak semakin aman) |
   | `NODE_ENV` | `production` |
6. Klik **Create Web Service**.
7. Render akan otomatis build & deploy. Tunggu beberapa menit sampai status jadi **Live** (bisa dipantau di tab **Logs**).
8. Setelah selesai, Render akan memberikan URL publik, contoh:
   ```
   https://period-tracker.onrender.com
   ```
   Buka URL itu — aplikasi kamu sudah online! 🎉

### Catatan tentang Free Tier Render

- Web service gratis Render akan "tidur" (sleep) otomatis setelah ~15 menit tidak ada trafik, dan butuh sekitar 30–60 detik untuk "bangun" lagi saat ada yang membuka website. Ini normal untuk tier gratis.
- Kalau butuh selalu aktif tanpa jeda, kamu perlu upgrade ke paid plan Render, atau pakai layanan lain seperti Railway.app (juga ada free tier dengan skema berbeda) — tapi untuk mulai/portofolio, tier gratis Render ini sudah cukup.

---

## 4. Cara Update Aplikasi Setelah Deploy

Setiap kali kamu ubah kode dan mau update yang sudah online:
```bash
git add .
git commit -m "Update fitur X"
git push
```
Render otomatis mendeteksi push baru ke branch `main` dan re-deploy otomatis.

---

## 5. Fitur yang Tersedia

- **Registrasi & login** per pengguna (password di-hash dengan bcrypt, sesi pakai JWT di cookie httpOnly)
- **Catat siklus**: tanggal mulai, tanggal selesai (opsional), catatan bebas
- **Prediksi otomatis**:
  - Rata-rata panjang siklus (dihitung dari selisih antar tanggal mulai haid)
  - Rata-rata lama haid
  - Perkiraan tanggal haid berikutnya
  - Perkiraan ovulasi & masa subur (14 hari sebelum perkiraan haid berikutnya, ± beberapa hari)
- **Riwayat** semua catatan, bisa dihapus
- Ring visual menunjukkan hari ke berapa dalam siklus saat ini

## 6. Keamanan & Privasi

- Password disimpan dalam bentuk hash (bcrypt), bukan teks biasa.
- Setiap user hanya bisa melihat & mengubah data miliknya sendiri (dibatasi lewat `user_id` di setiap query).
- **Penting**: data menstruasi adalah data sensitif. Jangan bagikan `JWT_SECRET` atau `DATABASE_URL` ke publik, dan pertimbangkan membuat repo GitHub-nya **Private** kalau menyimpan data pengguna asli.

## 7. Pengembangan Lanjutan (opsional, ide kalau mau lanjut)

- Tambah kalender visual bulanan yang menandai hari perkiraan haid & masa subur
- Notifikasi email/WhatsApp H-3 sebelum perkiraan haid
- Grafik tren panjang siklus dari waktu ke waktu
- Export data ke PDF/Excel
- Mode gelap (dark mode)

---

**Disclaimer**: Aplikasi ini memberikan perkiraan berdasarkan data historis, bukan alat diagnosis medis. Untuk hal-hal terkait kesehatan reproduksi, tetap konsultasikan ke dokter atau bidan.
