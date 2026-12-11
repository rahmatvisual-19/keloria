# Rencana Revisi Sistem & Fitur Unik WhatsApp Bisnis Keloria — Kelo-ERP

Dokumen ini merapikan seluruh catatan temuan terbaru dari proses review aplikasi, menetapkan aturan perubahan struktur database agar pengerjaan paralel antar-modul tidak saling bertabrakan, serta membagi eksekusi ke dalam fase yang terstruktur.

---

## BAGIAN 1 — Ringkasan & Detail Seluruh Catatan Temuan

### 1. Fitur Unik Utama: WhatsApp Bisnis Keloria (Notifikasi 1-Arah + SOP Pengiriman 14 Hari)
- **Kebutuhan Bisnis:**
  - Di setiap tahapan penting alur pembelian, sistem menyediakan pengiriman pesan WA otomatis/siap-kirim dari **WhatsApp Bisnis Keloria** ke nomor pelanggan menggunakan template terstruktur:
    1. Saat pesanan baru dibuat (ringkasan pesanan & tagihan).
    2. Saat pembayaran (DP / Pelunasan / Bayar Penuh) diverifikasi di Finance.
    3. Saat barang dikirim di SCM (**status `Dikirim`**): pesan WA berisi nomor resi (`tracking_number`) dan meminta konfirmasi pembeli bila barang sudah sampai.
- **Mekanisme & Biaya Pengiriman WA 1-Arah dari Web:**
  - **Mode Default Gratis (Rp 0 — *Click-to-Send WA Web/Business*):** Web menyusun teks template pesan lengkap dengan data order/resi/tagihan dan membuka tautan `https://wa.me/62.../?text=...` ke aplikasi **WhatsApp Bisnis** di perangkat admin (tinggal klik *Send*), sekaligus mencatat log ke database. **Tidak ada biaya gateway per pesan.**
  - **Mode Upgrade Opsional Otomatis Penuh (*WA Gateway API*):** Jika di masa depan ingin kirim otomatis di server tanpa membuka tab WA (misalnya via Fonnte/Wablas ±Rp20.000–Rp25.000/bulan atau Meta Cloud API per *utility message*), cukup isi kredensial gateway di `.env` tanpa perlu mengubah logika modul.
- **SOP Penyelesaian Order (`Dikirim → Selesai`):**
  - Balasan pembeli tetap dicek secara **manual** di WhatsApp Bisnis Keloria; jika pembeli sudah membalas bahwa barang diterima, staf SCM menekan tombol **Selesaikan Order** secara manual.
  - **Aturan Otomatis > 14 Hari:** Jika pesanan berada di status `Dikirim` **lebih dari 14 hari** tanpa kendala/konfirmasi, sistem otomatis memindahkan status pesanan ke **`Selesai`** dan mencatat keterangan otomatis di riwayat status order.

---

