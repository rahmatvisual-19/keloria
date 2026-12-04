# Master Execution Planning — Kelo-ERP (UMKM Keloria)

Dokumen ini memetakan **kondisi aktual aplikasi saat ini** serta **rencana kerja detail per modul** untuk membawa seluruh sistem Kelo-ERP dari kondisi *hibrida (backend live + UI mock)* menjadi **terintegrasi penuh (Database Supabase ↔ REST API `/api/v1/**` ↔ UI Next.js)** tanpa tabrakan antar-modul.

Seluruh acuan diselaraskan dengan [PRD.md](./PRD.md), [ERD.md](./ERD.md), [USER_MANUAL.md](./USER_MANUAL.md), [UAT_SCENARIOS.md](./UAT_SCENARIOS.md), dan [DEPLOY_FREE_TIER.md](./DEPLOY_FREE_TIER.md).

---

## Bagian 1 — Kondisi & Situasi Aplikasi Saat Ini

### 1.1 Komponen yang Sudah Siap & Terverifikasi
1. **Database Supabase PostgreSQL (`prisma/schema.prisma`):**
   - **22 tabel** sudah ter-migrate ke Supabase (`roles`, `modules`, `role_permissions`, `users`, `session_logs`, `payrolls`, `customers`, `products`, `orders`, `order_items`, `order_status_logs`, `materials`, `product_bom`, `suppliers`, `purchase_orders`, `purchase_order_items`, `invoices`, `invoice_payments`, `expenses`, `document_sequences`, `attendances`, `attendance_settings`).
   - Seed awal (`prisma/seed.ts`) sudah mengisi `4` role, `4` modul, `16` `role_permissions`, `4` akun (`owner`, `manager`, `pegawai`, `pkl`), dan `16` produk Keloria (`stock_online = 0`).
2. **Supabase Storage (`lib/storage.ts` & `lib/env.ts`):**
   - Sudah dikonfigurasi ke **private bucket `payment-proofs`** (`STORAGE_DRIVER="supabase"`) mendukung key format baru `sb_secret_...` maupun legacy `service_role` JWT, dan sudah lulus tes upload, baca, serta hapus.
3. **Backend REST API (`/api/v1/**`) & Service Layer (`modules/**`):**
   - Route handlers lengkap untuk Auth, Users, Roles, Sales, SCM, Finance, Reports, HR, dan Attendances.
   - Proteksi keamanan berlapis: `proxy.ts` (CORS + CSRF `Origin` + cek JWT) dan `lib/withAuth.ts` (validasi DB sesi aktif + status user + RBAC).
   - Generator dokumen server-side sudah tersedia (`lib/pdf/*` via PDFKit dan `lib/excel/*` via ExcelJS).
   - Kumpulan awal TanStack Query hooks sudah dibuat di `lib/api/hooks.ts` (query dasar + `useLoginMutation`, `useLogoutMutation`, `useCreateOrderMutation`, `useVerifyInvoiceMutation`).
4. **Frontend UI (`app/**/page.tsx`):**
   - Seluruh **10 halaman** (`/`, `/login`, `/absensi`, `/sales`, `/scm`, `/finance`, `/hr`, `/users`, `/panduan`, `/forbidden` + `not-found`) sudah selesai secara visual dan interaktif.
   - Halaman **`/absensi`** sudah menjadi modul pertama yang terhubung ke `/api/v1/attendances/**` via TanStack Query (dengan fallback `AppStoreProvider` bila belum ada cookie sesi).

### 1.2 Gap Kritis yang Masih Harus Diselesaikan
1. **Frontend Belum Terhubung ke Live API (7 dari 8 halaman operasional):**
   - `/login`, `/`, `/sales`, `/scm`, `/finance`, `/hr`, dan `/users` masih membaca dan menulis state *in-memory* di `components/providers/AppStoreProvider.tsx` (`lib/mock/data.ts`), sehingga data tidak tersimpan ke Supabase dan hilang saat refresh.
   - `AppLayout.tsx` masih membaca `currentUser` dari `AppStoreProvider` (`activeUserId = 1` default Owner) alih-alih sesi asli `/api/v1/auth/me`.
2. **Konflik Kebijakan RBAC & Kredensial (UI vs Backend vs Seed):**
   - **Laporan Bulanan Finance:** UI (`/finance`) mengizinkan `Owner` & `Manager/SDM`, sedangkan backend (`GET /api/v1/reports/financial`) mengunci **`Owner`-only**.
   - **Gaji Pokok & Payroll HR:** UI (`/hr`) mengizinkan `Owner` & `Manager/SDM`, sedangkan backend (`/api/v1/hr/payrolls` & `sanitizeEmployeeForRole`) mengunci **`Owner`-only**.
   - **Matriks Default RBAC:** `prisma/seed.ts` memberi `Anak PKL` `FINANCE.view = true` & `Manager/SDM` `HR.create = false`, sedangkan `lib/types/domain.ts` memberi `Anak PKL` `FINANCE.view = false` & `Manager/SDM` `HR.create = true`.
   - **Password Awal:** `prisma/seed.ts` memakai `owner123`, `manager123`, `pegawai123`, `magangpkl123`, sedangkan UI `/login` memakai contoh `Kelo#12345`.
