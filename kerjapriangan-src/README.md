# KerjaPriangan (versi lokal)

Portal lowongan Garut, Bandung, dan kerja dari rumah (WFH), plus panduan karier
untuk lulusan SMA/SMK. Versi ini jalan lokal dulu. Domain belum dipasang.

## Cara menjalankan

Butuh Node.js 18 ke atas. Tidak ada dependensi, tidak perlu `npm install`.

```bash
cd ~/workspace/portal-lowongan/site
node server.js
```

Buka http://localhost:4173

Ganti port atau PIN lewat environment variable:

```bash
PORT=8080 ADMIN_PIN=pin-rahasia-kamu node server.js
```

## Admin

Buka http://localhost:4173/admin lalu masukkan PIN.

- PIN bawaan lokal: `123456`. Wajib diganti lewat `ADMIN_PIN` sebelum deploy.
- Di admin bisa menambah artikel, menambah lowongan, dan menghapus konten.
- Isi artikel: baris `## Judul` menjadi judul bagian, baris `- butir` menjadi
  daftar, baris kosong memisah paragraf.
- Lowongan yang belum aktif atau hanya latihan tampilan centang
  "Tandai sebagai contoh data" supaya tampil label Contoh.

Data tersimpan di `data/articles.json` dan `data/jobs.json`. Cadangkan dua
berkas itu secara berkala, isinya seluruh konten portal.

## Halaman yang tersedia

- `/` beranda: pencarian, lowongan terbaru, panduan karier
- `/kategori/garut`, `/kategori/bandung`, `/kategori/wfh`, `/kategori/karier`
- `/lowongan/<slug>` halaman lowongan, tombol melamar ke sumber resmi
- `/artikel/<slug>` halaman artikel
- `/cari?q=admin&wilayah=Garut` pencarian lowongan dan artikel
- `/tentang`, `/kontak`, `/privasi`, `/disclaimer`, `/anti-penipuan`
- `/sitemap.xml`, `/robots.txt`, `/ads.txt`
- `/admin` panel redaksi

## Iklan AdSense

Slot iklan saat ini berupa kotak "Ruang iklan" di beranda, kategori, artikel,
lowongan, pencarian, halaman statis, dan sidebar. Di kode, slot itu dibuat
fungsi `adSlot()` di `server.js`.

Setelah akun AdSense disetujui:

1. Ganti isi fungsi `adSlot()` dengan kode unit iklan dari AdSense.
2. Isi `/ads.txt` dengan baris dari akun AdSense (lihat komentar di berkasnya,
   diatur di `server.js` pada rute `/ads.txt`).
3. Jangan pernah mengklik iklan sendiri atau meminta orang lain mengklik.
   Itu penyebab pemutusan akun AdSense permanen.

## Checklist sebelum pasang domain

- [ ] Ganti `ADMIN_PIN`, jangan pakai PIN bawaan.
- [ ] Set `SITE_URL=https://domain-kamu` supaya canonical, sitemap, dan
      Open Graph memakai alamat publik.
- [ ] Hapus atau ganti lowongan berlabel Contoh dengan lowongan aktif dari
      sumber resmi (Karirhub, Nyari Gawe, BIMMA, laman karier perusahaan).
- [ ] Isi alamat email redaksi asli di halaman kontak.
- [ ] Pastikan server di belakang HTTPS. Cookie admin dan PIN tidak aman
      lewat HTTP publik.
- [ ] Daftarkan situs ke Google Search Console dan kirim `sitemap.xml`.
- [ ] Daftar AdSense setelah artikel original cukup banyak (strategi:
      akhir bulan ke-2, sekitar 50 artikel). Lihat
      `../analisis-strategi.md`.

Catatan deploy: data konten disimpan di berkas JSON lokal. Di hosting dengan
sistem berkas sementara (misalnya fungsi serverless), tulisan dari admin tidak
akan bertahan. Pakai server/VPS/container dengan disk persisten, atau pindah
data ke basis data sebelum deploy ke platform seperti itu.

## Uji otomatis

```bash
node test/smoke.js
```

Menguji semua rute utama, pencarian, login admin, tambah dan hapus konten,
sitemap, dan robots. Server uji jalan di port terpisah dan data dikembalikan
seperti semula setelah uji selesai.
