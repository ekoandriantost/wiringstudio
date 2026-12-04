# Catatan Perubahan Wiring Studio

Catatan ini merangkum perubahan yang tercatat pada proyek Wiring Studio hingga **4 Desember 2026**.

## Fitur aplikasi

- Merapikan susunan toolbar dan kontrol agar lebih sejajar, serta memindahkan kontrol zoom dan tema ke area indikator daya.
- Menambahkan dukungan kerja desktop: kanvas layar penuh, sidebar yang lebarnya dapat diubah, dan minimap untuk navigasi.
- Menambahkan penyuntingan routing kabel melalui titik siku yang dapat digeser, serta penanda koneksi dan persilangan.
- Menambahkan pemilihan beberapa komponen sekaligus, termasuk pemindahan dan pengaturan posisi grup.
- Mengembangkan properti label dan beban:
  - Mode **Tegangan PLN**, **Identitas/Label Saja**, dan **Beban Aktif**.
  - Input tegangan, arus, daya, faktor daya, serta proteksi.
  - Sinkronisasi perhitungan arus dan watt, status kapasitas, serta integrasi beban ke pemeriksaan panel.
- Menambahkan komponen **Trafo Daya 3 Phasa** dengan terminal L1, L2, L3, N, dan PE.
  - Preset kapasitas 50–2000 kVA dan input Uk%.
  - Deteksi koneksi 1 fasa atau 3 fasa, dengan perhitungan In, Isc, arus fasa, dan arus netral.
  - Peringatan untuk koneksi fasa yang tidak lengkap.
- Memperbaiki error runtime `ReferenceError: def is not defined` pada pemeriksaan SPD dengan menempatkan validasi SPD di dalam loop komponen.

## Login dan panduan

- Menambahkan pengaturan login GitHub melalui Cloudflare Worker. Rahasia OAuth disimpan di Worker, bukan di halaman web. Rincian konfigurasi ada di `AUTH_SETUP.md`.
- Menyiapkan panduan pengguna HTML dan prompt untuk pembuatan buku panduan.
- Menambahkan tangkapan layar untuk halaman login, ruang kerja, dan pustaka komponen.
- Memperbaiki konfigurasi Run and Debug VS Code agar membuka `index.html` langsung, tanpa bergantung pada server di `localhost:8080`.

## Pengujian yang tercatat

- Tata letak dan interaksi desktop diuji pada beberapa ukuran layar.
- Perhitungan beban dan trafo diuji untuk skenario yang dicatat; hasil arus 1 fasa dan 3 fasa diperiksa.
- Setelah perbaikan SPD, halaman dimuat ulang di browser tanpa error JavaScript; panel Problems juga tidak menemukan error pada `index.html`.
- `git diff --check` masih melaporkan whitespace berlebih pada beberapa bagian perubahan lain di `index.html`; tidak terkait dengan perbaikan runtime SPD.
- Perhitungan listrik merupakan estimasi alat bantu, bukan sertifikasi atau pengganti pemeriksaan tenaga kompeten. Nilai Isc dipengaruhi Uk% dan impedansi instalasi.

## Status berkas saat catatan dibuat

Pada saat catatan ini dibuat, branch lokal berada di `main` pada commit `8d8a484`. Pemeriksaan Git menunjukkan `index.html` masih berubah dan beberapa berkas belum dilacak: `PANDUAN_PENGGUNA.html`, `PROMPT_BUKU_PANDUAN.txt`, `_screenshot-test.png`, serta folder `manual-screenshots/`. Perubahan tersebut **belum seluruhnya tercatat dalam commit**.

Catatan ini dibuat sebagai ringkasan pekerjaan; bukan daftar lengkap setiap perubahan baris kode.