3. **Kolom/Tabel yang Ada di UI namun Belum Ada di `prisma/schema.prisma`:**
   - Tabel **`user_permissions`** (override izin per individu di `/users` tab RBAC).
   - Tabel **`activity_logs`** (audit trail lintas modul di `/users` tab Log Aktivitas & Sesi).
   - Kolom **`users.start_date`** & **`users.end_date`** (ada di form & tabel `/hr`).
4. **Ketidaksinkronan Fitur Detail & Tooling:**
   - `app/absensi/page.tsx` modal manual saat `liveMode` masih mengambil daftar pegawai dari `AppStoreProvider` mock, dan kartu ringkasan belum menampilkan metrik `Alpa` maupun kartu ringkasan tim.
   - Tombol PDF Invoice, PDF PO, PDF/Excel Laporan Keuangan, Edit/Hapus Biaya, Nonaktifkan Pelanggan, serta Download Bukti Bayar di UI belum disambungkan ke endpoint API-nya.
   - `npm run test` (`vitest run`) saat ini gagal start karena paket `vite` belum terpasang di `node_modules`.
   - `API.md` di root belum mencantumkan endpoint `/api/v1/attendances/**` dan `POST /api/v1/hr/employees`.

---

## Bagian 2 — Aturan Eksekusi & Pembagian Wilayah Kerja (Anti-Tabrakan)

Agar pengerjaan tiap modul berjalan rapi, deterministik, dan **tidak pernah menimbulkan konflik file atau bentrok aturan bisnis**, terapkan 5 aturan berikut:

### Aturan 1 — Kunci Fondasi & Skema DB di Fase 0 (Single Schema Lock)
- **Seluruh perubahan `prisma/schema.prisma`, `prisma/seed.ts`, dan `lib/types/domain.ts` wajib selesai dan di-push ke Supabase pada Fase 0** sebelum modul UI mana pun dikerjakan.
- Selama Fase 1–3, **dilarang mengubah skema Prisma atau struktur enum/DTO bersama** tanpa persetujuan lintas modul.

### Aturan 2 — Urutan Wajib Berdasarkan Ketergantungan (Dependency Graph)
```mermaid
flowchart TD
    F0["Fase 0: Keputusan RBAC, Schema Prisma Lock, Seed Sync, & Vite Test Setup"]
    M1["Fase 1 — Modul 01: Auth, Users, RBAC & AppLayout Session"]
    M3["Fase 2A — Modul 03: Sales & Marketing"]
    M4["Fase 2B — Modul 04: SCM"]
    M5["Fase 2C — Modul 05: Finance & Reports"]
    M6["Fase 2D — Modul 06: HR & Payroll"]
    M7["Fase 2E — Modul 07: Absensi Polish"]
    M2["Fase 3 — Modul 02: Dasbor Utama (/) & Panduan"]
    F4["Fase 4: UAT-01..14, Security Audit, & Production Cleanup"]

    F0 --> M1
    M1 --> M3
    M1 --> M6
    M1 --> M7
    M3 --> M4
    M4 --> M5
    M3 --> M2
    M4 --> M2
    M5 --> M2
    M6 --> M2
    M7 --> M2
    M2 --> F4
```

- **Kenapa Modul 01 wajib paling awal?** Karena seluruh halaman terproteksi membaca sesi pengguna aktif (`SessionUser` & `permissions`) dari `/api/v1/auth/me` lewat cookie `kelo_session`.
- **Kenapa Modul 03 → 04 → 05 berurutan (atau terikat kontrak ketat)?** Karena siklus transaksi inti saling menyambung: `Sales (Order B2B)` menerbitkan `Invoice DP`, `Finance` memverifikasi DP hingga status menjadi `DP_Lunas`, `SCM` memproses produksi hingga `Siap_Kirim` (menerbitkan `Invoice Pelunasan`) dan menerima PO Supplier (mencatat `Expense`), lalu `Finance` melunasi agar `SCM` bisa masuk ke `Dikirim`.
- **Kenapa Modul 06 (HR) & Modul 07 (Absensi) aman dikerjakan paralel setelah Fase 1?** Karena keduanya hanya bergantung pada tabel `users` & auth session, tidak menyentuh order/PO/invoice.
- **Kenapa Modul 02 (Dasbor Utama `/`) dikerjakan di Fase 3?** Karena Dasbor mengagregasi data real dari Sales, SCM, Finance, HR, dan Absensi.

### Aturan 3 — Batas Kepemilikan File per Modul (File Ownership Matrix)
Setiap modul hanya boleh memodifikasi file dalam wilayah kepemilikannya:

