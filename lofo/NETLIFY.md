# Migrasi LoFo ke Netlify dan Telegram

## Arsitektur baru

```text
Browser → Netlify Functions → Netlify Blobs
                         └→ Telegram Bot API → grup Telegram
```

PHP, InfinityFree, MySQL, Cloudflare Worker, dan Turnstile tidak dipakai pada
alur baru. Functions memvalidasi formulir, menyimpan barang dan foto di Netlify
Blobs, lalu mengirim notifikasi langsung ke grup. Jika Telegram gagal, barang
tetap tersimpan dan kode pengelolaan tetap ditampilkan.

Netlify Blobs cocok untuk situs kecil dengan daftar barang sederhana. Ini
penyimpanan key-value, bukan database relasional; seluruh daftar dimuat dari
Blobs untuk pencarian/filter di browser. Jika jumlah data atau beban tulis
meningkat banyak, evaluasi database relasional sebelum skala layanan.

## Sebelum deploy: cadangkan dan ekspor data lama

Jangan hapus database InfinityFree sebelum migrasi selesai dan diverifikasi.
Buat backup database dan ekspor satu baris per barang melalui phpMyAdmin.
Gunakan query berikut (foto utama saja):

```sql
SELECT
    b.id_barang,
    b.nama_barang,
    b.id_kategori,
    k.nama_kategori AS kategori,
    b.deskripsi,
    b.lokasi_ditemukan,
    b.tanggal_ditemukan,
    b.kontak_penemu,
    b.status,
    b.created_at,
    b.token_edit,
    f.nama_file AS foto
FROM barang b
LEFT JOIN kategori k ON k.id_kategori = b.id_kategori
LEFT JOIN foto_barang f
    ON f.id_barang = b.id_barang AND f.foto_utama = 1
ORDER BY b.id_barang;
```

Ekspor hasil query sebagai JSON yang berisi array baris. Jika phpMyAdmin
menghasilkan object pembungkus, endpoint impor juga menerima format
`{"items":[ ... ]}`. Simpan ekspor lokal dengan nama `legacy-export.json`;
ekspor berisi kontak dan token pengelolaan, jadi jangan unggah ke repositori
publik atau bagikan.

Salin **seluruh** direktori `uploads/` dari InfinityFree ke project sebelum
deploy; folder lokal yang ada mungkin tidak memuat semua foto di hosting lama.
Foto dalam data lama merujuk ke nama file di direktori tersebut. Foto baru
akan disimpan di Netlify Blobs.

## Deploy ke Netlify

1. Rotasikan password database InfinityFree karena sebelumnya password
   tersimpan di source PHP. Kode PHP lama akan dihapus dari project, tetapi
   mengganti password tetap langkah keamanan yang diperlukan.
2. Push project ke repositori Git privat, lalu di Netlify pilih **Add new site
   → Import an existing project** dan hubungkan repositori itu. Jangan gunakan
   Netlify Drop untuk deploy ini: Functions dan dependency Blobs perlu proses
   build Netlify.
3. Biarkan Base directory kosong. `netlify.toml` mengatur build command,
   Publish directory `dist`, dan Functions directory `netlify/functions`.
   Script build hanya menyalin halaman, CSS, JavaScript, aset, dan foto lama ke
   `dist`, sehingga source Function dan ekspor database tidak dipublikasikan.
4. Di pengaturan situs **Environment variables**, tambahkan:
   - `BOT_TOKEN`: token bot Telegram dari BotFather.
   - `TELEGRAM_GROUP_IDS`: ID grup negatif, dipisah koma. Kode menyediakan dua
     ID default lama jika variabel ini tidak diatur; atur nilai ini bila tujuan
     grup berbeda.
   - `MIGRATION_SECRET`: nilai acak panjang, hanya sementara untuk impor.
5. Pastikan bot sudah ada di setiap grup tujuan dan memiliki izin mengirim
   pesan. Jangan menaruh token bot di HTML, JavaScript, atau repositori.
6. Deploy ulang setelah environment variables disimpan. Node.js `22.12` atau
   lebih baru digunakan untuk dependency Netlify Blobs.
7. Setelah deploy, cek `https://NAMA-SITUS.netlify.app/api/kategori` dan
   `/api/barang`; keduanya harus menjawab JSON dengan `success: true`.

## Impor data dan foto lama

1. Pastikan ekspor JSON dan seluruh foto lama di `uploads/` sudah tersedia
   dalam project sebelum deploy.
2. Siapkan header `Authorization: Bearer <MIGRATION_SECRET>` dan kirim
   `legacy-export.json` sebagai JSON ke
   `https://NAMA-SITUS.netlify.app/api/import-legacy`.
   Endpoint menerima maksimal 250 barang dan 1 MB per request; pecah ekspor
   menjadi beberapa batch jika melebihi batas. PowerShell contoh:

   ```powershell
   $secureSecret = Read-Host "MIGRATION_SECRET" -AsSecureString
   $secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureSecret)
   try {
     $secret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer)
   } finally {
     [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer)
   }
   $headers = @{ Authorization = "Bearer $secret" }
   $body = Get-Content ".\legacy-export.json" -Raw
   Invoke-RestMethod `
     -Uri "https://NAMA-SITUS.netlify.app/api/import-legacy" `
     -Method Post `
     -Headers $headers `
     -ContentType "application/json" `
     -Body $body
   ```

3. Respons `imported` menunjukkan jumlah data baru; `skipped` berarti ID sudah
   pernah diimpor. Endpoint mempertahankan ID dan kode pengelolaan lama.
4. Setelah impor berhasil, hapus `MIGRATION_SECRET` dari pengaturan Netlify,
   hapus `netlify/functions/import-legacy.mjs`, lalu deploy ulang. Endpoint
   impor akan hilang.
5. Periksa beranda, daftar, detail barang, foto lama, dan satu pengujian
   perubahan status menggunakan kode pengelolaan lama.

Ekspor dan backup data lokal dapat dihapus setelah migrasi sudah diverifikasi
dan Anda menyimpan backup secara aman sesuai kebutuhan.

## Uji posting dan notifikasi

1. Buka halaman posting dari hostname Netlify, isi formulir, pilih foto JPG/PNG
   di bawah 5 MB, lalu kirim.
2. Pastikan barang tersimpan, kode pengelolaan muncul, foto dapat dibuka, dan
   notifikasi masuk ke grup.
3. Jika barang tersimpan tetapi notifikasi gagal, periksa Function logs pada
   Netlify. Pastikan `BOT_TOKEN`, `TELEGRAM_GROUP_IDS`, ID grup, dan izin bot
   benar. Respons halaman membedakan terkirim penuh, sebagian, dan gagal.

Form memakai honeypot dan pembatasan posting sederhana per IP. Ini bukan
pengganti CAPTCHA yang kuat; Turnstile dihapus agar situs hanya bergantung pada
Netlify dan Telegram. Pantau log dan spam setelah situs publik.

## Catatan operasional

- Functions tersedia di `/api/barang`, `/api/kategori`, `/api/tambah-barang`,
  `/api/update-status`, dan `/api/foto`.
- Rahasia Telegram disimpan hanya di environment variables Netlify.
- Jangan hapus akun/database InfinityFree sampai jumlah data, foto, dan fungsi
  situs baru cocok. Setelah itu Anda dapat menghentikan hosting lama; backup
  database tetap disarankan.
