# Panduan Pengguna (User Manual) — Kelo-ERP UMKM Keloria

Panduan pengoperasian **Kelo-ERP** untuk seluruh tim UMKM Keloria (**Owner**, **Manager/SDM**, **Pegawai**, dan **Anak PKL**) mencakup seluruh modul aktif termasuk **Absensi Kehadiran**.

---

## 1. Masuk ke Sistem & Akun Awal

1. Buka aplikasi Kelo-ERP di peramban laptop/desktop atau ponsel (Chrome, Edge, atau Firefox terbaru).
2. Masukkan **Username** dan **Kata Sandi** pada halaman Login (`/login`).
3. Daftar akun awal hasil *seed* database (`prisma/seed.ts`):
   - `owner` — **Owner** (Ibu Syahrani Devi, password awal `owner123`): akses penuh semua modul, manajemen user, payroll, dasbor penjualan, laporan keuangan, dan rekap absensi tim.
   - `manager` — **Manager/SDM** (password awal `manager123`): akses operasional (Sales, SCM, Finance + Laporan Bulanan), kelola tambah/edit data pekerja non-sensitif di HR (tanpa melihat/mengisi gaji pokok & tanpa akses Payroll), serta rekap & pengaturan absensi tim.
   - `pegawai` — **Pegawai** (password awal `pegawai123`): akses operasional (Sales, SCM, Finance) dan absensi pribadi (`/absensi`); tanpa akses menu HR.
   - `pkl` — **Anak PKL** (password awal `magangpkl123`): input Sales & SCM, **lihat saja** pada Finance (dapat melihat invoice & biaya, tidak bisa verifikasi pembayaran atau catat biaya), dan absensi pribadi (`/absensi`); tanpa akses HR.
   *(Catatan: Pada mode pratinjau UI / mock store, kata sandi contoh di form login adalah `Kelo#12345` atau gunakan tombol quick login. **Wajib segera ganti password akun seed** sebelum pemakaian produksi.)*

---

## 2. Absensi Kehadiran Harian (`/absensi`)

Menu **Absensi** tersedia untuk seluruh pengguna aktif (**Owner**, **Manager/SDM**, **Pegawai**, dan **Anak PKL**) termasuk role yang tidak memiliki menu `/hr`.

1. **Absen Masuk & Absen Pulang (`Tab Absensi Saya`):**
   - Buka menu **Absensi** di sidebar kiri.
   - Isi **Catatan Singkat** jika diperlukan (misal: *"Kirim pesanan B2B ke Bekasi"*).
   - Klik **Absen Masuk Sekarang** saat tiba. Jam dicatat langsung menggunakan **waktu server WIB (`Asia/Jakarta`)**:
     - Masuk sebelum atau dalam batas **+30 menit** dari jam masuk (default `08:00` → hingga `08:30:59`) tercatat **Hadir**.
     - Masuk setelah batas toleransi tercatat **Terlambat**.
   - Klik **Absen Pulang Sekarang** saat selesai bekerja:
     - Pulang sebelum batas **-30 menit** dari jam pulang (default `17:00` → sebelum `16:30`) otomatis diberi penanda **Pulang Cepat**.
   - **GPS Non-Blocking:** Browser akan mencoba membaca lokasi GPS secara otomatis sebagai informasi (`Di Area Kerja` / `Luar Area`). Jika izin lokasi ditolak atau sinyal lemah, absen tetap berhasil disimpan dengan status `GPS Tidak Aktif`.
   - **Ganti Hari:** Tombol otomatis kembali ke **Absen Masuk Sekarang** setiap pergantian tanggal WIB (`00:00 WIB`), meskipun hari sebelumnya lupa menekan absen pulang.

2. **Rekap Tim & Pengaturan (Khusus `Owner` & `Manager/SDM`):**
   - **Tab Rekap Kehadiran Tim:** Lihat kehadiran seluruh pegawai & PKL, cari nama, atau filter per bulan (`YYYY-MM`) dan status (`Hadir`, `Terlambat`, `Izin`, `Sakit`, `Alpa`).
   - **Tombol `+ Catat Izin / Sakit`:** Tandai pegawai yang berhalangan (`Izin`, `Sakit`, atau `Alpa`) beserta keterangannya.
   - **Tombol `Jam Kerja & Lokasi`:** Ubah jam masuk, jam pulang, durasi toleransi (menit), koordinat titik lokasi workshop (tersedia tombol *Ambil Koordinat Saat Ini*), dan radius area kerja.

---