| Modul | Wilayah File Eksklusif (Boleh Diubah) | File Terlarang Diubah Tanpa Koordinasi |
|---|---|---|
| **Fase 0 (Fondasi)** | `prisma/schema.prisma`, `prisma/seed.ts`, `lib/types/domain.ts`, `lib/rbac.ts`, `package.json` (`vite`), `API.md` | Halaman UI fitur (`app/(sales\|scm\|finance\|hr)/*`) |
| **Modul 01 (Auth/Users)** | `modules/auth/**`, `modules/users/**`, `app/api/v1/auth/**`, `app/api/v1/users/**`, `app/api/v1/roles/**`, `app/login/**`, `app/users/**`, `app/forbidden/**`, `components/layouts/AppLayout.tsx`, `components/providers/AuthProvider*` | `modules/{sales,scm,finance,hr,attendance}/**` |
| **Modul 03 (Sales)** | `modules/sales/**`, `app/api/v1/sales/**`, `app/sales/**` | `modules/{scm,finance}/**`, `app/{scm,finance}/**` |
| **Modul 04 (SCM)** | `modules/scm/**`, `app/api/v1/scm/**`, `app/scm/**`, `lib/pdf/purchase-order.ts` | `modules/{sales,finance}/**`, `app/{sales,finance}/**` |
| **Modul 05 (Finance)** | `modules/finance/**`, `modules/reports/**`, `app/api/v1/finance/**`, `app/api/v1/reports/**`, `app/finance/**`, `lib/storage.ts`, `lib/pdf/invoice.ts`, `lib/pdf/financial-report.ts`, `lib/excel/**` | `modules/{sales,scm}/**`, `app/{sales,scm}/**` |
| **Modul 06 (HR)** | `modules/hr/**`, `app/api/v1/hr/**`, `app/hr/**`, `components/ui/EmployeeFormModal.tsx` | `modules/finance/**`, `app/absensi/**` |
| **Modul 07 (Absensi)** | `modules/attendance/**`, `app/api/v1/attendances/**`, `app/absensi/**` | `modules/hr/**`, `app/hr/**` |
| **Modul 02 (Dasbor & Panduan)** | `app/page.tsx`, `app/panduan/page.tsx`, `app/api/v1/dashboard/**` (bila dibuat) | File transaksi modul lain |

### Aturan 4 — Pemisahan Hooks API per Modul (Anti Konflik `lib/api/hooks.ts`)
- Saat ini semua query berada di 1 file `lib/api/hooks.ts`. Jika dikerjakan banyak modul, **pecah `lib/api/` menjadi file per modul** di Fase 0/1:
  - `lib/api/auth.ts`, `lib/api/users.ts`, `lib/api/sales.ts`, `lib/api/scm.ts`, `lib/api/finance.ts`, `lib/api/hr.ts`, `lib/api/attendance.ts`, `lib/api/dashboard.ts`
  - Lalu re-export semuanya dari `lib/api/hooks.ts` agar import lama tidak rusak!
- Dengan cara ini, developer/agent modul Sales hanya mengedit `lib/api/sales.ts`, developer Finance hanya mengedit `lib/api/finance.ts`, dan nol konflik merge.

### Aturan 5 — Transisi Aman dari `AppStoreProvider` (Mock) ke Live API
- Jangan langsung menghapus `AppStoreProvider` di hari pertama karena halaman lain yang belum dimigrasikan akan error compile.
- Migrasikan **per halaman**: begitu 1 halaman selesai dihubungkan ke `lib/api/*` (TanStack Query), hilangkan ketergantungannya pada `useAppStore()`.
- Setelah **semua 8 halaman operasional** selesai dimigrasikan di Fase 3, baru pensiunkan `AppStoreProvider` dan `lib/mock/data.ts` di Fase 4.

---

## Bagian 3 — Breakdown Detail Tahapan Pengerjaan per Modul

---

### FASE 0 — Fondasi, Keputusan Kebijakan, & Schema Lock *(Wajib Selesai Pertama)*

**Tujuan:** Menghilangkan seluruh kontradiksi aturan antara DB, Backend, Seed, dan UI sebelum migrasi frontend dimulai.

1. **Keputusan Bisnis Bersama Owner (3 Poin Konflik RBAC):**
   - Putuskan akses **Laporan Bulanan Finance** (`GET /api/v1/reports/financial` & `/finance` tab Report): apakah **Owner-only** (sesuai UAT-07/09 & backend) atau **Owner + Manager/SDM** (sesuai UI saat ini).
   - Putuskan akses **Gaji Pokok (`base_salary`) & Payroll HR**: apakah **Owner-only** (sesuai UAT-09 & backend) atau boleh dibuka sebagian untuk `Manager/SDM`.
   - Putuskan izin default **`Anak PKL` pada `FINANCE.view`** (`false` seperti UI atau `true` view-only seperti seed) dan **`Manager/SDM` pada `HR.create`** (`true` delegasi terbatas seperti backend/UI atau `false` seperti seed).