### 2. Temuan Modul Sales & Marketing (`/sales`)
1. **Modal Tambah / Edit Pelanggan ([CustomerFormModal.tsx](file:///c:/code/Keloria/app/sales/_components/CustomerFormModal.tsx)) & Form Pelanggan Inline ([CreateOrderModal.tsx](file:///c:/code/Keloria/app/sales/_components/CreateOrderModal.tsx)):**
   - Input nomor telepon saat ini bertipe `text` bebas huruf → harus dibatasi **hanya angka** (`0-9`).
   - Label **`Alamat Default`** terasa kaku → ubah menjadi **`Alamat`**.
2. **Modal Tambah / Edit Produk ([ProductFormModal.tsx](file:///c:/code/Keloria/app/sales/_components/ProductFormModal.tsx)):**
   - Urutan input saat ini: `Varian / Ukuran` → `Kategori` → `Satuan`.
   - Ubah urutannya menjadi: **`Kategori` → `Satuan` → `Varian / Ukuran`**.
3. **Copywriting Modal Konfirmasi "Nonaktifkan":**
   - Seluruh 5 modal nonaktifkan saat ini mengandung istilah teknis seperti `(soft-delete)` dan `endpoint aktif` (terkesan buatan AI):
     - Produk (`app/sales/page.tsx`): *"Produk akan disembunyikan dari pilihan pesanan baru (soft-delete), namun histori pesanan lama tetap aman."*
     - Pelanggan (`app/sales/page.tsx`): *"Pelanggan tidak akan muncul pada form pesanan baru (soft-delete), namun riwayat order tetap tersimpan."*
     - Bahan Baku (`app/scm/_components/MasterTab.tsx`): *"Bahan baku akan disembunyikan dari daftar aktif (soft-delete), namun riwayat BOM dan PO lama tetap aman."*
     - Supplier (`app/scm/_components/MasterTab.tsx`): *"Supplier akan disembunyikan dari pilihan PO baru (soft-delete), namun histori PO lama tetap tersimpan."*
     - Akun Pengguna (`app/users/page.tsx`): *"Akun ... akan langsung ditolak di seluruh endpoint aktif (soft-delete, bukan hapus permanen)."*
   - Semua label deskripsi di atas harus diubah ke bahasa Indonesia operasional yang natural.

---

### 3. Temuan Modul Supply Chain Management (`/scm`)
1. **Bahan Baku & Supplier Nonaktif Menghilang ([modules/scm/service.ts](file:///c:/code/Keloria/modules/scm/service.ts)):**
   - `listMaterialsService()` dan `listSuppliersService()` memfilter `where: { is_active: true }`, sehingga item yang dinonaktifkan langsung lenyap dari daftar Master SCM dan tidak bisa diaktifkan kembali.
   - Harus disamakan dengan Produk/Pelanggan di Sales: **tetap tampil di tab Bahan Baku & Supplier dengan badge `Nonaktif` dan tombol `Aktifkan Kembali`**, sedangkan dropdown BOM/PO hanya menampilkan yang `Aktif`.
2. **Dropdown Satuan pada Tambah/Edit Bahan Baku ([MasterTab.tsx](file:///c:/code/Keloria/app/scm/_components/MasterTab.tsx)):**
   - Field `Satuan` saat ini input teks bebas → ubah menjadi **dropdown** satuan standar (mis. `kg`, `gram`, `liter`, `ml`, `pcs`, `pack`, `sak`, `dus`).
3. **Input Qty Pembelian Bahan di Kalkulator BOM ([BomPoTab.tsx](file:///c:/code/Keloria/app/scm/_components/BomPoTab.tsx)):**
   - Input `<input type="number" step="0.01" />` membuat klik tombol panah turun/naik berubah ke desimal aneh (mis. `2 → 1.99` / `1.9999`).
   - Atur agar panah naik/turun berubah per **satuan bulat (`step="1"`, mis. `2 → 1`)**, sambil tetap mengizinkan ketik desimal manual bila dibutuhkan.
4. **Filter Dropdown Order pada Kalkulator BOM & PO Supplier ([BomPoTab.tsx](file:///c:/code/Keloria/app/scm/_components/BomPoTab.tsx) & [utils.tsx](file:///c:/code/Keloria/app/scm/_components/utils.tsx)):**
   - Saat ini `isEligibleBomOrder()` hanya mengecualikan `Menunggu_Pembayaran` dan `Dibatalkan`, sehingga pesanan yang sudah `Karantina`, `Siap_Kirim`, `Dikirim`, bahkan **`Selesai`** tetap muncul di dropdown BOM.
   - Batasi dropdown agar **hanya menampilkan order yang baru siap/sedang tahap pengadaan & produksi (`DP_Lunas` dan `Produksi`)**.

---

### 4. Temuan Modul Finance & Laporan Bulanan (`/finance`)
1. **Dropdown Metode Pembayaran ([VerifyPaymentModal.tsx](file:///c:/code/Keloria/app/finance/_components/VerifyPaymentModal.tsx) & [VerifyPoPaymentModal.tsx](file:///c:/code/Keloria/app/finance/_components/VerifyPoPaymentModal.tsx)):**
   - Sederhanakan opsi dropdown menjadi hanya: **`Transfer Bank`**, **`QRIS`**, **`Tunai`**.
2. **Pembatasan Tanggal Pembayaran Sebelum Hari Ini:**
   - Pada input **Tanggal Bayar** saat verifikasi pembayaran, pasang `min={getTodayWib()}` agar tanggal sebelum hari ini dinonaktifkan dan tidak bisa dipilih.
3. **Pagination pada Antrian Verifikasi PO Pembelian ke Supplier ([app/finance/page.tsx](file:///c:/code/Keloria/app/finance/page.tsx)):**
   - Daftar kartu *"PO Supplier Menunggu Verifikasi Pembayaran"* di tab Biaya saat ini tampil semua tanpa batas halaman → tambahkan **pagination** agar antrian tetap rapi jika jumlah PO banyak.
4. **Dropdown Kategori Catat Biaya Operasional ([ExpenseFormModal.tsx](file:///c:/code/Keloria/app/finance/_components/ExpenseFormModal.tsx)):**
   - Hapus opsi **`Ongkir`** dari dropdown kategori saat mencatat biaya operasional tambahan.
5. **Laporan Bulanan Owner/Manager ([MonthlyReportTab.tsx](file:///c:/code/Keloria/app/finance/_components/MonthlyReportTab.tsx) & [modules/finance/service.ts](file:///c:/code/Keloria/modules/finance/service.ts)):**
   - **Urutan Tanggal & Waktu Akurat:** Saat ini tanggal bayar/biaya sering mengirim jam `12:00:00` hardcoded dan payroll `00:00:00Z`, lalu diurutkan dengan string `localeCompare`. Perlu menyertakan `created_at` / timestamp aktual agar urutan dari terbaru/terlama presisi hingga jamnya.
   - **Search, Pagination & Filter Jenis:** Migrasikan tabel rincian transaksi bulanan ke `DataTable` dengan **Search**, **Pagination**, dan **Filter Jenis (`Semua`, `Kas Masuk`, `Biaya`, `Payroll`)**.

---

### 5. Temuan Modul HR (`/hr`)
1. **Histori Penggajian Tidak Boleh Dihapus ([app/hr/page.tsx](file:///c:/code/Keloria/app/hr/page.tsx)):**
   - Hapus kolom `Aksi` (`Hapus Catatan`) beserta `ConfirmDialog` hapus payroll pada tab **Penggajian & Kasbon** (dan nonaktifkan/batasi penghapusan data histori penggajian agar riwayat keuangan tetap utuh).
   - Kolom `Status` (`Aktif`/`Nonaktif`) di tab **Data Pegawai & PKL** tetap dibiarkan apa adanya sebagai informasi saja (pengelolaan aktif/nonaktif akun tetap di `/users`).

---

### 6. Temuan Modul RBAC (`/users`)
1. **Pilih User di Panel `user_permissions` Tanpa Dropdown ([app/users/page.tsx](file:///c:/code/Keloria/app/users/page.tsx)):**
   - Ganti `<select>` dropdown pemilihan user dengan **daftar / kartu pilih pengguna yang dapat dicari (*searchable user list*)** atau tombol *"Atur Izin"* langsung dari daftar pengguna agar lebih cepat dan jelas.
2. **Aturan Berjenjang `View` → `Create / Edit / Delete`:**
   - Baik di UI (`/users`) maupun di backend (`modules/users/service.ts`):
     - Jika izin **`View` dimatikan**, maka **`Create`, `Edit`, dan `Delete` otomatis ikut dimatikan**.
     - Selama `View` dalam kondisi nonaktif, checkbox `Create`, `Edit`, dan `Delete` dinonaktifkan (*disabled*) karena tidak masuk akal memberi hak ubah/hapus tanpa hak melihat modul.
3. **Loading State & Uji Menyeluruh RBAC:**
   - Pastikan feedback loading di matriks role & override user jelas saat checkbox diklik (indikator loading + lock sementara per baris/modul agar tidak race condition), serta lakukan pengujian menyeluruh untuk setiap role dan skenario override.

---

### 7. Temuan Komponen Global `DataTable` ([components/ui/DataTable.tsx](file:///c:/code/Keloria/components/ui/DataTable.tsx))
- **Input Lompat Halaman (*Go-To Page*):**
  - Tambahkan input angka nomor halaman pada area pagination di semua `DataTable` agar pengguna bisa langsung mengetik halaman tujuan (mis. langsung ke halaman `4` dari `12`) dan menekan `Enter` / tombol `Buka`, tidak harus mengklik panah satu per satu.

---

## BAGIAN 2 — Perubahan Struktur Database & Aturan Anti-Tabrakan

### 1. Perubahan Skema Prisma (`prisma/schema.prisma`)

Semua perubahan database **harus diselesaikan di Fase R0** oleh satu orang sebelum modul lain dikerjakan, agar tidak terjadi konflik migrasi/schema:

1. **Penambahan Kolom `shipped_at` pada Model `Order` (`orders`):**
   - `shipped_at DateTime?` (nullable)
   - Index tambahan: `@@index([order_status, shipped_at])`
   - **Tujuan:** Menyimpan timestamp pasti saat order pertama kali berpindah ke status `Dikirim` (diisi oleh `advanceOrderStatusService` di SCM) sebagai dasar pengecekan **auto-complete > 14 hari** secara cepat dan akurat tanpa membebani tabel log.
2. **Penambahan Tabel Baru `WhatsAppLog` (`whatsapp_logs`):**
   - `wa_log_id Int @id @default(autoincrement())`
   - `order_id Int?` (relasi opsional ke `Order`, `onDelete: Restrict`)
   - `invoice_id Int?` (relasi opsional ke `Invoice`, `onDelete: Restrict`)
   - `recipient_name String @db.VarChar(150)`
   - `recipient_phone String @db.VarChar(30)`
   - `event_type String @db.VarChar(50)` (`ORDER_CREATED`, `PAYMENT_VERIFIED`, `ORDER_SHIPPED`, `ORDER_COMPLETED_AUTO`, `MANUAL_FOLLOWUP`)
   - `message_text String @db.Text`
   - `send_mode String @db.VarChar(20)` (`MANUAL_LINK` | `GATEWAY_API`)
   - `delivery_status String @db.VarChar(20)` (`PENDING_CLICK` | `SENT` | `FAILED`)
   - `provider_response String? @db.VarChar(500)`
   - `triggered_by Int?` (relasi opsional ke `User`, `onDelete: Restrict`)
   - `created_at DateTime @default(now())`
   - Index: `@@index([order_id])`, `@@index([invoice_id])`, `@@index([event_type])`, `@@index([created_at])`
   - **Tujuan:** Menyimpan jejak pesan template WA Bisnis Keloria yang dibuat/dikirim beserta tautan cepat `wa.me` atau respons gateway API.

> **Catatan Kompatibilitas:** Perubahan di atas **bersifat aditif murni** (hanya menambah 1 kolom nullable dan 1 tabel baru) sehingga tidak merusak data transaksi yang sudah ada maupun kontrak API existing.

### 2. Matriks Pembagian File (Anti-Tabrakan Antar-Modul)

| Fase | Kepemilikan File Eksklusif | Boleh Paralel Dengan |
| :--- | :--- | :--- |
| **Fase R0** | `prisma/schema.prisma`, `components/ui/DataTable.tsx`, `components/ui/ConfirmDialog.tsx` | *Wajib selesai duluan (prasyarat semua fase)* |
| **Fase R1 (Sales & Copy)** | `app/sales/**`, `modules/sales/**`, `lib/api/sales.ts` | Fase R2, R3, R4 |
| **Fase R2 (SCM + Auto 14d)** | `app/scm/**`, `modules/scm/**`, `lib/api/scm.ts` | Fase R1, R3, R4 |
| **Fase R3 (Finance + HR)** | `app/finance/**`, `modules/finance/**`, `lib/api/finance.ts`, `app/hr/page.tsx`, `modules/hr/**` | Fase R1, R2, R4 |
| **Fase R4 (RBAC `/users`)** | `app/users/page.tsx`, `modules/users/**`, `lib/api/users.ts` | Fase R1, R2, R3 |
| **Fase R5 (WA Bisnis Keloria)** | `modules/whatsapp/**`, `app/api/v1/whatsapp/**`, `lib/api/whatsapp.ts`, `.env.example` + integrasi hook ke Sales/Finance/SCM | *Dikerjakan setelah R1–R3 selesai agar tidak konflik file UI Sales/Finance/SCM* |

---

## BAGIAN 3 — Tahapan Pengerjaan Per Fase / Per Modul

### FASE R0 — Skema Database & Komponen `DataTable` Go-To Page *(Prasyarat)*
1. **Update `prisma/schema.prisma`:**
   - Tambahkan `orders.shipped_at` beserta index dan model `WhatsAppLog` (`whatsapp_logs`).
   - Jalankan `npx prisma db push` ke Supabase dan `npx prisma generate`.
   - Backfill ringan (opsional untuk data lama yang sudah berstatus `Dikirim`): isi `shipped_at` dari log `order_status_logs` (`to_status = 'Dikirim'`).
2. **Upgrade `components/ui/DataTable.tsx`:**
   - Tambahkan kontrol input angka **"Ke hal"** (`<input type="number" min={1} max={totalPages} />`) + tombol `Go` / dukungan tekan `Enter` di sebelah pagination `< Hal X / Y >`.
   - Otomatis validasi rentang halaman (`1` s.d. `totalPages`) dan berlaku serentak untuk seluruh tabel di aplikasi.

---

### FASE R1 — Modul Sales & Penyempurnaan Copywriting Modal Nonaktifkan
1. **Validasi Telepon Angka-Only & Label Alamat:**
   - Di `CustomerFormModal.tsx` dan bagian tambah pelanggan inline di `CreateOrderModal.tsx`:
     - Filter input `onChange` agar hanya menerima karakter angka (`value.replace(/\D/g, "")`) + `inputMode="numeric"`.
     - Ubah label `"Alamat Default"` → **`Alamat`**.
   - Sinkronkan validasi angka di `modules/sales/schema.ts` bila nomor telepon diisi (`default_phone`).
2. **Urutan Input Form Produk (`ProductFormModal.tsx`):**
   - Susun ulang grid field menjadi: **`Kategori` → `Satuan` → `Varian / Ukuran`**.
3. **Bahasa Alami pada Modal Nonaktifkan (Anti-AI Copywriting):**
   - Rapikan seluruh pesan `ConfirmDialog` menjadi bahasa operasional yang natural (tanpa kata *soft-delete* maupun *endpoint*):
     - Produk: *"Produk ini tidak akan muncul di pilihan pesanan baru, tetapi riwayat pesanan sebelumnya tetap tersimpan."*
     - Pelanggan: *"Pelanggan ini tidak akan muncul di pilihan pesanan baru, tetapi riwayat pesanannya tetap tersimpan."*
     - *(Untuk modal nonaktifkan Bahan Baku & Supplier dikerjakan di R2, dan modal Akun Pengguna di R4.)*

---

### FASE R2 — Modul SCM & Auto-Selesai > 14 Hari
1. **Tampilkan Bahan Baku & Supplier Nonaktif + Fitur Aktifkan Kembali:**
   - `modules/scm/service.ts`: dukung parameter `includeInactive` (atau endpoint `GET /api/v1/scm/materials?include_inactive=true` & `suppliers?include_inactive=true`) untuk tab Master SCM.
   - `MasterTab.tsx`: tampilkan status badge (`Aktif` / `Nonaktif`) pada kartu bahan baku & supplier serta tambahkan aksi **`Aktifkan Kembali`** (via `PATCH`), sementara dropdown editor BOM dan pembuatan PO tetap hanya memakai data `Aktif`.
   - Rapikan deskripsi modal nonaktifkan Bahan Baku & Supplier ke bahasa natural.
2. **Dropdown Satuan Bahan Baku (`MasterTab.tsx`):**
   - Ganti input teks `Satuan` pada modal tambah/edit bahan baku menjadi `<select>` (`kg`, `gram`, `liter`, `ml`, `pcs`, `pack`, `sak`, `dus`) dengan fallback aman jika ada data lama di luar daftar.
3. **Input Qty Pembelian Bahan Per Satuan Bulat (`BomPoTab.tsx`):**
   - Ubah `step="0.01"` pada `<input type="number">` menjadi `step="1"` (atau tombol `-/+` khusus per 1 satuan) agar klik panah turun `2 → 1` (bukan `1.9999`), tetap menerima input angka desimal yang diketik manual bila ada kebutuhan gram/koma.
4. **Filter Dropdown Order Kalkulator BOM (`BomPoTab.tsx` & `app/scm/_components/utils.tsx`):**
   - Ubah `isEligibleBomOrder()` agar hanya mengizinkan status **`DP_Lunas`** dan **`Produksi`** (order yang sudah `Karantina`, `Siap_Kirim`, `Dikirim`, atau `Selesai` tidak lagi menumpuk di dropdown PO bahan baku).
5. **SOP Pengiriman & Auto-Complete > 14 Hari (`modules/scm/service.ts` & `KanbanTab.tsx`):**
   - Saat transisi status ke `Dikirim`, simpan `shipped_at: new Date()`.
   - Buat fungsi idempoten `autoCompleteOverdueShippedOrders()` di `modules/scm/service.ts` (mencari order `Dikirim` dengan `shipped_at <= now - 14 hari`, mengubah ke `Selesai`, dan menulis log di `order_status_logs`: *"Diselesaikan otomatis oleh sistem karena telah melewati 14 hari sejak pengiriman."*). Panggil fungsi ini secara aman saat `listScmOrdersService()` / `listOrdersService()` dijalankan.
   - Di kartu Kanban kolom `Dikirim` (`KanbanTab.tsx`), tampilkan informasi berapa hari pesanan sudah dikirim (mis. `Dikirim 3 hari lalu • Auto-selesai dlm 11 hari`) sebagai panduan tim SCM menunggu konfirmasi WA pembeli.

---

### FASE R3 — Modul Finance, Laporan Bulanan & HR
1. **Modal Verifikasi Pembayaran (`VerifyPaymentModal.tsx` & `VerifyPoPaymentModal.tsx`):**
   - Ubah dropdown **Metode Pembayaran** menjadi 3 opsi seragam: **`Transfer Bank`**, **`QRIS`**, **`Tunai`**.
   - Pasang atribut `min={getTodayWib()}` pada input **Tanggal Bayar** (memanfaatkan `useEffect` agar aman dari `cacheComponents`) supaya tanggal sebelum hari ini tidak dapat dipilih.
2. **Pagination Antrian Verifikasi PO Supplier (`app/finance/page.tsx`):**
   - Tambahkan state halaman & kontrol pagination (beserta input lompat halaman / `Previous–Next`) pada kotak **"PO Supplier Menunggu Verifikasi Pembayaran"** (mis. 4 atau 6 kartu per halaman).
3. **Hapus Opsi `Ongkir` pada Catat Biaya Tambahan (`ExpenseFormModal.tsx`):**
   - Hapus `<option value="Ongkir">Ongkir</option>` dari dropdown kategori modal tambah/edit biaya operasional.
4. **Upgrade Laporan Bulanan (`MonthlyReportTab.tsx` & `modules/finance/service.ts`):**
   - **Urutan Tanggal & Waktu Akurat:** Kembalikan `created_at` pada item `payments`, `expenses`, dan `payrolls` di `getMonthlyFinancialReportService()` (dan simpan timestamp nyata jika tanggal yang dipilih adalah hari ini, atau gunakan tie-breaker `created_at` saat sorting). Urutkan rincian transaksi berdasarkan `tanggal_transaksi DESC`, lalu `created_at DESC`, serta tampilkan tanggal & jam (`formatDateTime`).
   - **Migrasi Tabel ke `DataTable`:** Gunakan `DataTable` untuk daftar Rincian Transaksi sehingga otomatis mendapat **Search**, **Pagination (+ Go-To Page)**, serta tambahkan dropdown **Filter Jenis** (`Semua Jenis`, `Kas Masuk`, `Biaya`, `Payroll`).
5. **HR — Kunci Histori Penggajian (`app/hr/page.tsx`):**
   - Hapus kolom **`Aksi`** (`Hapus Catatan`) dari `payrollColumns` serta hapus `ConfirmDialog` hapus payroll agar data penggajian yang tercatat tidak dapat dihapus.
   - Pertahankan kolom `Status` di tab Data Pegawai & PKL apa adanya sebagai info.

---

### FASE R4 — Modul RBAC (`/users`) & Pengujian Menyeluruh
1. **Ganti Dropdown User Permissions dengan List Interaktif (`app/users/page.tsx`):**
   - Ganti `<select>` user pada panel `Izin Khusus Per Individu` menjadi daftar user dengan kolom pencarian instan (atau klik tombol `"Atur Izin"` langsung dari baris tabel pengguna yang otomatis men-scroll/membuka panel izin user tersebut), menampilkan badge peran & tanda `[Override]`.
2. **Aturan Berjenjang `View` → `Create / Edit / Delete`:**
   - **Frontend (`app/users/page.tsx`):** Pada tabel Role Permissions maupun User Permissions, jika checkbox `View` dimatikan, langsung kirim payload mematikan `can_create`, `can_edit`, dan `can_delete` secara bersamaan; serta kunci (`disabled`) checkbox `Create`, `Edit`, `Delete` ketika `View` bernilai `false`.
   - **Backend (`modules/users/service.ts`):** Terapkan guard konsisten di `updateRolePermissionService()` dan `upsertUserPermissionService()` agar ketika `can_view === false`, `can_create`, `can_edit`, dan `can_delete` otomatis ikut dipaksa `false` (tidak pernah tersimpan kombinasi `view: false` tapi `edit: true`).
   - Rapikan deskripsi modal nonaktifkan akun di `/users` menjadi bahasa natural.
3. **Loading State & Uji Menyeluruh RBAC:**
   - Tambahkan state loading per baris/modul saat mutasi izin berjalan agar tidak ada klik ganda yang tumpang tindih.
   - Tambahkan / perluas unit test di `lib/rbac.test.ts` untuk aturan berjenjang `View` dan verifikasi manual per role (`Owner`, `Manager/SDM`, `Pegawai`, `Anak PKL` + skenario `user_permissions` override).

---

### FASE R5 — Implementasi Fitur Unik: WhatsApp Bisnis Keloria *(Setelah R1–R3 Selesai)*
1. **Layanan Template & Log WA (`modules/whatsapp/templates.ts` & `modules/whatsapp/service.ts`):**
   - Normalisasi nomor HP Indonesia ke format internasional `628xxx` (dari `08xxx` / `+628xxx`).
   - Susun template pesan 1-arah yang ramah & informatif:
     - **`ORDER_CREATED`:** Sapaan pelanggan, No. Order, daftar item, total tagihan, & info invoice DP/Full.
     - **`PAYMENT_VERIFIED`:** Konfirmasi pembayaran invoice diterima, nominal, & status order terbaru (`DP Lunas` / `Packing` / `Lunas Siap Kirim`).
     - **`ORDER_SHIPPED`:** Info barang pesanan sudah dikirim + **Nomor Resi**, serta ajakan ramah kepada pembeli untuk membalas chat WA ini jika paket sudah diterima dengan baik.
   - Buat API `POST /api/v1/whatsapp/prepare` & `GET /api/v1/whatsapp/logs?order_id=...` yang menyimpan catatan ke `whatsapp_logs` dan mengembalikan:
     - `wa_url` (`https://wa.me/628...?text=...`) untuk mode gratis 1-klik.
     - *(Jika `WA_GATEWAY_PROVIDER` & `WA_GATEWAY_TOKEN` diisi di `.env`)*: langsung memanggil API gateway (mis. Fonnte) dari backend dan menandai `delivery_status = "SENT"`.
2. **Integrasi ke Alur Sales, Finance & SCM:**
   - **Sales (`CreateOrderModal` / `OrderDetailModal`):** Setelah order dibuat (atau di modal detail order), tampilkan tombol **"Kirim Info Order via WA"** (plus badge riwayat kapan WA terakhir dibuat/dikirim).
   - **Finance (`VerifyPaymentModal`):** Setelah pembayaran berhasil diverifikasi, tawarkan/tampilkan toast + tombol langsung **"Kirim Konfirmasi Bayar via WA"** ke pembeli (atau otomatis tembak gateway bila aktif).
   - **SCM (`KanbanTab.tsx`):** Saat modal pindah ke status **`Dikirim`** berhasil disimpan dengan nomor resi:
     - Jika mode gratis: tampilkan banner/dialog cepat dengan pratinjau pesan WA resi + tombol **"Buka WhatsApp & Kirim Resi"** (plus tombol di kartu Kanban kolom `Dikirim` untuk kirim ulang WA resi).
     - Jika mode gateway aktif: backend otomatis mengirim WA resi saat transisi `Dikirim` selesai dan mencatat status terkirim di kartu order.
3. **Verifikasi Akhir Seluruh Sistem:**
   - Jalankan `npm run typecheck`, `npm run lint`, dan `npm run test` (termasuk unit test template WA, normalisasi nomor `628...`, aturan RBAC `View` cascade, dan auto-complete 14 hari).

