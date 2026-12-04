# Product Requirements Document (PRD) — Kelo-ERP (UMKM Keloria)

Dokumen ini merupakan **PRD terpadu seluruh modul** untuk sistem **Kelo-ERP** milik **UMKM Keloria (PT Keloria Moringa Jaya)** yang disusun berdasarkan observasi langsung terhadap:

1. **Skema Basis Data Aktif:** `prisma/schema.prisma` (22 tabel PostgreSQL) dan `prisma/seed.ts` (serta catatan perbandingan dengan skema awal `kelo_erp_schema.sql`).
2. **Tampilan Antarmuka Saat Ini:** Halaman App Router di `app/**/page.tsx`, tata letak `components/layouts/AppLayout.tsx`, komponen form bersama (`components/ui/EmployeeFormModal.tsx`), dan state `components/providers/AppStoreProvider.tsx`.
3. **Aturan Bisnis & API Backend:** Route Handlers `app/api/v1/**/route.ts`, service & rules di `modules/**`, guard `lib/withAuth.ts`, `lib/rbac.ts`, dan `proxy.ts`.

---

## Daftar Isi

- [1. Ringkasan Sistem & Daftar Modul](#1-ringkasan-sistem--daftar-modul)
- [2. Arsitektur & Konvensi Sistem](#2-arsitektur--konvensi-sistem)
- [3. Pemetaan 22 Tabel Database ke Modul](#3-pemetaan-22-tabel-database-ke-modul)
- [4. Alur Bisnis Inti Lintas Modul](#4-alur-bisnis-inti-lintas-modul)
- [Modul 01 — Autentikasi, Manajemen Pengguna & Hak Akses (Auth, Users & RBAC)](#modul-01--autentikasi-manajemen-pengguna--hak-akses-auth-users--rbac)
- [Modul 02 — Dasbor Utama & Panduan Operasional (Dashboard & Onboarding)](#modul-02--dasbor-utama--panduan-operasional-dashboard--onboarding)
- [Modul 03 — Sales & Marketing (Penjualan, Produk & Pelanggan)](#modul-03--sales--marketing-penjualan-produk--pelanggan)
- [Modul 04 — Supply Chain Management (SCM)](#modul-04--supply-chain-management-scm)
- [Modul 05 — Finance & Accounting + Laporan Keuangan](#modul-05--finance--accounting--laporan-keuangan)
- [Modul 06 — Human Resources (HR & Penggajian)](#modul-06--human-resources-hr--penggajian)
- [Modul 07 — Absensi Kehadiran (Attendance)](#modul-07--absensi-kehadiran-attendance)
- [Ringkasan Temuan Gap Kritis Lintas Modul (Database ↔ API ↔ UI)](#ringkasan-temuan-gap-kritis-lintas-modul-database--api--ui)

---

## 1. Ringkasan Sistem & Daftar Modul

| No | Kode | Modul | Rute UI Utama |
|---|---|---|---|
| 01 | `AUTH` / `USERS` | Autentikasi, Manajemen Pengguna & Hak Akses (RBAC) | `/login`, `/users`, `/forbidden` |
| 02 | `DASHBOARD` | Dasbor Utama & Panduan Operasional | `/`, `/panduan` |
| 03 | `SALES` | Sales & Marketing (Penjualan, Produk & Pelanggan) | `/sales` |
| 04 | `SCM` | Supply Chain Management (Produksi, BOM, PO & Stok) | `/scm` |
| 05 | `FINANCE` | Finance & Accounting + Laporan Keuangan | `/finance` |
| 06 | `HR` | Human Resources (Pegawai, PKL & Penggajian) | `/hr` |
| 07 | `ATTENDANCE` | Absensi Kehadiran Pegawai & PKL | `/absensi` |

---

## 2. Arsitektur & Konvensi Sistem

- **Stack Utama:** Next.js 16.4.6 (App Router), React 19.3.0, TypeScript 5, Tailwind CSS 4.3.3, Prisma 6.19.3 (PostgreSQL), TanStack Query v5, Zod v4, Recharts, PDFKit, ExcelJS.
- **Konvensi Finansial:** Seluruh kolom uang memakai `Decimal(12, 2)` pada basis data (tidak menggunakan `Float`) dan dipertukarkan via API sebagai string desimal 2 digit (`"1250000.00"`).
- **Integritas Histori:** Seluruh relasi transaksi memakai `onDelete: Restrict`. Data master (`users`, `products`, `customers`, `materials`, `suppliers`) memakai **soft-delete** (`status = Nonaktif` atau `is_active = false`).
- **Penomoran Dokumen Atomik:** Tabel `document_sequences` menghasilkan nomor `ORD-YYYYMM-XXXX`, `INV-YYYYMM-XXXX`, dan `PO-YYYYMM-XXXX` di dalam `prisma.$transaction` berbasis zona waktu `Asia/Jakarta` (WIB).
- **Keamanan API:** JWT HS256 dalam cookie `httpOnly` (`kelo_session`), verifikasi CSRF via header `Origin` di `proxy.ts`, rate-limit login (5 percobaan/menit/IP), serta validasi sesi & RBAC real-time di `lib/withAuth.ts`.

---

## 3. Pemetaan 22 Tabel Database ke Modul

| Kelompok | Tabel (`prisma/schema.prisma`) | Modul Pemilik | Keterangan Relasi Lintas Modul |
|---|---|---|---|
| **Akses & RBAC** | `roles`, `modules`, `role_permissions`, `users`, `session_logs` | Modul 01 | `users` direferensikan oleh seluruh modul sebagai aktor/pekerja |
| **Sales & Marketing** | `customers`, `products`, `orders`, `order_items`, `order_status_logs` | Modul 03 | Membuat `invoices` otomatis; status `orders` dilanjutkan oleh SCM & Finance |
| **Supply Chain (SCM)** | `materials`, `product_bom`, `suppliers`, `purchase_orders`, `purchase_order_items` | Modul 04 | `product_bom` terhubung ke `products`; `purchase_orders` memicu `expenses` otomatis saat `Diterima` |
| **Finance & Accounting** | `invoices`, `invoice_payments`, `expenses` | Modul 05 | `invoice_payments` memicu transisi `orders` (`DP_Lunas` / `Packing` / izin `Dikirim`); laporan membaca `payrolls` |
| **Human Resources** | `payrolls` (+ kolom SDM pada `users`) | Modul 06 | Total `net_amount` masuk komponen kas keluar di Laporan Keuangan Bulanan |
| **Absensi** | `attendances`, `attendance_settings` | Modul 07 | Berelasi ke `users` sebagai pegawai & pencatat manual |
| **Utilitas Sistem** | `document_sequences` | Lintas Modul | Dipakai Sales (`ORD`), Finance (`INV`), dan SCM (`PO`) |

---

## 4. Alur Bisnis Inti Lintas Modul

```mermaid
flowchart LR
    A["Sales: Input Order B2B (PO Besar)"] --> B["Finance: Invoice DP 50% Otomatis"]
    B --> C["Finance: Verifikasi DP 50%"]
    C --> D["Order -> DP_Lunas"]
    D --> E["SCM: Kalkulator BOM & PO Supplier"]
    E --> F["SCM: PO Diterima -> Expense Otomatis"]
    D --> G["SCM: Produksi -> Packing -> Karantina -> Siap Kirim (+Ongkir)"]
    G --> H["Finance: Invoice Pelunasan Otomatis"]
    H --> I["Finance: Verifikasi Pelunasan (Lunas)"]
    I --> J["SCM: Guard Terbuka -> Dikirim (+Resi) -> Selesai"]
```

Untuk kanal **B2C (Online)**:
`Input Order Online` → potong `stock_online` atomik + terbit `Invoice FULL` → Verifikasi bayar `Lunas` → otomatis pindah ke `Packing` → `Siap Kirim` → `Dikirim` → `Selesai`. Pembatalan sebelum `Dikirim` mengembalikan `stock_online`.

---

## Modul 01 — Autentikasi, Manajemen Pengguna & Hak Akses (Auth, Users & RBAC)

### 1. Ringkasan & Tujuan Modul

Modul ini menjadi fondasi keamanan dan tata kelola akses seluruh sistem **Kelo-ERP**. Tujuannya adalah memastikan setiap pengguna UMKM Keloria (**Owner**, **Manager/SDM**, **Pegawai**, dan **Anak PKL**) masuk melalui sesi terautentikasi yang aman, hak akses antar modul dapat dikonfigurasi secara dinamis tanpa mengubah kode, dan akun yang dinonaktifkan segera kehilangan akses secara real-time.

---

### 2. Pengguna Target & Hak Akses (RBAC)

| Role | Login / Logout / Profil Sendiri | Manajemen Akun (`/users`) | Matriks `role_permissions` | Override `user_permissions` (UI) | Log Aktivitas & Sesi |
|---|---|---|---|---|---|
| **Owner** | Penuh | Penuh (baris Owner terkunci) | Penuh (baris Owner terkunci) | Penuh (khusus non-Owner) | Penuh |
| **Manager/SDM** | Penuh | 403 Forbidden | 403 Forbidden | 403 Forbidden | 403 Forbidden |
| **Pegawai** | Penuh | 403 Forbidden | 403 Forbidden | 403 Forbidden | 403 Forbidden |
| **Anak PKL** | Penuh | 403 Forbidden | 403 Forbidden | 403 Forbidden | 403 Forbidden |

#### Matriks Izin Default (`role_permissions`)

| Role | SALES (V/C/E/D) | SCM (V/C/E/D) | FINANCE (V/C/E/D) | HR (V/C/E/D) |
|---|---|---|---|---|
| **Owner** *(Terkunci)* | V, C, E, D | V, C, E, D | V, C, E, D | V, C, E, D |
| **Manager/SDM** | V, C, E | V, C, E | V, C, E | V, E *(UI: V, C, E)* |
| **Pegawai** | V, C, E | V, C, E | V, C, E | — |
| **Anak PKL** | V, C, E | V, C, E | Seed: V / UI: — | — |

---

### 3. Model Data & Skema Database (`prisma/schema.prisma`)

#### 3.1 Tabel `roles`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `role_id` | `Int` | PK, auto-increment | ID role |
| `role_name` | `VarChar(50)` | UNIQUE, NOT NULL | `Owner`, `Manager/SDM`, `Pegawai`, `Anak PKL` |
| `created_at` / `updated_at` | `DateTime` | Default now / updatedAt | Audit waktu |

#### 3.2 Tabel `modules`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `module_id` | `Int` | PK, auto-increment | ID modul |
| `module_code` | `VarChar(30)` | UNIQUE, NOT NULL | `SALES`, `SCM`, `FINANCE`, `HR` |
| `module_name` | `VarChar(100)` | NOT NULL | Nama tampilan modul |

#### 3.3 Tabel `role_permissions`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `role_permission_id` | `Int` | PK, auto-increment | ID izin |
| `role_id` | `Int` | FK → `roles.role_id` (`Restrict`) | Role terkait |
| `module_id` | `Int` | FK → `modules.module_id` (`Restrict`) | Modul terkait |
| `can_view` / `can_create` / `can_edit` / `can_delete` | `Boolean` | Default `false` | Flag izin CRUD |
| **Unique & Index** | — | `UNIQUE(role_id, module_id)` | 16 baris matriks (4 role × 4 modul) |

#### 3.4 Tabel `users`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `user_id` | `Int` | PK, auto-increment | ID pengguna |
| `role_id` | `Int` | FK → `roles.role_id` (`Restrict`), Indexed | Jabatan/role akses |
| `full_name` | `VarChar(120)` | NOT NULL | Nama lengkap |
| `phone` | `VarChar(30)` | Nullable | Nomor telepon |
| `employment_type` | `Enum(EmploymentType)` | `Tetap`, `PKL` | Status kepegawaian |
| `pay_scheme` | `Enum(PayScheme)` | `Bulanan`, `Mingguan` | Skema penggajian |
| `base_salary` | `Decimal(12,2)` | Default `0` | Gaji pokok (sensitif) |
| `username` | `VarChar(60)` | UNIQUE, NOT NULL | Username login |
| `password_hash` | `VarChar(255)` | NOT NULL | Hash bcrypt (cost ≥ 10), tidak pernah dikembalikan API |
| `status` | `Enum(UserStatus)` | `Aktif`, `Nonaktif` (Default `Aktif`), Indexed | Soft-delete akun |
| `last_login` | `DateTime` | Nullable | Timestamp login terakhir |
| `created_at` / `updated_at` | `DateTime` | Default now / updatedAt | Audit waktu |

#### 3.5 Tabel `session_logs`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `session_id` | `VarChar(64)` | PK (UUID) | ID sesi yang disematkan pada klaim `sid` JWT |
| `user_id` | `Int` | FK → `users.user_id` (`Restrict`), Indexed | Pemilik sesi |
| `login_at` | `DateTime` | Default now, Indexed | Waktu login |
| `logout_at` | `DateTime` | Nullable | Waktu logout / pemutusan paksa |
| `status` | `Enum(SessionStatus)` | `Aktif`, `Logout`, `Kedaluwarsa`, Indexed | Status sesi untuk validasi real-time |

---

### 4. Spesifikasi Tampilan UI & Interaksi (Current UI Audit)

#### 4.1 Halaman Login (`/login` — `app/login/page.tsx`)
- **Layout 2 Kolom:**
  - **Panel Kiri (Brand):** Logo Kelo-ERP, deskripsi sistem, dan kartu informasi akun demo untuk pratinjau UI.
  - **Panel Kanan (Form Login):** Input `Username`, input `Kata Sandi` dengan tombol toggle lihat/sembunyikan (`Eye`/`EyeOff`), banner pesan error inline, tombol submit **Masuk**, serta 4 tombol *quick login* per role (khusus pratinjau UI).
- **Validasi Client:** Username dan kata sandi wajib diisi; akun berstatus `Nonaktif` ditolak dengan pesan khusus.

#### 4.2 Navigasi & Shell Global (`components/layouts/AppLayout.tsx`)
- **Sidebar Kiri:** Menampilkan menu secara dinamis berdasarkan `isOwner` dan `can(moduleCode, "view")`, dilengkapi badge jumlah **Alert Stock** pada menu SCM.
- **Role Switcher (Simulasi UI):** Dropdown di bagian bawah sidebar untuk pratinjau tampilan 4 role (harus disembunyikan/dihapus saat produksi penuh).
- **Topbar:** Jam real-time `HH:mm:ss WIB` + tanggal lokal Indonesia (`Asia/Jakarta`), nama & `@username` pengguna aktif, badge role, serta tombol **Keluar**.

#### 4.3 Halaman Pengaturan Sistem & Akses (`/users` — `app/users/page.tsx`)
- **Guard UI:** Jika bukan Owner, menampilkan layar `Akses Khusus Owner (403)`.
- **Header & CTA:** Tombol **+ Tambah Pengguna** (membuka `EmployeeFormModal` mode `create` dengan akses penuh 4 role & `base_salary`).
- **3 Tab Utama:**
  1. **Manajemen Akun (`users`):**
     - `DataTable` dengan pencarian (`full_name`, `username`, `role_name`).
     - Kolom: Nama & Username, Role, Status Kerja (`employment_type • pay_scheme`), Login Terakhir, Status Akun, dan Aksi (`Terkunci` untuk Owner; menu aksi untuk non-Owner: *Edit Data Pengguna*, *Reset Kata Sandi*, *Nonaktifkan/Aktifkan Akun*).
     - Modal **Reset Kata Sandi** (min. 8 karakter + toggle lihat sandi) dan `ConfirmDialog` untuk konfirmasi aktivasi/nonaktivasi akun.
  2. **Hak Akses Role & User (`rbac`):**
     - **Tabel 1 — Matriks `role_permissions`:** 4 baris role × 4 kolom modul (`SALES`, `SCM`, `FINANCE`, `HR`) dengan checkbox `V`, `C`, `E`, `D`. Baris `Owner` terkunci (`disabled`).
     - **Tabel 2 — Izin Khusus Per Individu (`user_permissions`):** Dropdown pemilih akun non-Owner (menandai `[Override]` bila ada pengecualian), tombol **Reset ke Default Role**, serta tabel perbandingan *Default Role* vs *Izin Efektif Akun Ini* dengan tanda `*` berwarna kuning pada izin yang di-override.
  3. **Log Aktivitas & Sesi (`logs`):**
     - Tabel **Log Aktivitas Sistem (Real-Time Audit Trail):** Pencarian + filter Modul (`AUTH`, `USERS`, `SALES`, `SCM`, `FINANCE`, `HR`) dan filter Aksi (`LOGIN`, `LOGOUT`, `CREATE`, `UPDATE`, `VERIFY`, `STATUS_CHANGE`, `CANCEL`, `DEACTIVATE`).
     - Tabel **Riwayat Sesi Login (`session_logs`):** ID Sesi, Pengguna, Role, Waktu Login, Waktu Logout, Status (`Aktif`/`Logout`).

#### 4.4 Halaman Akses Ditolak (`/forbidden` — `app/forbidden/page.tsx`)
- Halaman khusus untuk menangani redirect saat pengguna mengakses rute yang tidak diizinkan.

---

### 5. Kebutuhan Fungsional & Aturan Bisnis

| ID | Kebutuhan Fungsional | Aturan Bisnis & Validasi |
|---|---|---|
| `FR-AUTH-01` | Login Pengguna | Verifikasi `username` & `password` terhadap `password_hash` (bcrypt). Pesan error generik (*"Username atau kata sandi salah"*) untuk mencegah enumerasi akun. Rate-limit 5 percobaan/menit/IP. |
| `FR-AUTH-02` | Manajemen Sesi & JWT | Login berhasil membuat baris `session_logs` (`status = Aktif`), memperbarui `users.last_login`, dan menerbitkan JWT HS256 berisi `{ sub, sid, role }` dalam cookie `httpOnly` (`kelo_session`). |
| `FR-AUTH-03` | Logout & Penutupan Sesi | Logout memperbarui `session_logs` (`status = Logout`, `logout_at = now()`) dan menghapus cookie `kelo_session`. |
| `FR-AUTH-04` | Validasi Sesi Real-Time (`withAuth`) | Setiap request terproteksi memverifikasi JWT, mengecek `users.status === "Aktif"` dan `session_logs.status === "Aktif"`. Jika akun dinonaktifkan atau sesi diputus, langsung kembalikan `401 Unauthorized`. |
| `FR-USR-01` | Tambah Pengguna (Owner) | Validasi `username` unik (min 3 karakter alfanumerik/`.`/`_`/`-`), password min 8 karakter di-hash bcrypt cost ≥ 10. **Aturan keras:** jika role = `Anak PKL`, maka `employment_type` wajib `PKL`. |
| `FR-USR-02` | Edit & Soft-Delete Akun | Owner tidak boleh menonaktifkan akunnya sendiri. Menonaktifkan user (`status = Nonaktif`) wajib dilakukan secara transaksional sekaligus memutus seluruh `session_logs` aktif milik user tersebut. |
| `FR-USR-03` | Reset Password | Owner dapat mereset kata sandi akun lain (min 8 karakter, hash bcrypt) dan wajib menutup seluruh sesi aktif user tersebut agar dipaksa login ulang. |
| `FR-RBAC-01` | Konfigurasi Matriks Role | Owner dapat mengubah `can_view`, `can_create`, `can_edit`, `can_delete` untuk role non-Owner (`Manager/SDM`, `Pegawai`, `Anak PKL`). Role `Owner` terkunci (`403` bila dicoba diubah). Perubahan memanggil `invalidateRbacCache(roleId)`. |
| `FR-RBAC-02` | Override Izin Per Individu *(Target Sinkronisasi)* | Owner dapat memberi/mencabut izin spesifik per `user_id` + `module_id` tanpa mengubah role default, dan dapat mereset kembali ke default role. |

---

### 6. Kontrak API (Backend Endpoints)

| Method | Endpoint | Guard | Ringkasan |
|---|---|---|---|
| `GET` | `/api/v1/health` | Publik | Status layanan, versi, timestamp UTC & WIB |
| `POST` | `/api/v1/auth/login` | Publik (rate-limit 5/mnt/IP) | Body `{ username, password }` → set cookie `kelo_session` + return profil & `permissions` |
| `POST` | `/api/v1/auth/logout` | Publik/Auth | Tutup `session_logs` aktif & hapus cookie |
| `GET` | `/api/v1/auth/me` | Login Aktif | Profil user (tanpa `password_hash`) + `is_owner` + matriks `permissions` |
| `GET` | `/api/v1/users` | `Owner` | Paginasi daftar user (filter `role_id`, `status`, `search`) |
| `POST` | `/api/v1/users` | `Owner` | Tambah user baru |
| `GET` | `/api/v1/users/:id` | `Owner` | Detail user |
| `PATCH` | `/api/v1/users/:id` | `Owner` | Ubah data user / aktif-nonaktifkan (soft-delete) |
| `POST` | `/api/v1/users/:id/reset-password` | `Owner` | Reset password & paksa logout semua sesi aktif |
| `GET` | `/api/v1/roles/permissions` | `Owner` | Ambil matriks `role_permissions` (4 role × 4 modul) |
| `PATCH` | `/api/v1/roles/permissions` | `Owner` | Ubah izin role non-Owner & invalidasi cache RBAC |

---

### 7. Kebutuhan Non-Fungsional & Keamanan

- **Proteksi CSRF:** `proxy.ts` memvalidasi header `Origin` terhadap `CLIENT_ORIGIN` pada seluruh method mutasi (`POST`, `PUT`, `PATCH`, `DELETE`).
- **Redaksi Field Sensitif:** `password_hash` wajib dikecualikan pada seluruh query Prisma (`SAFE_USER_SELECT`) dan log Pino.
- **Cache RBAC:** Server meng-cache `role_permissions` selama 30 detik (`CACHE_TTL_MS = 30_000`) dan segera menginvalidasi saat ada mutasi `PATCH /api/v1/roles/permissions`.

---

### 8. Kriteria Penerimaan (Acceptance Criteria)

1. Login dengan kredensial valid membuat sesi di `session_logs` dan mengembalikan profil tanpa `password_hash` (UAT-10).
2. Akun yang dinonaktifkan oleh Owner langsung mendapat `401 Unauthorized` pada request berikutnya meskipun cookie JWT masih ada (UAT-09).
3. `Manager/SDM`, `Pegawai`, dan `Anak PKL` mendapat `403 Forbidden` saat mengakses `/api/v1/users/**` atau `/api/v1/roles/permissions` (UAT-09).
4. Perubahan matriks RBAC oleh Owner langsung tercermin pada akses API dan menu UI tanpa restart server.
5. Pembuatan akun ber-role `Anak PKL` dengan `employment_type = Tetap` ditolak (`400 Bad Request`).

---

### 9. Analisis Gap & Rekomendasi Sinkronisasi (DB ↔ API ↔ UI)

| Area | Kondisi UI Saat Ini | Kondisi DB / Backend Saat Ini | Rekomendasi Tindak Lanjut |
|---|---|---|---|
| **Integrasi Auth & Users** | `/login` dan `/users` memakai `AppStoreProvider` (mock) dengan password hardcoded `Kelo#12345` + *Role Switcher* simulasi. | Backend `/api/v1/auth/*` dan `/api/v1/users/*` sudah siap dengan Prisma + bcrypt; seed memakai `owner123`, `manager123`, `pegawai123`, `magangpkl123`. | Hubungkan `/login` & `/users` ke `lib/api/hooks.ts`; samakan dokumentasi password seed; sembunyikan *Role Switcher* & *Quick Login* lewat flag `NODE_ENV !== "production"`. |
| **Tabel `user_permissions`** | Tab *Hak Akses* memiliki panel penuh `user_permissions` (override per user). | Tidak ada tabel `user_permissions` di `prisma/schema.prisma` (hanya ada di skema lama `kelo_erp_schema.sql`), dan `lib/rbac.ts` belum menggabungkan override per user. | Tambahkan model `UserPermission` di `prisma/schema.prisma`, endpoint `GET/PATCH/DELETE /api/v1/users/:id/permissions`, dan gabungkan pada `withAuth`. |
| **Tabel `activity_logs` & Endpoint Sesi** | Tab *Log Aktivitas & Sesi* menampilkan audit trail aksi semua modul + tabel `session_logs`. | Belum ada tabel `activity_logs` dan belum ada endpoint `GET /api/v1/activity-logs` atau `GET /api/v1/session-logs`. | Tambahkan tabel `activity_logs` (opsional fase berikutnya) dan endpoint read-only Owner untuk `session_logs` & `activity_logs`. |
| **Default RBAC `Anak PKL` & `Manager/SDM`** | `lib/types/domain.ts`: `Anak PKL` `FINANCE.view = false`, `Manager/SDM` `HR.create = true`. | `prisma/seed.ts`: `Anak PKL` `FINANCE.view = true`, `Manager/SDM` `HR.create = false`. | Putuskan 1 kebijakan baku bersama Owner lalu sinkronkan `prisma/seed.ts` dan `lib/types/domain.ts`. |


---

## Modul 02 — Dasbor Utama & Panduan Operasional (Dashboard & Onboarding)

### 1. Ringkasan & Tujuan Modul

Modul ini berfungsi sebagai **beranda operasional adaptif per role** (`/`) serta **pusat panduan onboarding 5 langkah** (`/panduan`) bagi staf baru dan peserta PKL di UMKM Keloria. Dasbor menyajikan ringkasan metrik paling relevan sesuai kewenangan pengguna sambil menyembunyikan informasi keuangan sensitif dari role yang tidak berwenang, sedangkan halaman Panduan menekan tingkat kesalahan input PO B2B/B2C.

---

### 2. Pengguna Target & Hak Akses (RBAC)

| Role | Akses `/` (Dasbor Utama) | Banner Alert Stock | Metrik Keuangan (Omzet/Piutang/Laba) | Grafik B2B vs B2C | Pintasan Operasional | Akses `/panduan` |
|---|---|---|---|---|---|---|
| **Owner** | Penuh (Mode Eksekutif) | Tampil | Tampil penuh (termasuk Laba Bersih) | **Tampil** (Owner-only) | Via sidebar | Penuh |
| **Manager/SDM** | Penuh (Mode Manajerial) | Tampil | Total Nilai Pesanan & Piutang | Disembunyikan | Tampil (Sales, SCM, Finance, HR, Panduan) | Penuh |
| **Pegawai** | Penuh (Mode Operasional) | Tampil | Tagihan Berjalan (tanpa Laba Bersih) | Disembunyikan | Tampil (Sales, SCM, Finance, Panduan) | Penuh |
| **Anak PKL** | Penuh (Mode Operasional Non-Finansial) | Tampil | **Disembunyikan** bila `FINANCE.view = false` | Disembunyikan | Tampil (Sales, SCM, Panduan) | Penuh |

---

### 3. Model Data & Sumber Data Database

Modul ini **tidak memiliki tabel khusus** (bersifat agregasi *read-only* lintas tabel dari `prisma/schema.prisma`):

| Metrik / Widget | Tabel Sumber | Rumus / Kriteria |
|---|---|---|
| **Banner Alert Stock** | `products` | `is_active = true AND stock_online <= min_stock_threshold` |
| **Total Nilai Pesanan** | `orders` | `SUM(total_amount)` (tidak dibatalkan) |
| **Pesanan Aktif** | `orders` | `COUNT(*)` di mana `order_status NOT IN ('Selesai', 'Dibatalkan')` |
| **Antrean Produksi & Kirim** | `orders` | `COUNT(*)` di mana `order_status IN ('DP_Lunas', 'Produksi', 'Packing', 'Karantina', 'Siap_Kirim')` |
| **Piutang Belum Lunas** | `invoices`, `invoice_payments` | `SUM(total_billed - SUM(amount_paid))` untuk `payment_status != 'Lunas'` |
| **Kas Masuk & Laba Bersih** | `invoice_payments`, `expenses`, `payrolls` | `kas_masuk - (SUM(expenses.amount) + SUM(payrolls.net_amount))` |
| **Tim & SDM Aktif** | `users` | `COUNT(*)` di mana `status = 'Aktif'` (+ jumlah `employment_type = 'PKL'`) |
| **Grafik B2B vs B2C (6 Bulan)** | `orders` | Agregasi bulanan `order_channel` (`PO_Besar` vs `Online`) dari `/api/v1/sales/dashboard?months=6` |
| **5 Pesanan Terbaru** | `orders`, `customers`, `order_items` | `ORDER BY order_date DESC LIMIT 5` |

---

### 4. Spesifikasi Tampilan UI & Interaksi (Current UI Audit)

#### 4.1 Dasbor Utama (`/` — `app/page.tsx`)
1. **Header Sambutan:** Menampilkan `"Selamat datang, {full_name}"`, deskripsi dinamis per role, serta tombol CTA cepat **+ Buat Pesanan Baru** menuju `/sales`.
2. **Banner Peringatan Stok Online (Kondisional):** Muncul otomatis berwarna kuning (*amber*) jika `lowStockProducts.length > 0`, mencantumkan daftar SKU (`nama varian (stok: X, min: Y)`) dan tombol **Kelola Stok SCM →** (`/scm`).
3. **Baris 4 Kartu KPI Adaptif per Role:**
   - **Owner:** Total Nilai Pesanan, Laba Bersih (Arus Kas) + sublabel Kas Masuk, Piutang Belum Lunas + jumlah invoice, Alert Stok Online + jumlah order di jalur SCM.
   - **Manager/SDM:** Total Nilai Pesanan, Antrean Produksi & Kirim, Piutang Belum Lunas, Tim & SDM Aktif (termasuk jumlah Anak PKL & alert stok).
   - **Pegawai:** Pesanan Aktif, Antrean Produksi & Kirim, Tagihan Berjalan, Alert Stok Online.
   - **Anak PKL (saat `FINANCE.view = false`):** Pesanan Aktif, Antrean Produksi & Kirim, Alert Stok Online, Katalog Produk Aktif (seluruh nominal Rupiah disembunyikan).
4. **Area Tengah (Grid 3 Kolom):**
   - **Kolom Kiri (2/3):**
     - **Owner:** Grafik Batang (`BarChart` Recharts) perbandingan omzet bulanan B2B (`PO Besar`) vs B2C (`Online`) 6 bulan terakhir + tautan ke tab Dasbor Penjualan `/sales`.
     - **Non-Owner:** Kartu **Pintasan Operasional** berisi kartu tautan cepat yang disaring oleh izin RBAC (*Catat Pesanan*, *Papan Produksi*, *Invoice & Biaya*, *HR & Penggajian*, *Panduan 5 Langkah*).
   - **Kolom Kanan (1/3):** Daftar **5 Pesanan Terbaru** (Nomor order, badge status, nama pelanggan, tanggal, dan nominal Rupiah — atau `kanal • X unit` untuk Anak PKL bila nominal disembunyikan).

#### 4.2 Panduan Input PO (`/panduan` — `app/panduan/page.tsx`)
1. **Header & CTA:** Judul *"Cara Input PO Pertama Anda"* + tombol **Mulai Input Pesanan →** (`/sales`).
2. **Daftar 5 Langkah Bernomor (2/3 layar):**
   - Langkah 1: Buka Sales & Marketing → Pesanan, pilih kanal B2B (DP 50%) atau B2C (Bayar Penuh).
   - Langkah 2: Pilih pelanggan terdaftar (auto-fill telepon & alamat) atau tambah pelanggan baru inline.
   - Langkah 3: Tambahkan produk & cek pratinjau nilai DP 50% (harga dikunci snapshot).
   - Langkah 4: Simpan pesanan → nomor `ORD-YYYYMM-XXXX` & Invoice DP 50% terbit otomatis.
   - Langkah 5: Verifikasi DP di Finance → order pindah ke `DP Lunas` → lanjut Kalkulator BOM & Produksi di SCM.
3. **Panel Samping (1/3 layar):** Kartu **"Aturan Penting yang Dijaga Sistem"** (5 guardrail utama sistem: kunci produksi sebelum DP, urutan tahap produksi, blokir `Dikirim` sebelum lunas, potong stok atomik anti minus, pembatasan verifikasi bayar Anak PKL).

---

### 5. Kebutuhan Fungsional & Aturan Bisnis

| ID | Kebutuhan Fungsional | Aturan Bisnis |
|---|---|---|
| `FR-DSH-01` | Adaptasi KPI per Role | Sistem wajib menyesuaikan 4 kartu KPI dan visibilitas nominal uang berdasarkan `role_name` dan izin `FINANCE.view`. |
| `FR-DSH-02` | Peringatan Alert Stock Real-Time | Setiap produk aktif dengan `stock_online <= min_stock_threshold` wajib memunculkan banner peringatan di Dasbor sekaligus badge angka pada menu SCM di sidebar. |
| `FR-DSH-03` | Grafik Eksekutif Owner-Only | Grafik omzet B2B vs B2C hanya dirender untuk `Owner` dan datanya hanya boleh diambil dari endpoint `Owner`-only. |
| `FR-DSH-04` | Masking Nominal Anak PKL | Pada daftar Pesanan Terbaru, jika pengguna `Anak PKL` tidak memiliki izin `FINANCE.view`, tampilkan jumlah unit & kanal menggantikan nilai Rupiah. |
| `FR-PND-01` | Panduan Self-Service | Seluruh role aktif (terutama staf baru & Anak PKL) dapat mengakses `/panduan` kapan saja tanpa memerlukan izin modul tambahan. |

---

### 6. Kontrak API (Backend Endpoints Terkait)

Dasbor mengonsumsi gabungan endpoint eksisting (atau dapat dikonsolidasikan menjadi 1 endpoint agregasi):

| Method | Endpoint | Guard | Kegunaan di Dasbor |
|---|---|---|---|
| `GET` | `/api/v1/sales/orders` | `SALES.view` | Hitung pesanan aktif, antrean produksi, dan 5 pesanan terbaru |
| `GET` | `/api/v1/scm/stock-alerts` | `SCM.view` | Banner Alert Stock & badge sidebar SCM |
| `GET` | `/api/v1/finance/cashflow` | `FINANCE.view` | Kas masuk, kas keluar, dan total piutang |
| `GET` | `/api/v1/sales/dashboard?months=6` | `Owner` | Grafik perbandingan omzet & transaksi B2B vs B2C |
| `GET` | `/api/v1/hr/employees` | `HR.view` | Metrik Tim & SDM Aktif (Manager/SDM & Owner) |

---

### 7. Kebutuhan Non-Fungsional

- **Kecepatan Muat:** Kartu KPI dan banner peringatan harus tampil cepat dengan *skeleton loading* saat memanggil API paralel.
- **Responsivitas:** Tata letak grid beradaptasi dari 1 kolom (mobile) → 2 kolom (tablet) → 3–4 kolom (desktop hingga `max-w-[1440px]`).

---

### 8. Kriteria Penerimaan (Acceptance Criteria)

1. Login sebagai `owner` menampilkan 4 KPI eksekutif (termasuk Laba Bersih) dan grafik batang B2B vs B2C 6 bulan (UAT-08).
2. Login sebagai `pkl` (dengan `FINANCE.view = false`) menyembunyikan seluruh angka Rupiah pada KPI dan daftar Pesanan Terbaru.
3. Ketika stok produk B2C turun hingga `<= min_stock_threshold`, banner kuning Alert Stock muncul di Dasbor dan badge angka muncul di sidebar SCM (UAT-05).
4. Staf baru / `pkl` dapat membuka `/panduan` dan langsung menuju `/sales` melalui tombol CTA (UAT-02).

---

### 9. Analisis Gap & Rekomendasi Sinkronisasi (DB ↔ API ↔ UI)

| Area | Kondisi Saat Ini | Rekomendasi Tindak Lanjut |
|---|---|---|
| **Sumber Data Dasbor** | `app/page.tsx` masih membaca `useAppStore()` dan konstanta statis `MONTHLY_SALES_COMPARISON` dari `lib/mock/data.ts`. | Ganti sumber data ke TanStack Query (`useOrdersQuery`, `useStockAlertsQuery`, `useCashflowQuery`, `useSalesDashboardQuery`) atau buat endpoint khusus `GET /api/v1/dashboard/summary` agar 1 kali request per render. |
| **Pintasan Absensi** | Menu `/absensi` sudah ada di sidebar, namun belum masuk dalam kartu *Pintasan Operasional* di Dasbor non-Owner. | Tambahkan kartu pintasan *"Absen Masuk / Pulang"* di Dasbor agar pegawai & PKL dapat langsung clock-in setelah login. |
| **Teks Panduan vs Role Anak PKL** | Poin ke-5 di `/panduan` menulis *"Anak PKL dapat melihat tagihan..."* (mengikuti seed), sedangkan UI default menyembunyikan Finance bagi Anak PKL. | Selaraskan narasi `/panduan` setelah keputusan final izin default `FINANCE.view` untuk `Anak PKL`. |


---

## Modul 03 — Sales & Marketing (Penjualan, Produk & Pelanggan)

### 1. Ringkasan & Tujuan Modul

Modul **Sales & Marketing** mengelola seluruh proses komersial UMKM Keloria untuk dua kanal bisnis utama:
1. **PO Besar (B2B — Make-to-Order, Skema DP 50%):** Pesanan mitra dalam jumlah besar yang otomatis menerbitkan **Invoice DP 50%** saat disimpan dan mengunci harga satuan (*price snapshot*).
2. **Online (B2C — Ritel Stok Tipis, Skema Bayar Penuh):** Pesanan pelanggan ritel yang langsung memvalidasi & memotong `stock_online` secara atomik (anti stok minus) serta menerbitkan **Invoice FULL**.

Selain pesanan, modul ini mengelola **Katalog Produk & komposisi BOM**, **Master Pelanggan B2B/B2C**, serta **Dasbor Penjualan B2B vs B2C** khusus Owner.

---

### 2. Pengguna Target & Hak Akses (RBAC)

| Role | Lihat Order/Produk/Pelanggan (`SALES.view`) | Buat Order/Produk/Pelanggan (`SALES.create`) | Edit / Batalkan Order (`SALES.edit`) | Nonaktifkan Produk/Pelanggan (`SALES.delete`) | Tab Dasbor Penjualan |
|---|---|---|---|---|---|
| **Owner** | Ya | Ya | Ya | Ya | **Ya (Owner-only)** |
| **Manager/SDM** | Ya | Ya | Ya | Tidak | 403 Forbidden |
| **Pegawai** | Ya | Ya | Ya | Tidak | 403 Forbidden |
| **Anak PKL** | Ya | Ya | Ya | Tidak | 403 Forbidden |

---

### 3. Model Data & Skema Database (`prisma/schema.prisma`)

#### 3.1 Tabel `customers`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `customer_id` | `Int` | PK, auto-increment | ID pelanggan |
| `customer_name` | `VarChar(150)` | NOT NULL, Indexed | Nama pelanggan / instansi mitra |
| `customer_type` | `Enum(CustomerType)` | `B2C`, `B2B` (Default `B2C`), Indexed | Tipe pelanggan |
| `default_phone` | `VarChar(30)` | Nullable | Telepon default (auto-fill order) |
| `default_address` | `VarChar(500)` | Nullable | Alamat default (auto-fill order) |
| `is_active` | `Boolean` | Default `true`, Indexed | Soft-delete |
| `created_at` / `updated_at` | `DateTime` | Default now / updatedAt | Audit waktu |

#### 3.2 Tabel `products`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `product_id` | `Int` | PK, auto-increment | ID produk |
| `sku_code` | `VarChar(50)` | UNIQUE, NOT NULL | Kode SKU (16 produk seed PT Keloria Moringa Jaya) |
| `product_name` | `VarChar(150)` | NOT NULL | Nama produk |
| `variant_size` | `VarChar(60)` | Nullable | Varian/ukuran (`200g`, `35g`, `200ml`, dll.) |
| `category` | `VarChar(80)` | NOT NULL, Indexed | Kategori (`Tepung & Suplemen`, `Minuman Herbal`, `Makanan & Camilan`, `Perawatan & Minyak`) |
| `unit` | `VarChar(30)` | NOT NULL | Satuan (`pcs`, `box`, `cup`, `botol`) |
| `unit_price` | `Decimal(12,2)` | NOT NULL | Harga jual satuan saat ini |
| `stock_online` | `Int` | Default `0`, Indexed | Stok produk jadi untuk kanal B2C |
| `min_stock_threshold` | `Int` | Default `0` (seed: `5`) | Ambang batas Alert Stock |
| `is_active` | `Boolean` | Default `true`, Indexed | Soft-delete |

*(Relasi komposisi bahan baku tersimpan pada tabel `product_bom` — lihat Modul 04 SCM).*

#### 3.3 Tabel `orders`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `order_id` | `Int` | PK, auto-increment | ID pesanan |
| `order_number` | `VarChar(30)` | UNIQUE, NOT NULL | Format otomatis `ORD-YYYYMM-XXXX` |
| `customer_id` | `Int` | FK → `customers.customer_id` (`Restrict`), Indexed | Pelanggan pemesan |
| `created_by` | `Int` | FK → `users.user_id` (`Restrict`), Indexed | Staf pembuat pesanan |
| `order_date` | `DateTime` | Default now, Indexed | Tanggal pesanan |
| `order_channel` | `Enum(OrderChannel)` | `Online`, `PO_Besar` (`@map("PO Besar")`), Indexed | Kanal penjualan |
| `payment_scheme` | `Enum(PaymentScheme)` | `DP_50`, `FULL` | Otomatis ditentukan dari kanal |
| `recipient_name` | `VarChar(150)` | NOT NULL | Nama penerima pengiriman |
| `recipient_phone` | `VarChar(30)` | NOT NULL | Telepon penerima |
| `shipping_address` | `VarChar(500)` | NOT NULL | Alamat pengiriman |
| `shipping_cost` | `Decimal(12,2)` | Default `0` | Ongkos kirim (diisi saat `Siap_Kirim` untuk B2B atau saat order B2C) |
| `total_amount` | `Decimal(12,2)` | NOT NULL | Total nilai item pesanan |
| `tracking_number` | `VarChar(100)` | Nullable | Nomor resi (diisi SCM saat `Dikirim`) |
| `quarantine_doc_number` | `VarChar(100)` | Nullable | Nomor dokumen karantina (opsional) |
| `order_status` | `Enum(OrderStatus)` | Default `Menunggu_Pembayaran`, Indexed | 9 status siklus hidup order |

#### 3.4 Tabel `order_items` & `order_status_logs`
- **`order_items`:** `order_item_id`, `order_id`, `product_id`, `qty` (`Int`), `unit_price_snapshot` (`Decimal(12,2)`), `subtotal` (`Decimal(12,2)`).
- **`order_status_logs`:** `log_id`, `order_id`, `from_status` (`OrderStatus?`), `to_status` (`OrderStatus`), `changed_by` (FK `users`), `changed_at`, `note` (`VarChar(500)`).

---

### 4. Spesifikasi Tampilan UI & Interaksi (Current UI Audit)

Halaman utama: `/sales` (`app/sales/page.tsx`).

#### 4.1 Header & Tombol Aksi
- Tombol **+ Buat Pesanan Baru** (tampil jika `SALES.create`).
- Tombol kontekstual tambahan sesuai tab aktif: **+ Tambah Produk** (tab Produk) dan **+ Tambah Pelanggan** (tab Pelanggan).

#### 4.2 Empat Tab Utama
1. **Tab 1 — Pesanan & Pelacakan (`orders`):**
   - `DataTable` dengan pencarian (`order_number`, `customer_name`) + filter dropdown **Kanal** (`Semua`, `PO Besar`, `Online`) dan **Status** (9 status order).
   - Kolom: No. Pesanan & Tanggal, Pelanggan + badge B2B/B2C, Kanal & Skema Bayar, Total Pesanan (Rupiah), Status Order, Aksi (*Lihat Detail Pesanan*, *Batalkan Pesanan* jika status bukan `Dikirim`/`Selesai`/`Dibatalkan` dan punya `SALES.edit`).
2. **Tab 2 — Katalog Produk & BOM (`products`):**
   - `DataTable` dengan pencarian (`sku_code`, `product_name`, `category`).
   - Kolom: SKU (monospace), Produk & Varian/Kategori, Harga Satuan, Stok Online / Min (badge kuning jika `stock_online <= min_stock_threshold`), Ringkasan Komposisi BOM, Status (`Aktif`/`Nonaktif`), Aksi (*Edit Produk & BOM* bila `SALES.edit`, *Nonaktifkan/Aktifkan Produk* bila `SALES.delete`).
3. **Tab 3 — Pelanggan (`customers`):**
   - `DataTable` dengan pencarian (`customer_name`, `default_address`, `customer_type`).
   - Kolom: Nama Pelanggan, Tipe (`B2B`/`B2C`), Telepon, Alamat, Riwayat Order (`total_orders`), Aksi (*Edit Pelanggan* bila `SALES.edit`).
4. **Tab 4 — Dasbor Penjualan (`dashboard`):**
   - **Owner-only:** 4 kartu ringkasan (Omzet B2B 6 Bulan, Omzet B2C 6 Bulan, Total Transaksi B2B/B2C, Rasio Kontribusi B2C) + grafik `BarChart` Recharts perbandingan omzet bulanan B2B vs B2C.
   - **Non-Owner:** Menampilkan kartu terkunci `Akses Khusus Owner (403)`.

#### 4.3 Daftar Modal Interaktif
1. **Modal Buat Pesanan Baru:**
   - Pilih Kanal (`PO Besar` / `Online`) & Pelanggan (memilih pelanggan otomatis mengisi penerima, telepon, alamat, dan menyarankan kanal sesuai tipe pelanggan).
   - **Form Tambah Pelanggan Inline:** Tombol *Pelanggan Baru* untuk menambah pelanggan tanpa meninggalkan modal order.
   - Daftar baris produk dinamis (`+ Tambah Baris`, hapus baris, menampilkan SKU, harga, dan `[Stok: X]`).
   - Kotak kalkulasi real-time: **Total Nilai Pesanan** dan **Pratinjau Tagihan Invoice DP 50% (Otomatis)** khusus kanal B2B.
2. **Modal Detail Pesanan:**
   - Informasi penerima & alamat, dokumen logistik (karantina, ongkir, resi), tabel rincian item (qty, harga snapshot, subtotal), daftar **Invoice Terkait**, daftar **PO Supplier Terkait**, dan **Timeline Status** (`order_status_logs`).
3. **Modal Batalkan Pesanan:**
   - Input wajib *Alasan Pembatalan* (min. 3 karakter) + pemberitahuan otomatis bahwa stok online dikembalikan untuk order B2C.
4. **Modal Tambah / Edit Produk & BOM:**
   - Input SKU (validasi unik), Nama Produk, Varian/Ukuran, Kategori, Satuan, Harga Jual, Stok Online Awal, Batas Min. Stok, serta editor dinamis daftar komposisi BOM (`material_id` + `qty_per_unit`).
5. **Modal Tambah / Edit Pelanggan:**
   - Input Nama Pelanggan/Perusahaan, Tipe (`B2B`/`B2C`), Telepon, dan Alamat Default.

---

### 5. Kebutuhan Fungsional & Aturan Bisnis

| ID | Kebutuhan Fungsional | Aturan Bisnis & Formula |
|---|---|---|
| `FR-SLS-01` | Penentuan Skema Bayar Otomatis | `order_channel = PO_Besar` → `payment_scheme = DP_50`; `order_channel = Online` → `payment_scheme = FULL`. |
| `FR-SLS-02` | Price Snapshot & Kalkulasi Total | Saat order dibuat, `unit_price_snapshot` disalin dari `products.unit_price`. `subtotal = qty × unit_price_snapshot`, `total_amount = Σ subtotal`. Perubahan harga master produk di kemudian hari tidak mengubah order historis. |
| `FR-SLS-03` | Pembuatan Order B2B & Invoice DP Otomatis | Di dalam 1 transaksi DB: generate `ORD-YYYYMM-XXXX`, simpan `orders` (`Menunggu_Pembayaran`) + `order_items` + `order_status_logs` awal, lalu otomatis terbitkan `Invoice` tipe `DP_50` (`INV-YYYYMM-XXXX`) senilai `50% × total_amount`. |
| `FR-SLS-04` | Pembuatan Order B2C & Potong Stok Atomik | Di dalam 1 transaksi DB: cek dan kurangi `products.stock_online` secara atomik dengan guard `stock_online >= qty`. Jika stok kurang, batalkan transaksi (`409 Conflict`, stok tidak pernah minus). Terbitkan `Invoice` tipe `FULL` senilai `total_amount + shipping_cost`. |
| `FR-SLS-05` | Pembatalan Pesanan & Pengembalian Stok | Pembatalan hanya diizinkan sebelum status `Dikirim` (ditolak jika `Dikirim`, `Selesai`, atau `Dibatalkan`). Jika `order_channel = Online`, wajib mengembalikan `stock_online += item.qty` secara atomik dan mencatat alasan pada `order_status_logs`. |
| `FR-SLS-06` | CRUD Produk & Sinkronisasi BOM | SKU wajib unik. Pembaruan produk menyinkronkan baris `product_bom` secara transaksional. Penghapusan produk bersifat soft-delete (`is_active = false`). |
| `FR-SLS-07` | CRUD Pelanggan | Mendukung pembuatan pelanggan dari tab Pelanggan maupun inline saat input order. Penghapusan pelanggan bersifat soft-delete (`is_active = false`). |
| `FR-SLS-08` | Dasbor Omzet B2B vs B2C | Agregasi bulanan omzet dan jumlah transaksi berdasarkan kanal untuk `months` terakhir (default 6 bulan), eksklusif untuk `Owner`. |

---

### 6. Kontrak API (Backend Endpoints)

| Method | Endpoint | Guard | Keterangan |
|---|---|---|---|
| `GET` / `POST` | `/api/v1/sales/products` | `SALES.view` / `SALES.create` | Daftar produk + BOM (filter `category`, `is_active`, `low_stock_only`, `search`) & tambah produk + BOM |
| `GET` / `PATCH` / `DELETE` | `/api/v1/sales/products/:id` | `SALES.view` / `edit` / `delete` | Detail, edit + sinkronisasi BOM, dan soft-delete produk |
| `GET` / `POST` | `/api/v1/sales/customers` | `SALES.view` / `SALES.create` | Daftar & tambah pelanggan B2B/B2C |
| `GET` / `PATCH` / `DELETE` | `/api/v1/sales/customers/:id` | `SALES.view` / `edit` / `delete` | Detail (+ riwayat order), edit, dan soft-delete pelanggan |
| `GET` / `POST` | `/api/v1/sales/orders` | `SALES.view` / `SALES.create` | Daftar order (filter kanal, status, tanggal, pelanggan, cari) & buat order B2B/B2C |
| `GET` | `/api/v1/sales/orders/:id` | `SALES.view` | Detail order lengkap (items, `status_logs`, `invoices`, `purchase_orders`) |
| `POST` | `/api/v1/sales/orders/:id/cancel` | `SALES.edit` | Batalkan order sebelum `Dikirim` (+ kembalikan stok B2C) |
| `GET` | `/api/v1/sales/dashboard` | `Owner` | Perbandingan omzet & jumlah transaksi B2B vs B2C (`?months=6`) |

---

### 7. Kebutuhan Non-Fungsional

- **Atomisitas & Concurrency:** Penomoran dokumen (`document_sequences`), pemotongan stok B2C, dan pembuatan invoice awal berjalan dalam satu `prisma.$transaction` untuk mencegah race condition maupun *overselling*.
- **Kemudahan Input Staf Baru:** Validasi form inline berbahasa Indonesia, auto-fill alamat pelanggan, dan pratinjau nominal DP 50% sebelum tombol simpan ditekan.

---

### 8. Kriteria Penerimaan (Acceptance Criteria)

1. Input PO B2B menerbitkan `ORD-YYYYMM-XXXX` berstatus `Menunggu_Pembayaran` sekaligus Invoice `DP_50` otomatis di Finance tanpa input ulang (UAT-01).
2. Input order tidak valid (penerima kosong atau qty ≤ 0) ditolak dengan pesan validasi inline Bahasa Indonesia (UAT-02).
3. Input order B2C melebihi `stock_online` ditolak dengan `409 Conflict` tanpa membuat stok negatif; order valid mengurangi stok secara atomik (UAT-05).
4. Pembatalan order B2C sebelum `Dikirim` mengubah status ke `Dibatalkan` dan mengembalikan `stock_online` tepat sebesar `qty` (UAT-06).
5. Tab Dasbor Penjualan dan `GET /api/v1/sales/dashboard` hanya dapat diakses oleh `Owner` (UAT-08, UAT-09).

---

### 9. Analisis Gap & Rekomendasi Sinkronisasi (DB ↔ API ↔ UI)

| Area | Kondisi UI Saat Ini | Kondisi DB / Backend Saat Ini | Rekomendasi Tindak Lanjut |
|---|---|---|---|
| **Integrasi Live API** | `app/sales/page.tsx` masih menggunakan `AppStoreProvider` dan `MONTHLY_SALES_COMPARISON` statis (termasuk angka hardcoded `"17 PO / 133 Online"` dan `"20,7%"`). | Seluruh endpoint `/api/v1/sales/**` dan hooks di `lib/api/hooks.ts` sudah tersedia. | Hubungkan seluruh tab `/sales` ke TanStack Query dan hitung kartu KPI Dasbor Penjualan secara dinamis dari respons `/api/v1/sales/dashboard`. |
| **Nonaktifkan Pelanggan di UI** | Tab Pelanggan baru menyediakan aksi *Edit Pelanggan*; tombol *Nonaktifkan Pelanggan* belum ada di menu aksi. | Endpoint `DELETE /api/v1/sales/customers/:id` (soft-delete `is_active = false`) sudah tersedia. | Tambahkan aksi *Nonaktifkan / Aktifkan Pelanggan* (terkunci `SALES.delete`) di `customerColumns` + kolom status `Aktif`/`Nonaktif`. |
| **Filter Tanggal & Pelanggan di UI** | Tab Pesanan baru menyediakan filter *Kanal* dan *Status* + pencarian teks. | Backend `GET /api/v1/sales/orders` sudah mendukung filter `date_from`, `date_to`, dan `customer_id`. | Tambahkan filter rentang tanggal di toolbar tabel Pesanan agar pencarian order bulanan lebih cepat. |
| **Ongkir Awal Order B2C** | Modal Buat Pesanan Baru selalu menset `shipping_cost = "0.00"` untuk B2B maupun B2C. | `computeOrderTotals` di backend mendukung `shipping_cost` awal untuk kanal `Online` (B2C) yang langsung masuk Invoice `FULL`. | Tambahkan input opsional *Ongkos Kirim* ketika kanal `Online (B2C)` dipilih di Modal Buat Pesanan Baru. |


---

## Modul 04 — Supply Chain Management (SCM)

### 1. Ringkasan & Tujuan Modul

Modul **Supply Chain Management (SCM)** menjembatani pesanan dari Sales dengan eksekusi produksi, pengadaan bahan baku ke supplier, logistik pengiriman, dan kesiapan stok etalase B2C UMKM Keloria. Modul ini menjaga **4 pilar kontrol operasional**:
1. **Papan Produksi & Logistik Berurutan (Kanban):** Mencegah lompat tahap produksi dan memblokir pengiriman (`Dikirim`) sebelum pelunasan diverifikasi Finance.
2. **Kalkulator Kebutuhan Bahan Baku (BOM by Order) & PO Supplier:** Menghitung total bahan baku dari pesanan B2B yang sudah `DP_Lunas`, membuat PO (`PO-YYYYMM-XXXX`), mencetak PDF PO, serta otomatis mencatat biaya `Pembelian Supplier` secara idempoten saat PO `Diterima`.
3. **Pengelolaan Stok Online & Alert Stock:** Memantau produk dengan `stock_online <= min_stock_threshold` dan mencatat penambahan stok hasil persiapan produksi.
4. **Master Bahan Baku & Supplier:** Mengelola katalog bahan baku beserta harga default dan daftar pemasok.

---

### 2. Pengguna Target & Hak Akses (RBAC)

| Role | Lihat Papan/BOM/Stok/Master (`SCM.view`) | Buat PO Supplier, Bahan, Supplier (`SCM.create`) | Pindah Status Order/PO & Tambah Stok (`SCM.edit`) | Nonaktifkan Bahan/Supplier (`SCM.delete`) |
|---|---|---|---|---|
| **Owner** | Ya | Ya | Ya | Ya |
| **Manager/SDM** | Ya | Ya | Ya | Tidak |
| **Pegawai** | Ya | Ya | Ya | Tidak |
| **Anak PKL** | Ya | Ya | Ya | Tidak |

---

### 3. Model Data & Skema Database (`prisma/schema.prisma`)

#### 3.1 Tabel `materials`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `material_id` | `Int` | PK, auto-increment | ID bahan baku |
| `material_name` | `VarChar(150)` | UNIQUE, NOT NULL | Nama bahan baku |
| `unit` | `VarChar(30)` | NOT NULL | Satuan (`kg`, `pcs`, `liter`, dll.) |
| `default_cost` | `Decimal(12,2)` | Default `0` | Harga referensi per satuan |
| `is_active` | `Boolean` | Default `true`, Indexed | Soft-delete |

#### 3.2 Tabel `product_bom`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `bom_id` | `Int` | PK, auto-increment | ID baris BOM |
| `product_id` | `Int` | FK → `products.product_id` (`Cascade`), Indexed | Produk jadi |
| `material_id` | `Int` | FK → `materials.material_id` (`Restrict`), Indexed | Bahan baku |
| `qty_per_unit` | `Decimal(12,4)` | NOT NULL | Kebutuhan bahan per 1 unit produk (presisi 4 desimal) |
| **Unique** | — | `UNIQUE(product_id, material_id)` | Satu material unik per produk |

#### 3.3 Tabel `suppliers`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `supplier_id` | `Int` | PK, auto-increment | ID supplier |
| `supplier_name` | `VarChar(150)` | UNIQUE, NOT NULL | Nama supplier |
| `contact_person` | `VarChar(120)` | Nullable | Nama PIC |
| `phone` | `VarChar(30)` | Nullable | Nomor telepon |
| `address` | `VarChar(500)` | Nullable | Alamat supplier |
| `is_active` | `Boolean` | Default `true`, Indexed | Soft-delete |

#### 3.4 Tabel `purchase_orders`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `po_id` | `Int` | PK, auto-increment | ID PO Supplier |
| `po_number` | `VarChar(30)` | UNIQUE, NOT NULL | Format otomatis `PO-YYYYMM-XXXX` |
| `order_id` | `Int` | FK → `orders.order_id` (`Restrict`), Indexed | Pesanan B2B pemicu pengadaan |
| `supplier_id` | `Int` | FK → `suppliers.supplier_id` (`Restrict`), Indexed | Supplier tujuan |
| `created_by` | `Int` | FK → `users.user_id` (`Restrict`) | Staf pembuat PO |
| `po_date` | `DateTime` | Default now, Indexed | Tanggal PO |
| `total_cost` | `Decimal(12,2)` | NOT NULL | Total biaya pembelian |
| `po_status` | `Enum(PoStatus)` | `Dipesan`, `Diterima`, `Selesai` (Default `Dipesan`), Indexed | Status pengadaan |

#### 3.5 Tabel `purchase_order_items`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `po_item_id` | `Int` | PK, auto-increment | ID item PO |
| `po_id` | `Int` | FK → `purchase_orders.po_id` (`Restrict`), Indexed | PO induk |
| `material_id` | `Int` | FK → `materials.material_id` (`Restrict`), Indexed | Bahan baku dipesan |
| `qty_ordered` | `Decimal(12,4)` | NOT NULL | Kuantitas dipesan |
| `unit` | `VarChar(30)` | NOT NULL | Satuan |
| `package_cost` | `Decimal(12,2)` | NOT NULL | Harga per satuan/kemasan |
| `subtotal_cost` | `Decimal(12,2)` | NOT NULL | `qty_ordered × package_cost` |

*(Tabel lintas modul yang diperbarui SCM: `orders`, `order_status_logs`, `products.stock_online`, `invoices`, `expenses`, dan `document_sequences`).*

---

### 4. Spesifikasi Tampilan UI & Interaksi (Current UI Audit)

Halaman utama: `/scm` (`app/scm/page.tsx`).

#### 4.1 Empat Tab Utama
1. **Tab 1 — Papan Produksi & Logistik (`kanban`):**
   - **Banner Antrean `DP_Lunas` (Kondisional):** Menampilkan kartu pesanan B2B yang DP 50%-nya telah diverifikasi (dapat di-*drag* ke kolom `Produksi` atau klik **Mulai Produksi →**).
   - **Papan Kanban 5 Kolom:** `Produksi` | `Packing` | `Karantina` | `Siap_Kirim` | `Dikirim`.
   - **Interaksi Drag & Drop + Tombol:**
     - Highlight kolom hijau untuk target valid berikutnya, merah untuk transisi tidak valid (lompat/mundur tahap atau `Dikirim` sebelum pelunasan lunas).
     - Setiap kartu menampilkan nomor order, badge B2B/B2C, nama pelanggan, ringkasan SKU×qty, nomor karantina & resi (bila ada), peringatan kuning jika `Siap_Kirim` belum lunas, dan tombol **Tahap Berikutnya** / **Selesaikan Order** (jika `SCM.edit`).
   - **Modal Input Logistik Transisi:** Otomatis terbuka saat berpindah ke:
     - `Karantina`: input opsional *Nomor Dokumen Karantina* + catatan tahap.
     - `Siap_Kirim`: input wajib *Ongkos Kirim (Rp)* + catatan tahap (dengan keterangan bahwa Invoice Pelunasan B2B terbit otomatis).
     - `Dikirim`: input wajib *Nomor Resi Pengiriman* + catatan tahap.
2. **Tab 2 — Kalkulator BOM & PO Supplier (`bom`):**
   - Dropdown pilih **Order B2B** & **Supplier Tujuan PO**.
   - Tabel hasil kalkulasi kebutuhan bahan baku dengan **Qty Dipesan (Editable)** dan **Harga/Satuan (Editable)** serta **Subtotal** otomatis, lalu tombol **Buat PO ke Supplier** (jika `SCM.create`).
   - `DataTable` daftar **Purchase Orders**: No. PO & ref order, Supplier & tanggal, Total Biaya, Status PO (`Dipesan` / `Diterima` / `Selesai`), serta Aksi (*Tandai Diterima*, *Tandai Selesai*, *Unduh PDF PO*).
3. **Tab 3 — Stok Online & Alert (`stock`):**
   - Label tab menampilkan jumlah alert secara dinamis (`Stok Online & Alert (N)`).
   - **Kolom Kiri (2/3):** Daftar seluruh produk beserta `stock_online`, `min_stock_threshold`, dan tag merah **Alert Stock** jika `stock_online <= min_stock_threshold`; diikuti panel **Riwayat Persiapan Produk Terbaru**.
   - **Kolom Kanan (1/3):** Form **Persiapan Produk (Tambah Stok Online)** — pilih produk, input *Jumlah Produksi*, *Tanggal Produksi*, *Catatan*, dan tombol **Simpan Tambahan Stok** (aktif jika `SCM.edit`).
4. **Tab 4 — Bahan Baku & Supplier (`master`):**
   - Grid 2 kolom: **Daftar Bahan Baku** (+ tombol **+ Tambah Bahan** & modal) dan **Daftar Supplier** (+ tombol **+ Tambah Supplier** & modal).

---

### 5. Kebutuhan Fungsional & Aturan Bisnis

| ID | Kebutuhan Fungsional | Aturan Bisnis & Guard |
|---|---|---|
| `FR-SCM-01` | Alur Transisi Status Berurutan | Tidak boleh melompat atau mundur tahap:<br>- **B2B (`PO_Besar`):** `DP_Lunas → Produksi → Packing → Karantina → Siap_Kirim → Dikirim → Selesai` (tidak boleh masuk `Produksi` dari `Menunggu_Pembayaran`).<br>- **B2C (`Online`):** `Menunggu_Pembayaran → Packing → Siap_Kirim → Dikirim → Selesai`.<br>Setiap transisi wajib dicatat ke `order_status_logs`. |
| `FR-SCM-02` | Terbit Otomatis Invoice Pelunasan | Saat order **B2B** berpindah ke `Siap_Kirim` dengan input `shipping_cost`, sistem otomatis menerbitkan 1 Invoice tipe `PELUNASAN` (idempoten) senilai `(total_amount - total_dp_50) + shipping_cost`. |
| `FR-SCM-03` | Guard Pembayaran Sebelum Pengiriman | Transisi menuju status `Dikirim` **wajib diblokir (`400 Bad Request`)** dengan pesan *"Pelunasan belum terverifikasi"* apabila Invoice `PELUNASAN` (B2B) atau `FULL` (B2C) belum berstatus `Lunas`. |
| `FR-SCM-04` | Kalkulator BOM by Order | Hanya berlaku untuk order `PO_Besar` yang DP 50%-nya sudah terverifikasi (bukan `Menunggu_Pembayaran` atau `Dibatalkan`). Formula: `total_qty[material] = Σ (order_item.qty × product_bom.qty_per_unit)`, dibulatkan 4 desimal, disertai `estimated_subtotal = total_qty × default_cost`. |
| `FR-SCM-05` | Pembuatan & Siklus PO Supplier | Generate nomor atomik `PO-YYYYMM-XXXX`, simpan `purchase_orders` (`Dipesan`) + `purchase_order_items`. Transisi status ketat satu arah: `Dipesan → Diterima → Selesai`. Mendukung cetak/unduh PDF PO resmi. |
| `FR-SCM-06` | Otomatisasi Biaya Supplier Idempoten | Saat PO Supplier berpindah ke status `Diterima`, sistem otomatis membuat **tepat 1 baris** di tabel `expenses` dengan kategori `Pembelian_Supplier`, nominal `po.total_cost`, dan `po_id` unik (anti duplikasi di level database maupun transaksi). |
| `FR-SCM-07` | Alert Stock & Persiapan Produk | Produk aktif dengan `stock_online <= min_stock_threshold` masuk daftar `stock-alerts`. Aksi *Persiapan Produk* menambah `products.stock_online` secara atomik (`increment: qty`). |
| `FR-SCM-08` | Master Bahan Baku & Supplier | Mendukung tambah, ubah, dan soft-delete (`is_active = false`) untuk `materials` dan `suppliers` dengan validasi nama unik. |

---

### 6. Kontrak API (Backend Endpoints)

| Method | Endpoint | Guard | Keterangan |
|---|---|---|---|
| `GET` / `POST` | `/api/v1/scm/materials` | `SCM.view` / `SCM.create` | Daftar & tambah bahan baku |
| `PATCH` / `DELETE` | `/api/v1/scm/materials/:id` | `SCM.edit` / `SCM.delete` | Edit & soft-delete bahan baku |
| `GET` / `POST` | `/api/v1/scm/suppliers` | `SCM.view` / `SCM.create` | Daftar & tambah supplier |
| `PATCH` / `DELETE` | `/api/v1/scm/suppliers/:id` | `SCM.edit` / `SCM.delete` | Edit & soft-delete supplier |
| `GET` | `/api/v1/scm/orders/:id/bom` | `SCM.view` | Kalkulasi kebutuhan bahan baku per order B2B (`DP_Lunas`+) |
| `PATCH` | `/api/v1/scm/orders/:id/status` | `SCM.edit` | Transisi status order berurutan + input karantina/ongkir/resi + guard pelunasan |
| `GET` / `POST` | `/api/v1/scm/purchase-orders` | `SCM.view` / `SCM.create` | Daftar & buat PO Supplier (`PO-YYYYMM-XXXX`) |
| `PATCH` | `/api/v1/scm/purchase-orders/:id/status` | `SCM.edit` | Transisi `Dipesan → Diterima → Selesai` (+ auto-expense saat `Diterima`) |
| `GET` | `/api/v1/scm/purchase-orders/:id/pdf` | `SCM.view` | Unduh PDF PO Supplier resmi |
| `GET` | `/api/v1/scm/stock-alerts` | `SCM.view` | Daftar produk dengan `stock_online <= min_stock_threshold` |
| `POST` | `/api/v1/scm/stock-preparation` | `SCM.edit` | Tambah `stock_online` hasil persiapan produk |

---

### 7. Kebutuhan Non-Fungsional

- **Idempotensi:** Unique constraint `expenses.po_id` memastikan perubahan status PO menjadi `Diterima` tidak pernah menimbulkan pencatatan biaya ganda.
- **Presisi Kuantitas BOM:** Menggunakan `Decimal(12, 4)` agar komposisi gram/ml/kg pecahan (mis. `0.0250 kg`) tidak kehilangan akurasi.

---

### 8. Kriteria Penerimaan (Acceptance Criteria)

1. Lompat tahap pada order (mis. `DP_Lunas → Packing`) ditolak (`400 Bad Request`) baik di API maupun drag-and-drop Kanban (UAT-03).
2. Memajukan order B2B ke `Siap_Kirim` dengan ongkir otomatis menerbitkan Invoice `PELUNASAN`; percobaan pindah ke `Dikirim` sebelum pelunasan `Lunas` ditolak dengan pesan *"Pelunasan belum terverifikasi"* (UAT-04).
3. Mengubah status PO Supplier menjadi `Diterima` membuat tepat 1 baris `expenses` kategori `Pembelian Supplier`, dan mengubahnya lagi menjadi `Selesai` tidak menduplikasi biaya (UAT-11).
4. Kalkulator BOM menghitung `Σ(qty × qty_per_unit)` secara akurat hanya untuk order B2B yang DP 50%-nya telah diverifikasi (UAT-03).

---

### 9. Analisis Gap & Rekomendasi Sinkronisasi (DB ↔ API ↔ UI)

| Area | Kondisi UI Saat Ini | Kondisi DB / Backend Saat Ini | Rekomendasi Tindak Lanjut |
|---|---|---|---|
| **Integrasi Live API & PDF PO** | `app/scm/page.tsx` masih memakai `AppStoreProvider`; tombol *Unduh PDF PO* baru menampilkan toast info. | Seluruh endpoint `/api/v1/scm/**` termasuk generator PDF (`lib/pdf/purchase-order.ts`) sudah tersedia. | Hubungkan tab Kanban, BOM, PO, Stok, dan Master ke API live dan arahkan tombol *Unduh PDF PO* ke `/api/v1/scm/purchase-orders/:id/pdf`. |
| **Filter Dropdown Order di Kalkulator BOM** | Dropdown order di tab BOM menampilkan semua order `PO Besar` (termasuk `Menunggu_Pembayaran`), padahal label & aturan menyatakan khusus `DP Lunas`+. | Backend `calculateOrderBomService` menolak order berstatus `Menunggu_Pembayaran` atau `Dibatalkan` (`400`). | Saring dropdown BOM di UI hanya untuk order B2B yang DP-nya sudah terverifikasi (`DP_Lunas` ke atas, bukan `Menunggu_Pembayaran`/`Dibatalkan`). |
| **Edit & Nonaktifkan Bahan Baku / Supplier** | Tab *Bahan Baku & Supplier* baru menyediakan aksi *Tambah*; belum ada aksi *Edit* dan *Nonaktifkan*. | Backend sudah memiliki `PATCH/DELETE /api/v1/scm/materials/:id` dan `PATCH/DELETE /api/v1/scm/suppliers/:id`. | Tambahkan `ActionMenu` (Edit & Nonaktifkan sesuai `SCM.edit`/`SCM.delete`) pada daftar Bahan Baku dan Supplier. |
| **Persistensi Riwayat Persiapan Produk** | UI menampilkan panel `Riwayat Persiapan Produk Terbaru` (`prepHistory`) dari state lokal yang hilang saat refresh. | `POST /api/v1/scm/stock-preparation` hanya menambah `products.stock_online` tanpa tabel log mutasi stok (`stock_movements`). | Pertimbangkan menambah tabel `stock_movements` (opsional fase berikutnya) bila UMKM Keloria butuh audit riwayat tambah/kurang stok persisten. |


---

## Modul 05 — Finance & Accounting + Laporan Keuangan

### 1. Ringkasan & Tujuan Modul

Modul **Finance & Accounting** mengelola pencatatan keuangan operasional dan pelaporan UMKM Keloria secara terintegrasi dengan Sales, SCM, dan HR. Cakupannya meliputi:
1. **Manajemen Invoice & Verifikasi Pembayaran:** Mengelola seluruh invoice yang terbit otomatis (`DP_50`, `PELUNASAN`, `FULL`), unduh PDF Invoice resmi, verifikasi pembayaran disertai unggah bukti transfer aman, dan sinkronisasi status order.
2. **Pencatatan Biaya (Expenses):** Mencatat pengeluaran operasional manual sekaligus menampung biaya `Pembelian Supplier` otomatis dari penerimaan PO SCM.
3. **Arus Kas & Piutang:** Memantau kas masuk terverifikasi, total kas keluar (biaya + payroll), serta daftar piutang belum lunas beserta umur tagihan.
4. **Laporan Keuangan Bulanan & Ekspor:** Rekap kas masuk, kas keluar, saldo piutang, laba/rugi bersih, rincian transaksi, serta ekspor dokumen **PDF** dan **Excel (`.xlsx`)**.

---

### 2. Pengguna Target & Hak Akses (RBAC)

| Role | Lihat Invoice/Biaya/Arus Kas (`FINANCE.view`) | Catat Biaya (`FINANCE.create`) | Verifikasi Pembayaran & Edit Biaya (`FINANCE.edit`) | Hapus Biaya (`FINANCE.delete`) | Laporan Bulanan & Ekspor PDF/Excel |
|---|---|---|---|---|---|
| **Owner** | Ya | Ya | Ya | Ya | **Ya** |
| **Manager/SDM** | Ya | Ya | Ya | Tidak | **Gap:** UI Ya / API `Owner`-only *(lihat §9)* |
| **Pegawai** | Ya | Ya | Ya | Tidak | 403 Forbidden |
| **Anak PKL** | **Gap:** Seed Ya (View-Only) / UI Tidak | Tidak | **Ditolak (403)** | Tidak | 403 Forbidden |

---

### 3. Model Data & Skema Database (`prisma/schema.prisma`)

#### 3.1 Tabel `invoices`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `invoice_id` | `Int` | PK, auto-increment | ID invoice |
| `invoice_number` | `VarChar(30)` | UNIQUE, NOT NULL | Format otomatis `INV-YYYYMM-XXXX` |
| `order_id` | `Int` | FK → `orders.order_id` (`Restrict`), Indexed | Order terkait |
| `invoice_type` | `Enum(InvoiceType)` | `DP_50`, `PELUNASAN`, `FULL`, Indexed | Jenis tagihan |
| `issued_date` | `DateTime` | Default now, Indexed | Tanggal terbit |
| `total_billed` | `Decimal(12,2)` | NOT NULL | Nominal total ditagihkan |
| `shipping_cost_billed` | `Decimal(12,2)` | Default `0` | Komponen ongkir pada invoice |
| `payment_status` | `Enum(PaymentStatus)` | `Belum_Bayar`, `DP_Terbayar`, `Lunas` (Default `Belum_Bayar`), Indexed | Status pelunasan |

#### 3.2 Tabel `invoice_payments`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `payment_id` | `Int` | PK, auto-increment | ID pembayaran |
| `invoice_id` | `Int` | FK → `invoices.invoice_id` (`Restrict`), Indexed | Invoice yang dibayar |
| `verified_by` | `Int` | FK → `users.user_id` (`Restrict`), Indexed | Staf yang memverifikasi |
| `payment_date` | `DateTime` | Default now, Indexed | Tanggal pembayaran |
| `term_type` | `Enum(PaymentTermType)` | `DP 50%`, `Pelunasan`, `Bayar Penuh` | Termin pembayaran |
| `amount_paid` | `Decimal(12,2)` | NOT NULL | Nominal diverifikasi |
| `payment_method` | `VarChar(60)` | Nullable | Metode (`Transfer BCA`, `Transfer Mandiri`, `QRIS`, `Tunai`, dll.) |
| `proof_file_path` | `VarChar(255)` | Nullable | Path internal berkas bukti bayar (di luar `public/`) |
| `proof_note` | `VarChar(500)` | Nullable | Catatan mutasi / verifikasi |

#### 3.3 Tabel `expenses`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `expense_id` | `Int` | PK, auto-increment | ID biaya |
| `po_id` | `Int` | UNIQUE, Nullable, FK → `purchase_orders.po_id` (`Restrict`) | Referensi PO Supplier (jaminan idempoten) |
| `recorded_by` | `Int` | FK → `users.user_id` (`Restrict`), Indexed | Pencatat biaya |
| `expense_date` | `DateTime` | Default now, Indexed | Tanggal biaya |
| `category` | `Enum(ExpenseCategory)` | `Pembelian Supplier`, `Ongkir`, `Kemasan`, `Operasional`, `Lain`, Indexed | Kategori pengeluaran |
| `description` | `VarChar(500)` | NOT NULL | Deskripsi biaya |
| `amount` | `Decimal(12,2)` | NOT NULL | Nominal biaya |

*(Laporan Keuangan & Arus Kas juga membaca `payrolls.net_amount` dari Modul 06 HR).*

---

### 4. Spesifikasi Tampilan UI & Interaksi (Current UI Audit)

Halaman utama: `/finance` (`app/finance/page.tsx`).

#### 4.1 Guard, Banner, & CTA
- Jika `!can("FINANCE", "view")`, menampilkan layar `Akses Ditolak (403)`.
- Jika punya `FINANCE.view` tanpa `FINANCE.edit`, menampilkan banner kuning **Mode Lihat Saja (View-Only)**.
- Tombol CTA header: **+ Catat Biaya** (tampil bila `FINANCE.create`).

#### 4.2 Empat Tab Utama
1. **Tab 1 — Invoice & Verifikasi (`invoices`):**
   - `DataTable` dengan pencarian (`invoice_number`, `order_number`, `customer_name`).
   - Kolom: No. Invoice & ref Order, Pelanggan & Jenis (`Tagihan DP 50%` / `Pelunasan + Ongkir` / `Bayar Penuh (B2C)`), Tanggal Terbit, Total Tagihan, Status (`Belum Bayar` / `DP Terbayar` / `Lunas`), Aksi (*Verifikasi Pembayaran* jika `Belum_Bayar` & punya `FINANCE.edit`, serta *Unduh PDF Invoice*).
2. **Tab 2 — Biaya / Expenses (`expenses`):**
   - `DataTable` dengan pencarian (`description`, `category`, `po_number`).
   - Kolom: Tanggal, Kategori (badge), Keterangan (+ ref `PO-YYYYMM-XXXX` bila otomatis dari SCM), Dicatat Oleh, Nominal (warna merah).
3. **Tab 3 — Arus Kas & Piutang (`cashflow`):**
   - 3 kartu ringkasan: **Kas Masuk Terverifikasi**, **Total Kas Keluar (Biaya + Payroll)**, **Total Piutang Belum Lunas**.
   - Daftar **Piutang Aktif** (invoice dengan `payment_status !== "Lunas"`) beserta tanggal terbit, jenis, sisa tagihan, dan badge status.
4. **Tab 4 — Laporan Bulanan (`report`):**
   - Pemilih bulan (`<input type="month">`, format `YYYY-MM`) + tombol **Unduh PDF** dan **Unduh Excel (.xlsx)**.
   - 4 kartu ringkasan periode: **Kas Masuk**, **Kas Keluar** (rincian Biaya + Payroll), **Saldo Piutang Berjalan**, dan **Laba / Rugi Bersih**.
   - Tabel **Rincian Transaksi Periode `YYYY-MM`** (menggabungkan Kas Masuk, Biaya, dan Payroll diurutkan terbaru: Tanggal, Jenis, Referensi, Keterangan, Nominal `+`/`-`).

#### 4.3 Daftar Modal Interaktif
1. **Modal Verifikasi Pembayaran:**
   - Menampilkan ringkasan pelanggan & nominal tagihan, dropdown *Metode Pembayaran* (`Transfer BCA`, `Transfer Mandiri`, `QRIS`, `Tunai`), area unggah bukti bayar (`.jpg/.jpeg/.png/.pdf`, maks 2 MB dengan validasi client inline), dan input *Catatan Verifikasi*.
2. **Modal Catat Biaya Operasional:**
   - Dropdown *Kategori Biaya* (5 kategori enum), *Deskripsi*, dan *Nominal (Rp)* (min. 1.000).

---

### 5. Kebutuhan Fungsional & Aturan Bisnis

| ID | Kebutuhan Fungsional | Aturan Bisnis & Formula |
|---|---|---|
| `FR-FIN-01` | Verifikasi Pembayaran & Guard Nominal | Nominal `amount_paid` wajib `> 0` dan tidak boleh melebihi `remaining_amount` (`total_billed - already_paid`). Mendukung pembayaran penuh maupun parsial hingga lunas. |
| `FR-FIN-02` | Transisi Otomatis Status Invoice & Order | Saat total bayar memenuhi `total_billed`:<br>- `DP_50` → invoice `DP_Terbayar`, order `Menunggu_Pembayaran → DP_Lunas` (membuka Kalkulator BOM & Produksi di SCM) + catat `order_status_logs`.<br>- `PELUNASAN` → invoice `Lunas` (membuka guard status `Dikirim` di SCM).<br>- `FULL` (B2C) → invoice `Lunas`, order `Menunggu_Pembayaran → Packing` otomatis. |
| `FR-FIN-03` | Unggah & Unduh Bukti Bayar Aman | File bukti transfer divalidasi ekstensi & MIME (`.jpg`, `.jpeg`, `.png`, `.pdf`) dan ukuran maksimal **2 MB**. Disimpan di luar folder `public/` dengan nama file acak (`UPLOAD_DIR`) dan hanya dapat diunduh lewat endpoint terautentikasi (`FINANCE.view`). |
| `FR-FIN-04` | Cetak PDF Invoice Resmi | Menghasilkan dokumen PDF invoice resmi UMKM Keloria lengkap dengan nomor invoice, detail pelanggan, rincian item order, ongkir, status bayar, dan riwayat pembayaran. |
| `FR-FIN-05` | Pencatatan & Manajemen Biaya | Staf berwenang (`FINANCE.create`/`edit`/`delete`) dapat mencatat, mengubah, dan menghapus biaya manual. Biaya dengan `po_id` berasal otomatis dari penerimaan PO SCM. |
| `FR-FIN-06` | Ringkasan Arus Kas & Umur Piutang | Menghitung total kas masuk, kas keluar (biaya + payroll), saldo kas bersih, serta daftar piutang belum lunas beserta umur tagihan (hari sejak `issued_date`). |
| `FR-FIN-07` | Laporan Keuangan Bulanan & Ekspor | Untuk periode `month=YYYY-MM`:<br>- `kas_masuk = Σ invoice_payments.amount_paid`<br>- `kas_keluar = Σ expenses.amount + Σ payrolls.net_amount`<br>- `piutang = Σ(total_billed - paid)` pada invoice belum lunas<br>- `laba_rugi_bersih = kas_masuk - kas_keluar`<br>Tersedia dalam format `json`, `pdf`, dan `excel` (`.xlsx`). |

---

### 6. Kontrak API (Backend Endpoints)

| Method | Endpoint | Guard | Keterangan |
|---|---|---|---|
| `GET` | `/api/v1/finance/invoices` | `FINANCE.view` | Daftar invoice (filter `payment_status`, `invoice_type`, `order_id`, `search`) + `amount_paid` & `remaining_amount` |
| `GET` | `/api/v1/finance/invoices/:id/pdf` | `FINANCE.view` | Unduh PDF Invoice resmi UMKM Keloria |
| `POST` | `/api/v1/finance/invoices/:id/verify` | `FINANCE.edit` | Verifikasi pembayaran (`multipart/form-data` untuk `proof_file` ≤ 2 MB atau JSON); Anak PKL **403** |
| `GET` | `/api/v1/finance/payments/:id/proof` | `FINANCE.view` | Unduh file bukti bayar secara terautentikasi |
| `GET` / `POST` | `/api/v1/finance/expenses` | `FINANCE.view` / `FINANCE.create` | Daftar & catat biaya operasional |
| `PATCH` / `DELETE` | `/api/v1/finance/expenses/:id` | `FINANCE.edit` / `FINANCE.delete` | Edit & hapus biaya |
| `GET` | `/api/v1/finance/cashflow` | `FINANCE.view` | Ringkasan arus kas & daftar piutang beserta umur tagihan (hari) |
| `GET` | `/api/v1/reports/financial` | `Owner` *(backend)* | Laporan bulanan `?month=YYYY-MM&format=json\|pdf\|excel` |

---

### 7. Kebutuhan Non-Fungsional & Keamanan

- **Keamanan File Upload:** Menolak file ilegal (`.exe`, `.sh`, dsb.) maupun ukuran `> 2 MB` dengan HTTP `400 Bad Request`; file tidak pernah diekspos secara publik via URL statis.
- **Akurasi Aritmetika Uang:** Seluruh penjumlahan/pengurangan di backend menggunakan utilitas presisi tetap (`lib/money.ts`) dengan `Decimal(12, 2)`.

---

### 8. Kriteria Penerimaan (Acceptance Criteria)

1. Verifikasi Invoice `DP_50` oleh `pegawai`/`manager`/`owner` mengubah invoice menjadi `DP_Terbayar` dan order menjadi `DP_Lunas` (UAT-03).
2. `Anak PKL` menerima `403 Forbidden` saat mencoba memanggil `POST /api/v1/finance/invoices/:id/verify` (UAT-09).
3. Unggah berkas `.exe` atau `.png` > 2 MB ditolak dengan `400 Bad Request` (UAT-10).
4. Laporan bulanan `GET /api/v1/reports/financial?month=YYYY-MM&format=pdf|excel` mengembalikan berkas PDF dan `.xlsx` valid sesuai rumus `kas_masuk`, `kas_keluar`, `piutang`, dan `laba_rugi_bersih` (UAT-07).

---

### 9. Analisis Gap & Rekomendasi Sinkronisasi (DB ↔ API ↔ UI)

| Area | Kondisi UI Saat Ini | Kondisi DB / Backend Saat Ini | Rekomendasi Tindak Lanjut |
|---|---|---|---|
| **Akses Laporan Bulanan untuk `Manager/SDM`** | Tab *Laporan Bulanan* di `app/finance/page.tsx` memakai guard `isManagerOrOwner` (terbuka untuk Owner & Manager/SDM). | `app/api/v1/reports/financial/route.ts` memasang hard guard `{ roles: ["Owner"] }` (Manager/SDM mendapat 403). | Konfirmasi ke Owner apakah Laporan Bulanan khusus `Owner` (sesuai UAT-07 & UAT-09) atau juga boleh untuk `Manager/SDM`, lalu samakan UI & API. |
| **Integrasi Live API & Unduhan File** | `app/finance/page.tsx` memakai `AppStoreProvider`; tombol *Unduh PDF Invoice*, *Unduh PDF Laporan*, dan *Unduh Excel* baru menampilkan toast info; belum ada tombol lihat/unduh bukti bayar. | Seluruh endpoint Finance, PDFKit (`invoice.ts`, `financial-report.ts`), ExcelJS (`financial-report.ts`), dan `/payments/:id/proof` sudah tersedia. | Sambungkan seluruh tab ke TanStack Query, kirim verifikasi via `FormData` (`multipart/form-data`), aktifkan unduhan PDF/Excel langsung, dan tampilkan tautan lihat bukti bayar. |
| **Edit/Hapus Biaya & Pembayaran Parsial di UI** | Tab Biaya belum memiliki menu Edit/Hapus; Modal Verifikasi selalu melunasi 100% `total_billed` tanpa input nominal parsial. | Backend mendukung `PATCH/DELETE /api/v1/finance/expenses/:id` dan pembayaran bertahap (`amount_paid <= remaining`). | Tambahkan aksi Edit/Hapus pada tabel Biaya (sesuai `FINANCE.edit`/`delete`) dan input nominal `amount_paid` (default = sisa tagihan) pada Modal Verifikasi. |
| **Kolom Umur Piutang & Filter Tanggal** | Daftar piutang di UI belum menampilkan umur tagihan (hari); tabel Invoice & Biaya belum punya filter status/kategori/tanggal. | Backend sudah menghitung umur piutang di `/cashflow` dan mendukung filter query di `/invoices` & `/expenses`. | Tampilkan badge umur piutang (hari) di tab Arus Kas dan tambahkan filter status invoice serta kategori biaya di UI. |


---

## Modul 06 — Human Resources (HR & Penggajian)

### 1. Ringkasan & Tujuan Modul

Modul **Human Resources (HR)** mengelola data kepegawaian tim UMKM Keloria (pegawai tetap maupun peserta magang/PKL) serta pencatatan penggajian (`Gaji Bulanan`, `Upah Mingguan`, dan `Kasbon`) dengan kalkulasi bersih otomatis (`net_amount = gross_amount - kasbon_deduction`). Modul ini menerapkan **isolasi kerahasiaan data gaji** agar informasi kompensasi terlindungi dan otomatis terhubung ke perhitungan kas keluar pada Laporan Keuangan Bulanan.

---

### 2. Pengguna Target & Hak Akses (RBAC)

| Role | Lihat Daftar Pekerja (`HR.view`) | Tambah Pekerja (`HR.create`) | Edit Data Pekerja (`HR.edit`) | Lihat/Edit `base_salary` | Kelola Payroll & Kasbon |
|---|---|---|---|---|---|
| **Owner** | Ya (penuh) | Ya (semua 4 role) | Ya (semua field) | **Ya** | **Ya** (lihat, input, hapus) |
| **Manager/SDM** | Ya | Delegasi terbatas (`Pegawai` & `Anak PKL` saja) | Field non-sensitif (`full_name`, `phone`, `employment_type`, `pay_scheme`) | **Gap:** UI Ya / API **Disembunyikan** *(lihat §9)* | **Gap:** UI Ya / API **403 Owner-only** *(lihat §9)* |
| **Pegawai** | **403 Forbidden** | 403 | 403 | 403 | 403 |
| **Anak PKL** | **403 Forbidden** | 403 | 403 | 403 | 403 |

---

### 3. Model Data & Skema Database (`prisma/schema.prisma`)

#### 3.1 Entitas Pekerja pada Tabel `users`
Di `prisma/schema.prisma`, data pekerja disatukan dalam tabel `users` (tidak terpisah ke tabel `employees` seperti skema awal `kelo_erp_schema.sql`):
- Kolom SDM utama: `user_id`, `role_id`, `full_name`, `phone`, `employment_type` (`Tetap` | `PKL`), `pay_scheme` (`Bulanan` | `Mingguan`), `base_salary` (`Decimal(12,2)`), `status` (`Aktif` | `Nonaktif`).

#### 3.2 Tabel `payrolls`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `payroll_id` | `Int` | PK, auto-increment | ID transaksi penggajian |
| `user_id` | `Int` | FK → `users.user_id` (`Restrict`), Indexed | Pekerja penerima gaji/upah/kasbon |
| `recorded_by` | `Int` | FK → `users.user_id` (`Restrict`), Indexed | Pencatat payroll |
| `payment_date` | `DateTime` | NOT NULL, Indexed | Tanggal pembayaran |
| `payment_type` | `Enum(PayrollPaymentType)` | `Gaji Bulanan`, `Upah Mingguan`, `Kasbon` | Jenis pembayaran |
| `gross_amount` | `Decimal(12,2)` | NOT NULL | Nominal bruto (`> 0`) |
| `kasbon_deduction` | `Decimal(12,2)` | Default `0` | Potongan kasbon (`0 <= kasbon <= gross`) |
| `net_amount` | `Decimal(12,2)` | NOT NULL | `gross_amount - kasbon_deduction` |
| `period_label` | `VarChar(60)` | Nullable, Indexed | Label periode (contoh: `Nov 2026`, `Minggu 2 Nov 2026`) |
| `notes` | `VarChar(500)` | Nullable | Catatan tambahan |
| `created_at` | `DateTime` | Default now | Timestamp pencatatan |

---

### 4. Spesifikasi Tampilan UI & Interaksi (Current UI Audit)

Halaman utama: `/hr` (`app/hr/page.tsx`) + modal bersama `components/ui/EmployeeFormModal.tsx`.

#### 4.1 Guard & CTA
- Jika `!can("HR", "view")`, menampilkan layar `Akses Ditolak (403)` (*"Modul Human Resources tidak tersedia untuk role Pegawai maupun Anak PKL."*).
- Tombol CTA header: **+ Tambah Pegawai / Pengguna** (Owner) atau **+ Tambah Pegawai / PKL** (non-Owner dengan `HR.create`).

#### 4.2 Dua Tab Utama
1. **Tab 1 — Data Pegawai & PKL (`employees`):**
   - `DataTable` dengan pencarian (`full_name`, `role_name`, `employment_type`).
   - Kolom: Nama Pekerja & Telepon, Role, Status & Skema (`employment_type` & `pay_scheme`), Masa Kerja (`Mulai: start_date`, `Selesai: end_date` bila ada), Gaji Pokok (tampil nominal atau badge gembok `Disembunyikan`), Status (`Aktif`/`Nonaktif`), Aksi (*Edit Data Pekerja* bila `HR.edit`).
2. **Tab 2 — Penggajian & Kasbon (`payroll`):**
   - **Panel Kiri (1/3) — Form Input Penggajian / Kasbon:**
     - Dropdown *Pekerja* (memilih pekerja otomatis mengisi *Bruto* dari `base_salary`), *Jenis Pembayaran* (`Gaji Bulanan`, `Upah Mingguan`, `Kasbon`), *Bruto (Rp)*, *Potongan Kasbon*, *Label Periode*, *Catatan*, kotak pratinjau **Net Dibayarkan** real-time, dan tombol **Simpan Penggajian**.
   - **Panel Kanan (2/3) — Ringkasan & Riwayat Penggajian:**
     - 3 kartu ringkasan dinamis sesuai filter aktif: **Total Bruto**, **Total Potongan Kasbon**, **Total Net Dibayarkan**.
     - `DataTable` riwayat payroll dengan pencarian + filter **Pekerja** dan **Periode**.
     - Kolom: Tanggal, Pekerja & Periode, Jenis, Bruto, Potongan Kasbon, Net Diterima.

#### 4.3 Modal Tambah / Edit Pekerja (`EmployeeFormModal.tsx`)
- Field: Nama Lengkap, Telepon, Username & Kata Sandi Awal (mode `create`, min 8 karakter + toggle lihat sandi), Role Akses (Owner: 4 role; Manager: dibatasi `Pegawai` & `Anak PKL`), Status Kerja (`Tetap`/`PKL`, otomatis terkunci ke `PKL` saat role = `Anak PKL`), Skema Upah (`Bulanan`/`Mingguan`), Tanggal Mulai Kerja, Tanggal Selesai (opsional untuk kontrak/magang), serta Gaji Pokok (kondisional).

---

### 5. Kebutuhan Fungsional & Aturan Bisnis

| ID | Kebutuhan Fungsional | Aturan Bisnis & Validasi |
|---|---|---|
| `FR-HR-01` | Isolasi Akses Modul HR | Role `Pegawai` dan `Anak PKL` dilarang mengakses seluruh endpoint dan tampilan HR (`403 Forbidden`). |
| `FR-HR-02` | Delegasi Terbatas Penambahan Pekerja | `Owner` boleh membuat akun untuk semua 4 role dan menetapkan `base_salary`. `Manager/SDM` hanya boleh menambahkan role `Pegawai` atau `Anak PKL` (menolak `Owner`/`Manager/SDM` dengan `403`), dan di backend `base_salary` otomatis diset `"0.00"`. Role `Anak PKL` wajib `employment_type = PKL`. |
| `FR-HR-03` | Masking Gaji Pokok (`base_salary`) | Pada `GET /api/v1/hr/employees`, fungsi `sanitizeEmployeeForRole` secara otomatis menghapus field `base_salary` bagi pengguna non-Owner. |
| `FR-HR-04` | Edit Data Pekerja Non-Sensitif | `PATCH /api/v1/hr/employees/:id` (`HR.edit`) hanya memperbarui `full_name`, `phone`, `employment_type`, `pay_scheme` (dan tidak membocorkan `password_hash`). |
| `FR-HR-05` | Kalkulasi Payroll & Validasi Kasbon | `gross_amount > 0`, `kasbon_deduction >= 0`, dan `kasbon_deduction <= gross_amount`. Sistem menghitung `net_amount = gross_amount - kasbon_deduction` secara presisi di server (tidak mengandalkan kalkulasi client). |
| `FR-HR-06` | Riwayat, Filter & Penghapusan Payroll | Mendukung filter berdasarkan pekerja (`user_id`), periode (`period_label`), rentang tanggal, jenis pembayaran, serta rekap total (`gross`, `kasbon`, `net`) dan penghapusan catatan payroll yang keliru input. |
| `FR-HR-07` | Integrasi ke Laporan Keuangan | Total `payrolls.net_amount` pada bulan berjalan otomatis dihitung sebagai komponen `kas_keluar` di Modul 05 Finance & Accounting. |

---

### 6. Kontrak API (Backend Endpoints)

| Method | Endpoint | Guard | Keterangan |
|---|---|---|---|
| `GET` | `/api/v1/hr/employees` | `HR.view` | Daftar pekerja (`base_salary` disembunyikan otomatis bagi non-Owner; Pegawai & Anak PKL **403**) |
| `POST` | `/api/v1/hr/employees` | `Owner`, `Manager/SDM` | Tambah pekerja baru (delegasi terbatas untuk Manager/SDM) |
| `PATCH` | `/api/v1/hr/employees/:id` | `HR.edit` | Ubah field non-sensitif (`full_name`, `phone`, `employment_type`, `pay_scheme`) |
| `GET` / `POST` | `/api/v1/hr/payrolls` | `Owner` *(backend)* | Daftar (+ filter & totals) serta input payroll baru |
| `DELETE` | `/api/v1/hr/payrolls/:id` | `Owner` *(backend)* | Hapus catatan payroll |

---

### 7. Kebutuhan Non-Fungsional & Keamanan

- **Kerahasiaan Data Kompensasi:** Field `base_salary` dan data `payrolls` wajib diproteksi di lapisan API (server-side masking & role guard), bukan sekadar disembunyikan di UI.
- **Anti-Kebocoran Kredensial:** Respons endpoint HR tidak pernah menyertakan `password_hash`.

---

### 8. Kriteria Penerimaan (Acceptance Criteria)

1. `Pegawai` dan `Anak PKL` mendapat `403 Forbidden` pada `GET /api/v1/hr/employees` dan `/api/v1/hr/payrolls` (UAT-09).
2. `Manager/SDM` dapat melihat & mengedit data pekerja non-sensitif, namun respons API tidak menyertakan `base_salary` dan akses ke `/api/v1/hr/payrolls` ditolak (`403`) sesuai kebijakan backend saat ini (UAT-09).
3. Input payroll dengan `kasbon_deduction > gross_amount` ditolak (`400 Bad Request`), sedangkan input valid menghitung `net_amount` secara akurat dan langsung masuk ke `kas_keluar` Laporan Keuangan Bulanan.
4. `Manager/SDM` yang mencoba membuat akun ber-role `Owner` atau `Manager/SDM` lewat `POST /api/v1/hr/employees` ditolak (`403`).

---

### 9. Analisis Gap & Rekomendasi Sinkronisasi (DB ↔ API ↔ UI)

| Area | Kondisi UI Saat Ini | Kondisi DB / Backend Saat Ini | Rekomendasi Tindak Lanjut |
|---|---|---|---|
| **Kebijakan Gaji & Payroll untuk `Manager/SDM`** | `app/hr/page.tsx` memakai `isManagerOrOwner` sehingga `Manager/SDM` bisa melihat/mengubah `base_salary` dan mengelola tab *Penggajian & Kasbon*. | `app/api/v1/hr/payrolls/route.ts` (`{ roles: ["Owner"] }`) dan `modules/hr/rules.ts` (`sanitizeEmployeeForRole`, `resolveEmployeeCreationPolicy`) mengunci gaji & payroll **khusus Owner**. | Putuskan aturan bisnis final bersama Owner: jika gaji/payroll tetap *Owner-only* (sesuai UAT-09 & `API.md`), ubah guard UI di `/hr` dari `isManagerOrOwner` menjadi `isOwner`. |
| **Kolom `start_date` & `end_date` Masa Kerja** | UI `/hr` dan `EmployeeFormModal.tsx` menampilkan dan menginput *Tanggal Mulai Kerja* (`start_date`) serta *Tanggal Selesai* (`end_date`) untuk kontrak/magang PKL. | Tabel `users` di `prisma/schema.prisma` **belum memiliki** kolom `start_date` dan `end_date`. | Tambahkan `start_date DateTime? @db.Date` dan `end_date DateTime? @db.Date` pada model `User` di `prisma/schema.prisma` serta skema Zod & service HR/Users. |
| **Hapus Payroll & Input Tanggal Bayar di UI** | Tabel riwayat payroll di UI belum memiliki tombol *Hapus* dan form payroll belum memiliki pemilih *Tanggal Pembayaran* (`payment_date`). | Backend sudah mendukung `DELETE /api/v1/hr/payrolls/:id` dan parameter `payment_date`. | Tambahkan tombol *Hapus* (dengan `ConfirmDialog`) pada tabel payroll dan input tanggal bayar di form payroll. |
| **Integrasi Live API & Dokumentasi `API.md`** | `app/hr/page.tsx` masih memakai `AppStoreProvider`; `API.md` belum mencantumkan endpoint `POST /api/v1/hr/employees` yang sudah ada di kode. | Endpoint `POST /api/v1/hr/employees` sudah diimplementasikan dan siap dipakai. | Hubungkan `/hr` ke `lib/api/hooks.ts` dan perbarui `API.md` untuk mencantumkan `POST /api/v1/hr/employees`. |


---

## Modul 07 — Absensi Kehadiran (Attendance)

### 1. Ringkasan & Tujuan Modul

Modul **Absensi Kehadiran** menyediakan pencatatan jam masuk (*clock-in*) dan jam pulang (*clock-out*) harian bagi seluruh tim UMKM Keloria (**Owner**, **Manager/SDM**, **Pegawai**, dan **Anak PKL**) menggunakan **waktu server WIB (`Asia/Jakarta`)** agar tidak dapat dimanipulasi dari jam perangkat pengguna. Modul ini dilengkapi toleransi keterlambatan & pulang cepat (default ±30 menit), pencatatan lokasi **GPS non-blocking** (informatif tanpa menghambat operasional saat sinyal lemah), pencatatan status manual (`Izin`/`Sakit`/`Alpa`), serta pengaturan jam kerja & radius kantor oleh Owner/Manager.

---

### 2. Pengguna Target & Hak Akses (RBAC)

| Role | Absen Masuk/Pulang & Riwayat Sendiri (`/absensi` Tab *Absensi Saya*) | Lihat Pengaturan Jam Kerja | Rekap Kehadiran Tim (Tab *Rekap Kehadiran Tim*) | Catat Manual `Izin`/`Sakit`/`Alpa` | Ubah Pengaturan Jam Kerja & Lokasi |
|---|---|---|---|---|---|
| **Owner** | Ya | Ya | **Ya** | **Ya** | **Ya** |
| **Manager/SDM** | Ya | Ya | **Ya** | **Ya** | **Ya** |
| **Pegawai** | Ya | Ya | 403 Forbidden | 403 Forbidden | 403 Forbidden |
| **Anak PKL** | Ya | Ya | 403 Forbidden | 403 Forbidden | 403 Forbidden |

*(Catatan: Modul Absensi diakses oleh seluruh pengguna aktif yang login tanpa bergantung pada matriks 4 modul `role_permissions`; pembatasan manajerial memakai guard role `["Owner", "Manager/SDM"]`.)*

---

### 3. Model Data & Skema Database (`prisma/schema.prisma`)

#### 3.1 Tabel `attendances`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `attendance_id` | `Int` | PK, auto-increment | ID catatan absensi |
| `user_id` | `Int` | FK → `users.user_id` (`Restrict`) | Pegawai / Anak PKL |
| `attendance_date` | `Date` (`@db.Date`) | NOT NULL, Indexed | Tanggal kehadiran (WIB `YYYY-MM-DD`) |
| `status` | `Enum(AttendanceStatus)` | `Hadir`, `Terlambat`, `Izin`, `Sakit`, `Alpa` (Default `Hadir`), Indexed | Status kehadiran |
| `clock_in_at` | `DateTime` | Nullable | Timestamp server saat absen masuk |
| `clock_out_at` | `DateTime` | Nullable | Timestamp server saat absen pulang |
| `clock_in_lat` / `clock_in_lng` | `Decimal(10,7)` | Nullable | Koordinat GPS saat clock-in |
| `clock_out_lat` / `clock_out_lng` | `Decimal(10,7)` | Nullable | Koordinat GPS saat clock-out |
| `clock_in_distance_m` / `clock_out_distance_m` | `Int` | Nullable | Jarak dari titik lokasi kerja (meter, Haversine) |
| `location_status` | `Enum(AttendanceLocationStatus)` | `Di_Area`, `Luar_Area`, `GPS_Tidak_Aktif` (Default `GPS_Tidak_Aktif`) | Status area GPS |
| `is_early_leave` | `Boolean` | Default `false` | Penanda pulang sebelum batas toleransi |
| `notes` | `VarChar(500)` | Nullable | Catatan pekerja / keterangan izin/sakit |
| `recorded_by` | `Int` | Nullable, FK → `users.user_id` (`Restrict`), Indexed | Aktor pencatat manual (Owner/Manager) |
| `created_at` / `updated_at` | `DateTime` | Default now / updatedAt | Audit waktu |
| **Unique** | — | `UNIQUE(user_id, attendance_date)` | Maksimal 1 baris kehadiran per user per hari |

#### 3.2 Tabel `attendance_settings`
| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| `setting_id` | `Int` | PK, Default `1` (Singleton) | Baris konfigurasi tunggal |
| `work_start_time` | `VarChar(5)` | Default `"08:00"` | Jam masuk kerja (`HH:mm` WIB) |
| `work_end_time` | `VarChar(5)` | Default `"17:00"` | Jam pulang kerja (`HH:mm` WIB) |
| `late_tolerance_minutes` | `Int` | Default `30` | Toleransi keterlambatan (menit) |
| `early_leave_tolerance_minutes` | `Int` | Default `30` | Toleransi pulang lebih awal (menit) |
| `office_lat` / `office_lng` | `Decimal(10,7)` | Nullable | Koordinat titik kerja Keloria (opsional) |
| `radius_meters` | `Int` | Default `300` | Radius area kerja yang dianggap `Di_Area` (meter) |
| `updated_at` | `DateTime` | updatedAt | Waktu pembaruan terakhir |

---

### 4. Spesifikasi Tampilan UI & Interaksi (Current UI Audit)

Halaman utama: `/absensi` (`app/absensi/page.tsx`).

#### 4.1 Header & Navigasi Tab
- Tombol aksi khusus `Owner` & `Manager/SDM`: **Jam Kerja & Lokasi** (membuka modal pengaturan) dan **+ Catat Izin / Sakit** (membuka modal pencatatan manual).
- **2 Tab (Owner & Manager/SDM):** *Absensi Saya* dan *Rekap Kehadiran Tim*. (`Pegawai` & `Anak PKL` hanya melihat tampilan *Absensi Saya* tanpa tab tim).

#### 4.2 Tab 1 — Absensi Saya (`mine`)
- **Kartu Kehadiran Hari Ini (2/3 layar):**
  - Menampilkan tanggal hari ini (WIB), nama pengguna, informasi jam kerja & toleransi aktif, badge status hari ini (`Belum Absen` / `Hadir` / `Terlambat` / `Izin` / `Sakit` / `Alpa`).
  - 3 kotak metrik: **Jam Masuk (WIB)**, **Jam Pulang (WIB)**, dan **Status Lokasi** (`Di Area Kerja` / `Luar Area` / `GPS Tidak Aktif`).
  - Input opsional **Catatan Singkat** + tombol dinamis **Absen Masuk Sekarang** (sebelum clock-in) atau **Absen Pulang Sekarang** (setelah clock-in, sebelum clock-out), disertai teks penjelas bahwa GPS bersifat non-blocking.
  - Banner hijau konfirmasi setelah absen pulang selesai atau bila hari ini tercatat manual sebagai `Izin`/`Sakit`/`Alpa`.
- **Kartu Ringkasan Bulan (1/3 layar):** 4 kotak statistik bulan terpilih: **Hadir**, **Terlambat**, **Izin / Sakit**, dan **Total Hari**.
- **Tabel Riwayat Pribadi:** Filter bulan (`<input type="month">`), kolom Tanggal, Status (+ tag kuning `Pulang Cepat` bila `is_early_leave`), Jam Masuk, Jam Pulang, Lokasi GPS (+ jarak meter bila ada), dan Catatan.

#### 4.3 Tab 2 — Rekap Kehadiran Tim (`team`, Owner & Manager/SDM)
- `DataTable` dengan pencarian (`employee_name`, `username`, `role_name`), filter **Bulan (`YYYY-MM`)**, dan filter **Status** (`Semua`, `Hadir`, `Terlambat`, `Izin`, `Sakit`, `Alpa`).
- Kolom: Nama Pegawai/PKL (+ role & tipe kerja), Tanggal, Status (+ `Pulang Cepat`), Jam Masuk, Jam Pulang, Lokasi GPS, Catatan.

#### 4.4 Daftar Modal Interaktif (Owner & Manager/SDM)
1. **Modal Catat Status Kehadiran Manual:** Pilih pegawai aktif, tanggal, status (`Izin`, `Sakit`, `Hadir`, `Terlambat`, `Alpa`), dan keterangan.
2. **Modal Pengaturan Jam Kerja & Lokasi:** Input `Jam Masuk (WIB)`, `Jam Pulang (WIB)`, `Toleransi Datang (menit, 0–180)`, `Toleransi Pulang (menit, 0–180)`, serta blok opsional *Titik Lokasi Kerja* (`Latitude`, `Longitude`, `Radius meter 10–10000`) dilengkapi tombol **Ambil Koordinat Saat Ini** via Geolocation API browser.

---

### 5. Kebutuhan Fungsional & Aturan Bisnis

| ID | Kebutuhan Fungsional | Aturan Bisnis & Formula |
|---|---|---|
| `FR-ATT-01` | Evaluasi Keterlambatan Berbasis Waktu Server WIB | Tanggal dan jam clock-in memakai `new Date()` server yang dikonversi ke `UTC+7 (WIB)`.<br>- Jika `clockInMinutes <= parseTime(work_start_time) + late_tolerance_minutes` → `Hadir` (contoh: `08:00 + 30 mnt` → hingga `08:30:59` tetap `Hadir`).<br>- Jika melewati batas tersebut → `Terlambat`. |
| `FR-ATT-02` | Evaluasi Pulang Cepat (*Early Leave*) | Clock-out hanya diizinkan bila sudah clock-in pada hari yang sama dan belum clock-out (`400` jika belum masuk, `409` jika sudah pulang).<br>- `is_early_leave = true` jika `clockOutMinutes < parseTime(work_end_time) - early_leave_tolerance_minutes` (contoh: `17:00 - 30 mnt` → sebelum `16:30` ditandai Pulang Cepat). |
| `FR-ATT-03` | Evaluasi Lokasi GPS Non-Blocking (Haversine) | GPS tidak pernah memblokir absen:<br>- Jika koordinat user kosong / ditolak browser → `GPS_Tidak_Aktif`.<br>- Jika `office_lat`/`office_lng` belum dikonfigurasi → `Di_Area`.<br>- Jika keduanya tersedia → hitung jarak Haversine (meter); `<= radius_meters` → `Di_Area`, sebaliknya `Luar_Area`.<br>- Saat clock-out: jika salah satu (masuk/pulang) `Luar_Area`, status lokasi akhir menjadi `Luar_Area`. |
| `FR-ATT-04` | Pencegahan Duplikasi Harian | Unique constraint `(user_id, attendance_date)` memastikan satu pengguna hanya memiliki 1 catatan kehadiran per hari WIB. Clock-in kedua atau clock-in saat sudah dicatat `Izin`/`Sakit`/`Alpa` ditolak (`409 Conflict`). |
| `FR-ATT-05` | Penggabungan Catatan Masuk & Pulang | Jika pengguna mengisi catatan saat clock-out dan sudah ada catatan saat clock-in, sistem menggabungkannya dengan format `"{catatan_masuk} | Pulang: {catatan_pulang}"`. |
| `FR-ATT-06` | Pencatatan Status Manual (Upsert) | Owner & Manager/SDM dapat mencatat/memperbarui status (`Hadir`, `Terlambat`, `Izin`, `Sakit`, `Alpa`) untuk pegawai tertentu pada tanggal tertentu melalui `upsert`, mencatat `recorded_by = actorUserId`. |
| `FR-ATT-07` | Konfigurasi Jam Kerja & Lokasi (Singleton) | Validasi keras: `work_end_time` harus lebih akhir dari `work_start_time`; `office_lat` dan `office_lng` wajib diisi berpasangan atau dikosongkan keduanya. Default otomatis terbentuk jika baris `setting_id = 1` belum ada. |

---

### 6. Kontrak API (Backend Endpoints)

| Method | Endpoint | Guard | Keterangan |
|---|---|---|---|
| `GET` | `/api/v1/attendances/me` | Semua Role Aktif | Status absensi hari ini (`today`), pengaturan aktif (`settings`), riwayat pribadi terpaginasi (`?month=YYYY-MM&page&limit`), dan `summary` per status |
| `POST` | `/api/v1/attendances/clock-in` | Semua Role Aktif | Catat absen masuk `{ latitude?, longitude?, notes? }` berbasis waktu server WIB |
| `POST` | `/api/v1/attendances/clock-out` | Semua Role Aktif | Catat absen pulang `{ latitude?, longitude?, notes? }` + hitung `is_early_leave` |
| `GET` | `/api/v1/attendances` | `Owner`, `Manager/SDM` | Rekap kehadiran seluruh tim (filter `month`, `date`, `user_id`, `status`, `search`, paginasi) + `summary` |
| `POST` | `/api/v1/attendances/manual` | `Owner`, `Manager/SDM` | Upsert status kehadiran manual (`user_id`, `attendance_date?`, `status`, `notes?`) |
| `GET` / `PATCH` | `/api/v1/attendances/settings` | `GET`: Semua Aktif / `PATCH`: `Owner`, `Manager/SDM` | Ambil & ubah pengaturan jam kerja, toleransi, koordinat kantor, dan radius |

---

### 7. Kebutuhan Non-Fungsional

- **Anti-Manipulasi Jam Client:** Penentuan tanggal (`attendance_date`), `clock_in_at`, `clock_out_at`, `Terlambat`, dan `is_early_leave` seluruhnya dihitung di server (UTC+7 WIB).
- **Resiliensi Geolocation:** Browser geolocation diberi batas waktu `timeout: 4500 ms` sehingga pengguna tidak terjebak menunggu sinyal GPS saat absen.
- **Mode Hibrida Live/Fallback di UI:** Halaman `/absensi` merupakan modul pertama yang sudah terhubung langsung ke `/api/v1/attendances/**` via TanStack Query dan otomatis jatuh ke *fallback* lokal bila API/DB tidak aktif.

---

### 8. Kriteria Penerimaan (Acceptance Criteria)

1. Absen masuk sebelum atau tepat pada `work_start_time + late_tolerance_minutes` tercatat sebagai `Hadir`; lewat dari batas tersebut tercatat sebagai `Terlambat` (terverifikasi oleh `modules/attendance/attendance.test.ts`).
2. Absen masuk tanpa izin GPS tetap berhasil disimpan dengan `location_status = GPS_Tidak_Aktif`.
3. Absen pulang sebelum `work_end_time - early_leave_tolerance_minutes` menandai `is_early_leave = true` (badge *Pulang Cepat* tampil di UI).
4. Percobaan absen masuk dua kali pada hari yang sama ditolak (`409 Conflict`); absen pulang sebelum absen masuk ditolak (`400 Bad Request`).
5. `Pegawai` dan `Anak PKL` hanya dapat melihat riwayat sendiri dan menerima `403 Forbidden` pada `GET /api/v1/attendances`, `POST /api/v1/attendances/manual`, dan `PATCH /api/v1/attendances/settings`.

---

### 9. Analisis Gap & Rekomendasi Sinkronisasi (DB ↔ API ↔ UI)

| Area | Kondisi Saat Ini | Rekomendasi Tindak Lanjut |
|---|---|---|
| **Dokumentasi `API.md`, `ERD.md`, dan `UAT_SCENARIOS.md`** | Modul Absensi sudah lengkap di Prisma (`attendances`, `attendance_settings`), backend (`/api/v1/attendances/**`), unit test, dan UI (`/absensi`), tetapi **belum didokumentasikan** di `API.md`, `docs/ERD.md`, maupun `docs/UAT_SCENARIOS.md`. | Perbarui `API.md` (tambah Bagian 7 Absensi), `docs/ERD.md` (perbarui dari 20 menjadi 22 tabel), dan tambahkan skenario UAT Absensi (UAT-12 s.d. UAT-14). |
| **Daftar Pegawai pada Modal Manual saat Live Mode** | Pada `app/absensi/page.tsx`, dropdown pegawai di modal *Catat Izin/Sakit* masih mengambil daftar `users` dari `AppStoreProvider` (mock) meskipun sedang dalam `liveMode`. | Saat `liveMode === true`, ambil daftar pegawai aktif dari `/api/v1/hr/employees` (atau `/api/v1/users`) agar `user_id` sinkron dengan database produksi. |
| **Rekap Kartu Ringkasan Tim & Ekspor** | Tab *Rekap Kehadiran Tim* sudah menampilkan tabel & filter, namun belum menampilkan kartu ringkasan total `summary` dari API (`Hadir/Terlambat/Izin/Sakit/Alpa`) maupun tombol ekspor rekap bulanan. | Tampilkan 5 kartu ringkasan kehadiran tim di atas tabel (menggunakan `summary` yang sudah dikembalikan `GET /api/v1/attendances`) dan pertimbangkan ekspor Excel/CSV bulanan untuk bahan perhitungan payroll. |
| **Status `Alpa` pada Ringkasan Pribadi** | Kartu *Ringkasan Bulan* di tab *Absensi Saya* menampilkan 4 kotak (`Hadir`, `Terlambat`, `Izin / Sakit`, `Total Hari`), belum menampilkan angka `Alpa` secara eksplisit. | Tambahkan metrik `Alpa` pada kartu *Ringkasan Bulan* agar seluruh 5 nilai enum `AttendanceStatus` terwakili jelas. |


---

## Ringkasan Temuan Gap Kritis Lintas Modul (Database ↔ API ↔ UI)

Dari audit menyeluruh repo saat ini, berikut rangkuman gap utama yang perlu diselaraskan:

1. **Integrasi Frontend ke Live API:** Saat ini baru halaman `/absensi` yang memanggil `/api/v1/attendances/*` dengan *fallback* ke `AppStoreProvider`. Halaman `/login`, `/`, `/sales`, `/scm`, `/finance`, `/hr`, dan `/users` masih menggunakan state *in-memory* (`AppStoreProvider` + `lib/mock/data.ts`), meskipun endpoint `/api/v1/**` dan TanStack Query hooks (`lib/api/hooks.ts`) sudah tersedia.
2. **Perbedaan Kebijakan Izin `Manager/SDM` dan `Anak PKL` (UI vs Backend/Seed):**
   - **Laporan Bulanan Finance:** UI (`/finance`) mengizinkan `Owner` & `Manager/SDM`, sedangkan backend (`GET /api/v1/reports/financial`) mengunci `Owner`-only.
   - **Gaji Pokok & Payroll HR:** UI (`/hr`) mengizinkan `Owner` & `Manager/SDM` melihat/mengatur `base_salary` dan mengelola tab Payroll, sedangkan backend (`GET/POST /api/v1/hr/payrolls` dan `sanitizeEmployeeForRole`) mengunci `Owner`-only.
   - **Default Matriks RBAC:** `prisma/seed.ts` memberi `Anak PKL` izin `FINANCE.view = true` dan `Manager/SDM` izin `HR.create = false`; sebaliknya `lib/types/domain.ts` (UI) memberi `Anak PKL` `FINANCE.view = false` dan `Manager/SDM` `HR.create = true`.
3. **Entitas/Kolom yang Ada di UI namun Belum Ada di `prisma/schema.prisma`:**
   - Tabel `user_permissions` (izin khusus per individu di `/users` tab RBAC — pernah ada di `kelo_erp_schema.sql`, belum di Prisma).
   - Tabel `activity_logs` (audit trail lintas modul di `/users` tab Log Aktivitas & Sesi).
   - Kolom `start_date` dan `end_date` pada `users` (tampil & diedit pada `/hr` dan `EmployeeFormModal`).
4. **Dokumentasi yang Tertinggal dari Implementasi:**
   - `API.md` dan `docs/ERD.md` belum mencantumkan modul **Absensi** (`attendances`, `attendance_settings`, serta 6 endpoint `/api/v1/attendances/**`) maupun `POST /api/v1/hr/employees`.
   - Password seed di `prisma/seed.ts` (`owner123`, `manager123`, `pegawai123`, `magangpkl123`) berbeda dari password contoh di UI `/login` dan `USER_MANUAL.md` (`Kelo#12345`).