2. **Pembaruan Skema Prisma (`prisma/schema.prisma`) — Lock Sekali:**
   - Tambahkan model **`UserPermission`** (`user_permissions`: `user_id`, `module_id`, `can_view`, `can_create`, `can_edit`, `can_delete`, `@@unique([user_id, module_id])`) agar tab override izin di `/users` persisten ke DB.
   - Tambahkan model **`ActivityLog`** (`activity_logs`: `log_id`, `user_id?`, `actor_name`, `actor_role`, `module_code`, `action`, `entity_ref`, `description`, `created_at`) agar tab Log Aktivitas di `/users` persisten ke DB.
   - Tambahkan kolom opsional `start_date DateTime? @db.Date` dan `end_date DateTime? @db.Date` pada model **`User`** (dipakai `/hr` dan `EmployeeFormModal.tsx`).
   - *(Opsional sesuai kebutuhan kelak)*: evaluasi apakah perlu `stock_movements` untuk riwayat persiapan stok di `/scm`.
   - Jalankan `npx prisma db push` dan `npm run db:generate` ke Supabase.
3. **Sinkronisasi Master Data & Kontrak Bersama:**
   - Samakan `prisma/seed.ts` dengan `lib/types/domain.ts` (`ROLE_PERMISSION_DEFAULTS`) sesuai keputusan poin 1.
   - Buat helper utilitas `lib/activity-log.ts` (insert ke `activity_logs` aman dalam transaksi maupun async fire-and-forget) agar modul lain tinggal memanggil 1 fungsi tanpa menyentuh tabel secara mentah.
   - Pecah `lib/api/hooks.ts` menjadi per-modul (`lib/api/{auth,users,sales,scm,finance,hr,attendance}.ts`) dan re-export via `lib/api/hooks.ts`.
4. **Perbaikan Tooling & Dokumentasi Root:**
   - Pasang `vite` (`npm install -D vite --legacy-peer-deps`) agar `npm run test` (`vitest run`) berjalan penuh.
   - Perbarui `API.md` agar mencakup 6 endpoint `/api/v1/attendances/**` dan `POST /api/v1/hr/employees`.

**Definition of Done Fase 0:** `npx prisma db push`, `npm run db:generate`, `npm run typecheck`, `npm run lint`, dan `npm run test` seluruhnya lolos hijau.

---

### FASE 1 — Modul 01: Autentikasi, Manajemen Pengguna & Hak Akses (`/login`, `/users`, `AppLayout`)

**Prasyarat:** Fase 0 selesai.  
**File Scope:** `modules/auth/**`, `modules/users/**`, `lib/rbac.ts`, `lib/withAuth.ts`, `app/api/v1/auth/**`, `app/api/v1/users/**`, `app/api/v1/roles/**`, `app/login/page.tsx`, `app/users/page.tsx`, `components/layouts/AppLayout.tsx`, `components/providers/*`.

**Tahapan Pengerjaan:**
1. **Backend RBAC Override & Audit Log:**
   - Perbarui `lib/rbac.ts` & `lib/withAuth.ts` untuk menggabungkan `role_permissions` + `user_permissions` (override per user, kecuali `Owner` tetap penuh).
   - Tambahkan endpoint `GET / PATCH / DELETE /api/v1/users/:id/permissions` (Owner-only) + invalidasi cache RBAC.
   - Tambahkan endpoint `GET /api/v1/users/logs` (atau `/api/v1/activity-logs` & `/api/v1/session-logs`, Owner-only) dengan paginasi & filter modul/aksi.
   - Pastikan `auth/login`, `auth/logout`, `users` CRUD & `reset-password` mencatat `activity_logs` dan mendukung `start_date`/`end_date`.
2. **Ganti Sesi Global di `AppLayout.tsx` & `AuthProvider`:**
   - Buat `AuthSessionProvider` (atau integrasikan di `AppProviders.tsx`) berbasis `useMeQuery()` (`/api/v1/auth/me`) sebagai sumber tunggal `currentUser`, `isOwner`, `isManagerOrOwner`, dan `can(module, action)`.
   - Jika `useMeQuery()` mengembalikan `401`, redirect ke `/login`.
   - Sembunyikan/batasi *Role Switcher* di `AppLayout.tsx` (hanya tampil bila `NEXT_PUBLIC_ENABLE_ROLE_PREVIEW=true` di dev, tidak muncul di produksi).
   - Sambungkan tombol **Keluar** di `AppLayout.tsx` ke `useLogoutMutation()` (`POST /api/v1/auth/logout`) → redirect `/login`.
3. **Migrasi Halaman `/login` (`app/login/page.tsx`):**
   - Hubungkan form login ke `useLoginMutation()` (`POST /api/v1/auth/login`).
   - Tampilkan pesan error real dari API (termasuk rate-limit `429` dan akun `Nonaktif`).
   - Sembunyikan atau sesuaikan tombol *Quick Login* dengan password seed (`owner123`, `manager123`, `pegawai123`, `magangpkl123`) hanya untuk mode dev.