## 3. Cara Input PO B2B Pertama Anda (5 Langkah)

1. Buka menu **Sales & Marketing → Pesanan & Pelacakan** (`/sales`), klik **+ Buat Pesanan Baru**.
2. Pilih kanal **PO Besar (B2B — DP 50%)** lalu pilih pelanggan mitra (alamat & telepon otomatis terisi).
3. Tambahkan item produk dan jumlahnya. Periksa **Pratinjau Tagihan Invoice DP 50%** yang otomatis dihitung sistem.
4. Klik **Simpan Pesanan**. Sistem otomatis menerbitkan nomor order (`ORD-YYYYMM-XXXX`) dan **Invoice DP 50%** (`INV-YYYYMM-XXXX`) di modul Finance.
5. Setelah mitra mentransfer DP, staf berwenang (`Owner`/`Manager`/`Pegawai`) membuka **Finance & Accounting → Invoice & Verifikasi** (`/finance`), klik **Verifikasi**, unggah bukti transfer (`.jpg/.jpeg/.png/.pdf`, maks 2 MB), lalu simpan. Status order otomatis berubah ke **DP Lunas**.

*(Panduan ringkas 5 langkah ini juga selalu tersedia di dalam aplikasi pada menu **Panduan Input PO** `/panduan`.)*

---

## 4. Alur Produksi, BOM & Pengiriman (B2B)

1. **Kalkulator BOM & PO Supplier (`/scm` → Kalkulator BOM & PO Supplier):**
   - Pilih order berstatus **DP Lunas**. Sistem otomatis menghitung total kebutuhan bahan baku (`Σ qty × qty_per_unit`).
   - Pilih supplier dan klik **Buat PO ke Supplier** (`PO-YYYYMM-XXXX`). Anda dapat mencetak/mengunduh PDF PO supplier.
   - Saat bahan datang, ubah status PO menjadi **Diterima** — biaya *Pembelian Supplier* otomatis tercatat di Finance tanpa input ulang.
2. **Papan Produksi & Logistik (`/scm` → Papan Produksi & Logistik):**
   - Klik **Tahap Berikutnya** secara berurutan: `DP Lunas → Produksi → Packing → Karantina → Siap Kirim → Dikirim → Selesai`.
   - Di tahap **Karantina**, masukkan nomor dokumen karantina bila ada.
   - Di tahap **Siap Kirim**, masukkan **ongkos kirim** — sistem otomatis menerbitkan **Invoice Pelunasan** (`(total - DP) + ongkir`).
   - Sistem **memblokir** status `Dikirim` apabila Invoice Pelunasan belum berstatus **Lunas**. Setelah pelunasan diverifikasi di Finance, masukkan nomor resi dan lanjutkan ke **Dikirim** lalu **Selesai**.

---

## 5. Alur Pesanan Ritel Online (B2C)

1. Di **Sales & Marketing** (`/sales`), klik **+ Buat Pesanan Baru** dan pilih kanal **Online (B2C — Bayar Penuh)**.
2. Sistem mengecek ketersediaan `stock_online` secara atomik. Jika stok cukup, stok langsung berkurang otomatis dan terbit 1 **Invoice FULL**.
3. Jika pesanan B2C dibatalkan sebelum dikirim, stok online otomatis dikembalikan.
4. Apabila stok produk ≤ batas minimum, **Alert Stock** otomatis muncul di badge sidebar SCM, banner Dasbor Utama, dan daftar stok SCM. Gunakan form **Persiapan Produk** di `/scm` untuk menambah stok online.

---

## 6. Fitur Khusus Manajerial & Owner

- **Dasbor Penjualan (`/sales` → Dasbor Penjualan, Owner):** perbandingan omzet dan jumlah transaksi B2B vs B2C per bulan.
- **Laporan Keuangan Bulanan (`/finance` → Laporan Bulanan):** rekap kas masuk, kas keluar (biaya + payroll), piutang, laba/rugi bersih, serta tombol **Unduh PDF** dan **Unduh Excel (.xlsx)**.
- **Data Pekerja & Payroll (`/hr`):** kelola data Pegawai/PKL serta catat Gaji Bulanan, Upah Mingguan, atau Kasbon dengan kalkulasi `net_amount = bruto - potongan kasbon` otomatis.
- **Pengguna & Hak Akses (`/users`, Owner):** tambah/nonaktifkan akun (soft-delete), reset password, pantau log sesi & aktivitas, dan atur matriks izin `role_permissions` tanpa mengubah kode.