4. **Migrasi Halaman `/users` (`app/users/page.tsx`):**
   - Tab **Manajemen Akun:** hubungkan ke `GET/POST/PATCH /api/v1/users` dan `POST /api/v1/users/:id/reset-password`.
   - Tab **Hak Akses:** hubungkan matriks `role_permissions` (`GET/PATCH /api/v1/roles/permissions`) dan override `user_permissions` (`GET/PATCH/DELETE /api/v1/users/:id/permissions`).
   - Tab **Log Aktivitas & Sesi:** hubungkan ke endpoint log aktivitas & sesi live dari DB.
5. **Verifikasi:** Uji `UAT-09` (4 role + nonaktif real-time 401) dan `UAT-10` (bcrypt + tanpa `password_hash`).

---

### FASE 2A — Modul 03: Sales & Marketing (`/sales`)

**Prasyarat:** Fase 1 selesai (butuh `SessionUser` & `SALES.*` guard aktif).  
**File Scope:** `modules/sales/**`, `app/api/v1/sales/**`, `lib/api/sales.ts`, `app/sales/page.tsx`.

**Tahapan Pengerjaan:**
1. **Lengkapi API & Hooks Sales (`lib/api/sales.ts`):**
   - Pastikan `modules/sales/service.ts` mencatat `activity_logs` saat buat order, batal order, tambah/edit/nonaktifkan produk & pelanggan.
   - Lengkapi hooks: `useOrdersQuery`, `useOrderDetailQuery`, `useCreateOrderMutation`, `useCancelOrderMutation`, `useProductsQuery`, `useCreateProductMutation`, `useUpdateProductMutation`, `useDeleteProductMutation`, `useCustomersQuery`, `useCreateCustomerMutation`, `useUpdateCustomerMutation`, `useDeleteCustomerMutation`, `useSalesDashboardQuery`.
2. **Migrasi Tab Pesanan (`orders`):**
   - Hubungkan tabel pesanan ke `useOrdersQuery` dengan filter **Kanal**, **Status**, **Rentang Tanggal (`date_from`, `date_to`)**, dan **Pencarian**.
   - Hubungkan **Modal Buat Pesanan Baru** ke `useCreateOrderMutation` (plus tambah pelanggan inline lewat `useCreateCustomerMutation`), tambahkan input opsional **Ongkos Kirim** untuk kanal `Online` (B2C).
   - Hubungkan **Modal Detail Pesanan** ke `GET /api/v1/sales/orders/:id` (menampilkan item, invoice terkait, PO terkait, timeline status).
   - Hubungkan **Modal Batalkan Pesanan** ke `POST /api/v1/sales/orders/:id/cancel` (mengembalikan `stock_online` B2C otomatis & invalidate cache `products` + `stockAlerts`).
3. **Migrasi Tab Produk & BOM (`products`):**
   - Hubungkan daftar ke `useProductsQuery` (beserta daftar `materials` dari `GET /api/v1/scm/materials` untuk editor BOM).
   - Hubungkan tambah, edit + sinkronisasi BOM, dan soft-delete (`is_active`) ke API `/api/v1/sales/products/**`.
4. **Migrasi Tab Pelanggan (`customers`):**
   - Hubungkan daftar, tambah, edit, dan tambahkan aksi **Nonaktifkan Pelanggan** (`DELETE /api/v1/sales/customers/:id` terkunci `SALES.delete`).
5. **Migrasi Tab Dasbor Penjualan (`dashboard`, Owner-only):**
   - Hubungkan ke `GET /api/v1/sales/dashboard?months=6` dan ganti angka statis `"17 PO / 133 Online"` & `"20,7%"` dengan perhitungan dinamis dari respons API.
6. **Verifikasi:** Uji `UAT-01`, `UAT-02`, `UAT-05`, `UAT-06`, dan `UAT-08`.

---

### FASE 2B — Modul 04: Supply Chain Management (`/scm`)

**Prasyarat:** Fase 2A selesai (kontrak order & stok B2C sudah live dari Sales).  
**File Scope:** `modules/scm/**`, `app/api/v1/scm/**`, `lib/api/scm.ts`, `app/scm/page.tsx`, `lib/pdf/purchase-order.ts`.

**Tahapan Pengerjaan:**
1. **Lengkapi Hooks SCM (`lib/api/scm.ts`):**
   - Hooks: `useScmOrdersQuery`, `useUpdateOrderStatusMutation`, `useOrderBomQuery`, `usePurchaseOrdersQuery`, `useCreatePurchaseOrderMutation`, `useUpdatePoStatusMutation`, `useStockAlertsQuery`, `useStockPreparationMutation`, `useMaterialsQuery`, `useCreateMaterialMutation`, `useUpdateMaterialMutation`, `useDeleteMaterialMutation`, `useSuppliersQuery`, `useCreateSupplierMutation`, `useUpdateSupplierMutation`, `useDeleteSupplierMutation`.
   - Tambahkan pencatatan `activity_logs` di `modules/scm/service.ts` saat transisi status order, buat/terima PO, persiapan stok.
   - Pastikan `AppLayout.tsx` membaca badge jumlah Alert Stock pada menu SCM dari `useStockAlertsQuery()` (bukan dari `AppStoreProvider`).
2. **Migrasi Tab Papan Produksi & Logistik (`kanban`):**
   - Ambil order dari `/api/v1/sales/orders` (atau query khusus SCM) dan sambungkan drag-and-drop serta tombol **Tahap Berikutnya** ke `PATCH /api/v1/scm/orders/:id/status`.
   - Pastikan modal input **Karantina** (`quarantine_doc_number`), **Siap Kirim** (`shipping_cost` wajib → memicu Invoice Pelunasan B2B & invalidate `invoices`), dan **Dikirim** (`tracking_number` wajib + guard lunas) menampilkan error server (`400`) dengan jelas.
3. **Migrasi Tab Kalkulator BOM & PO Supplier (`bom`):**
   - **Perbaikan Gap:** Saring dropdown Order B2B hanya untuk order berstatus **`DP_Lunas` ke atas** (kecualikan `Menunggu_Pembayaran` & `Dibatalkan`).
   - Ambil kalkulasi BOM dari `GET /api/v1/scm/orders/:id/bom`.
   - Sambungkan pembuatan PO ke `POST /api/v1/scm/purchase-orders`, ubah status PO ke `PATCH /api/v1/scm/purchase-orders/:id/status` (invalidate `expenses` saat `Diterima`), dan sambungkan tombol **Unduh PDF PO** ke `/api/v1/scm/purchase-orders/:id/pdf` (buka/unduh file PDF asli).
4. **Migrasi Tab Stok Online & Alert (`stock`):**
   - Hubungkan daftar produk & Alert Stock ke `GET /api/v1/sales/products` + `GET /api/v1/scm/stock-alerts`.
   - Hubungkan form **Persiapan Produk** ke `POST /api/v1/scm/stock-preparation` (invalidate `products` & `stockAlerts`).
5. **Migrasi Tab Bahan Baku & Supplier (`master`):**
   - Hubungkan tambah ke `POST /api/v1/scm/{materials,suppliers}` serta **tambahkan menu Edit & Nonaktifkan** (`PATCH`/`DELETE` sesuai `SCM.edit`/`SCM.delete`).
6. **Verifikasi:** Uji `UAT-03`, `UAT-04`, dan `UAT-11`.

---

### FASE 2C — Modul 05: Finance & Accounting (`/finance`)

**Prasyarat:** Fase 2B selesai (Invoice DP dari Sales + Invoice Pelunasan & auto-expense PO dari SCM sudah live).  
**File Scope:** `modules/finance/**`, `modules/reports/**`, `app/api/v1/finance/**`, `app/api/v1/reports/**`, `lib/api/finance.ts`, `app/finance/page.tsx`, `lib/storage.ts`.

**Tahapan Pengerjaan:**
1. **Lengkapi Hooks & Penyelarasan Guard (`lib/api/finance.ts`):**
   - Hooks: `useInvoicesQuery`, `useVerifyInvoiceMutation` (`FormData` multipart), `useExpensesQuery`, `useCreateExpenseMutation`, `useUpdateExpenseMutation`, `useDeleteExpenseMutation`, `useCashflowQuery`, `useMonthlyReportQuery`.
   - Selaraskan guard tab *Laporan Bulanan* antara UI `app/finance/page.tsx` dan `app/api/v1/reports/financial/route.ts` sesuai keputusan Fase 0.
   - Tambahkan pencatatan `activity_logs` pada verifikasi pembayaran dan mutasi biaya.
2. **Migrasi Tab Invoice & Verifikasi (`invoices`):**
   - Hubungkan ke `GET /api/v1/finance/invoices` beserta filter status (`Belum_Bayar`, `DP_Terbayar`, `Lunas`), jenis (`DP_50`, `PELUNASAN`, `FULL`), dan pencarian.
   - Pada **Modal Verifikasi Pembayaran**:
     - Tambahkan input **Nominal Dibayar (`amount_paid`)** (default terisi `remaining_amount` agar mendukung pembayaran parsial maupun penuh).
     - Kirim sebagai `FormData` (`amount_paid`, `payment_method`, `proof_note`, dan `proof_file`) ke `POST /api/v1/finance/invoices/:id/verify` agar file terunggah ke **Supabase Storage (`payment-proofs`)**.
     - Invalidate `invoices`, `orders`, `cashflow`, dan `financialReport` setelah sukses.
   - Sambungkan tombol **Unduh PDF Invoice** ke `/api/v1/finance/invoices/:id/pdf` dan tambahkan tombol **Lihat / Unduh Bukti Bayar** ke `/api/v1/finance/payments/:id/proof` bila `proof_file_path` ada.
3. **Migrasi Tab Biaya / Expenses (`expenses`):**
   - Hubungkan ke `GET/POST /api/v1/finance/expenses` dengan filter kategori & rentang tanggal.
   - **Perbaikan Gap:** Tambahkan menu aksi **Edit** (`PATCH /api/v1/finance/expenses/:id`) dan **Hapus** (`DELETE /api/v1/finance/expenses/:id` dengan `ConfirmDialog`) sesuai izin `FINANCE.edit` / `FINANCE.delete` (blokir hapus biaya otomatis dari PO bila diperlukan oleh aturan backend).
4. **Migrasi Tab Arus Kas & Piutang (`cashflow`):**
   - Hubungkan ke `GET /api/v1/finance/cashflow` dan tampilkan kolom/badge **Umur Piutang (hari)** pada daftar piutang belum lunas.
5. **Migrasi Tab Laporan Bulanan (`report`):**
   - Hubungkan ringkasan & rincian transaksi ke `GET /api/v1/reports/financial?month=YYYY-MM&format=json`.
   - Sambungkan tombol **Unduh PDF** (`?format=pdf`) dan **Unduh Excel (.xlsx)** (`?format=excel`) langsung ke endpoint download asli.
6. **Verifikasi:** Uji `UAT-03`, `UAT-04`, `UAT-07`, `UAT-10` (upload ke Supabase Storage + tolak `.exe` & > 2 MB), dan `UAT-11`.

---

### FASE 2D — Modul 06: Human Resources & Payroll (`/hr`)

**Prasyarat:** Fase 1 selesai (dapat dikerjakan paralel dengan Fase 2A/2B/2C).  
**File Scope:** `modules/hr/**`, `app/api/v1/hr/**`, `lib/api/hr.ts`, `app/hr/page.tsx`, `components/ui/EmployeeFormModal.tsx`.

**Tahapan Pengerjaan:**
1. **Sinkronisasi Backend & Guard HR:**
   - Pastikan `modules/hr/service.ts` mengembalikan & menyimpan `start_date` dan `end_date` (hasil penambahan skema di Fase 0) serta mencatat `activity_logs`.
   - Selaraskan guard akses `base_salary` & `payrolls` untuk `Manager/SDM` di `app/hr/page.tsx` dan `app/api/v1/hr/payrolls/route.ts` sesuai keputusan Fase 0.
   - Lengkapi hooks di `lib/api/hr.ts`: `useEmployeesQuery`, `useCreateEmployeeMutation`, `useUpdateEmployeeMutation`, `usePayrollsQuery`, `useCreatePayrollMutation`, `useDeletePayrollMutation`.
2. **Migrasi Tab Data Pegawai & PKL (`employees`):**
   - Hubungkan daftar ke `GET /api/v1/hr/employees` (pastikan tampilan menyesuaikan saat `base_salary` tidak dikirim backend bagi non-Owner).
   - Hubungkan `EmployeeFormModal.tsx` ke `POST /api/v1/hr/employees` (mode `create`, dengan pembatasan role untuk `Manager/SDM`) dan `PATCH /api/v1/hr/employees/:id` (mode `edit`).
3. **Migrasi Tab Penggajian & Kasbon (`payroll`):**
   - Hubungkan form input & filter ke `GET/POST /api/v1/hr/payrolls`.
   - **Perbaikan Gap:** Tambahkan input **Tanggal Pembayaran (`payment_date`)** di form payroll dan tombol **Hapus Catatan Payroll** (`DELETE /api/v1/hr/payrolls/:id` dengan `ConfirmDialog`) yang meng-invalidate `payrolls`, `cashflow`, dan `financialReport`.
4. **Verifikasi:** Uji `UAT-07` (dampak payroll ke laporan keuangan) dan `UAT-09` (isolasi `Pegawai`/`Anak PKL` 403 & masking `base_salary`).

---

### FASE 2E — Modul 07: Absensi Kehadiran (`/absensi`)

**Prasyarat:** Fase 1 selesai (dapat dikerjakan paralel dengan Fase 2A/2B/2C/2D).  
**File Scope:** `modules/attendance/**`, `app/api/v1/attendances/**`, `lib/api/attendance.ts`, `app/absensi/page.tsx`.

**Tahapan Pengerjaan:**
1. **Rapikan Hooks ke `lib/api/attendance.ts`:**
   - Pindahkan panggilan query/mutasi di `app/absensi/page.tsx` ke `lib/api/attendance.ts` (`useMyAttendanceQuery`, `useTeamAttendanceQuery`, `useClockInMutation`, `useClockOutMutation`, `useManualAttendanceMutation`, `useUpdateAttendanceSettingsMutation`).
   - Pastikan UI `/absensi` tidak lagi jatuh ke mode mock ketika aplikasi sudah mewajibkan sesi auth live.
2. **Perbaikan Gap UI `/absensi`:**
   - **Dropdown Modal Manual (`Catat Izin / Sakit`):** ganti sumber `users` dari `AppStoreProvider` menjadi `GET /api/v1/hr/employees` (yang memang boleh diakses `Owner` & `Manager/SDM`) agar `user_id` 100% sinkron dengan database Supabase.
   - **Kartu Ringkasan Pribadi:** tambahkan metrik **`Alpa`** pada kartu *Ringkasan Bulan* agar seluruh 5 nilai enum `AttendanceStatus` tampil lengkap.
   - **Kartu Ringkasan Tim & Aksi Lupa Pulang:** tampilkan 5 kartu ringkasan `summary` (`Hadir`, `Terlambat`, `Izin`, `Sakit`, `Alpa`) dari respons `GET /api/v1/attendances` di tab *Rekap Kehadiran Tim*. *(Opsional: tambahkan badge informatif `"Belum Absen Pulang"` untuk record hari sebelumnya yang `clock_out_at = null`.)*
3. **Verifikasi:** Uji `UAT-12` (toleransi ±30 menit WIB & anti-duplikasi), `UAT-13` (GPS non-blocking), dan `UAT-14` (isolasi `Anak PKL` & `Pegawai`).

---

### FASE 3 — Modul 02: Dasbor Utama (`/`) & Panduan (`/panduan`)

**Prasyarat:** Fase 2A, 2B, 2C, 2D, dan 2E selesai.  
**File Scope:** `app/page.tsx`, `app/panduan/page.tsx`, `lib/api/dashboard.ts` (dan opsional `app/api/v1/dashboard/route.ts`).

**Tahapan Pengerjaan:**
1. **Agregasi Data Live Dasbor (`app/page.tsx`):**
   - Hilangkan `useAppStore()` dan konstanta statis `MONTHLY_SALES_COMPARISON`.
   - Konsumsi data live menggunakan hooks yang tersedia (kondisional sesuai izin role agar tidak memicu `403`):
     - `SALES.view` → `useOrdersQuery` & `useProductsQuery`
     - `SCM.view` → `useStockAlertsQuery`
     - `FINANCE.view` → `useCashflowQuery`
     - `HR.view` → `useEmployeesQuery`
     - `isOwner` → `useSalesDashboardQuery(6)`
     - Semua role → `useMyAttendanceQuery` (untuk kartu/pintasan cepat *Absen Masuk / Pulang* langsung di Dasbor).
   - *(Opsional performa)*: jika terlalu banyak request paralel saat load `/`, buat 1 endpoint agregasi `GET /api/v1/dashboard/summary` yang menyaring field sesuai role di server.
2. **Penyelarasan Halaman Panduan (`app/panduan/page.tsx`):**
   - Perbarui narasi Langkah 5 (dan aturan guardrail) agar 100% selaras dengan kebijakan final izin `Anak PKL` pada modul Finance dari Fase 0.
3. **Verifikasi:** Uji tampilan `/` dan `/panduan` untuk ke-4 role (`Owner`, `Manager/SDM`, `Pegawai`, `Anak PKL`) termasuk masking nominal untuk `Anak PKL`.

---

### FASE 4 — Finalisasi, UAT End-to-End & Kesiapan Produksi

**Prasyarat:** Seluruh Modul 01–07 selesai.

1. **Pensiunkan State Mock Sementara:**
   - Pastikan tidak ada lagi halaman yang mengimpor `useAppStore()` atau `lib/mock/data.ts`.
   - Hapus `AppStoreProvider` dari `components/providers/AppProviders.tsx` (sisakan `QueryClientProvider`, `AuthSessionProvider`, `AuthRouterBridge`, dan `ToastProvider`).
   - Pastikan fitur dev preview (*Role Switcher* & *Quick Login*) nonaktif otomatis ketika `NODE_ENV === "production"`.
2. **Pengujian Menyeluruh:**
   - Jalankan `npm run typecheck`, `npm run lint`, `npm run test` (seluruh file `*.test.ts` termasuk `modules/e2e-flows.test.ts` dan `modules/attendance/attendance.test.ts`), dan `npm run build`.
   - Jalankan eksekusi manual seluruh skenario **[UAT-01 s.d. UAT-14](./UAT_SCENARIOS.md)** terhadap database Supabase + Supabase Storage `payment-proofs`.
3. **Checklist Keamanan Sebelum Go-Live:**
   - Ganti password ke-4 akun seed (`owner`, `manager`, `pegawai`, `pkl`) melalui UI `/users`.
   - Pastikan `JWT_SECRET` minimal 32 karakter acak dan `NODE_ENV="production"` di platform deploy.
   - Uji unggah & unduh bukti pembayaran PDF/JPG di Supabase Storage private bucket dan verifikasi file tidak bisa diakses tanpa cookie sesi valid.

