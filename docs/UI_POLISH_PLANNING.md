# Rencana Polishing UI/UX & Penyempurnaan Komponen — Kelo-ERP (UMKM Keloria)

**Tujuan:** Merapikan konsistensi antarmuka, memperkaya *loading skeleton*, menyatukan seluruh modal & dialog, memperbaiki responsivitas mobile, serta menambahkan *error recovery* dan *micro-interaction* di seluruh halaman Kelo-ERP tanpa mengubah logika bisnis backend maupun kontrak API yang sudah berjalan.

---

## Ringkasan Audit Kondisi UI Saat Ini

Berdasarkan pemeriksaan kode pada `app/**` dan `components/**`, berikut celah UI/UX yang ditemukan:

1. **Duplikasi & Kekosongan Skeleton Loading:**
   - Komponen `TableLoadingState` diduplikasi di 3 file terpisah (`app/sales/_components/utils.tsx`, `app/scm/_components/utils.tsx`, `app/finance/_components/utils.tsx`) dengan tampilan polos berupa 6 bar datar (`<Skeleton className="h-9 w-full" />`).
   - Halaman `/hr` (`app/hr/page.tsx`), `/users` (`app/users/page.tsx`), dan `/absensi` (`app/absensi/page.tsx`) belum memakai `<Skeleton>` sama sekali saat memuat data.
   - `AppLayout.tsx` saat `isAuthLoading` masih menampilkan teks polos `"Memuat sesi Kelo-ERP..."`, dan Next.js App Router belum memiliki `app/loading.tsx` maupun `app/error.tsx`.
2. **15 Modal Ditulis Manual Tanpa Wrapper Terpusat:**
   - Backdrop & kontainer modal (`fixed inset-0 z-50 ...`) diulang manual di `absensi` (2), `finance` (`ExpenseFormModal`, `VerifyPaymentModal`), `sales` (`CreateOrderModal`, `OrderDetailModal`, `CancelOrderModal`, `ProductFormModal`, `CustomerFormModal`), `scm` (2 di `KanbanTab`, 2 di `MasterTab`), `users`, `EmployeeFormModal`, serta `ConfirmDialog`.
   - Belum seragam dalam hal penutupan via tombol `Escape`, klik *backdrop* di luar modal (terkecuali saat `isPending`), atribut aksesibilitas (`role="dialog"`, `aria-modal="true"`), penguncian scroll halaman (*body scroll lock*), dan animasi masuk.
3. **Belum Ada Penanganan UI Error Query (`isError` + Retry):**
   - Belum ada satupun tab/halaman yang merender state error dengan tombol **Muat Ulang** (`refetch()`) ketika request `useQuery` gagal; akibatnya kegagalan jaringan tampil seolah-olah data kosong (`EmptyState`).
4. **Sidebar Tidak Responsif di Layar Kecil (Mobile / Tablet):**
   - `components/layouts/AppLayout.tsx` memakai `<aside className="sticky top-0 flex h-screen w-64 shrink-0 ...">` secara permanen tanpa tombol hamburger atau *slide-over drawer* untuk layar `< lg`, sehingga konten terhimpit di smartphone.
5. **Komponen Tabel, Tab, Preview File, dan Micro-Interaction Belum Seragam:**
   - `DataTable.tsx` belum punya tombol bersihkan kata kunci (`X`), status loading/error terpadu, sticky header tabel, serta tata letak pagination mobile yang ringkas.
   - Navigasi tab di `/sales`, `/scm`, `/finance`, `/hr`, `/users`, `/absensi` masih ditulis ulang manual dengan class tombol masing-masing tanpa komponen `<Tabs>` terpusat atau badge counter.
   - Upload bukti bayar di `VerifyPaymentModal.tsx` masih memakai `<input type="file">` polos tanpa *dropzone* atau pratinjau gambar langsung.

---

## Peta Komponen UI Baru & Terpusat (`components/ui/`)

Sebelum merapikan halaman per modul, fondasi UI diletakkan di `components/ui/` agar tidak terjadi duplikasi antar halaman:

| Komponen | Lokasi | Fungsi |
| :--- | :--- | :--- |
| **`Modal`** | `components/ui/Modal.tsx` | Wrapper modal standar (`open`, `onClose`, `title`, `subtitle`, `size`, `preventClose`, `footer`), dukungan `Escape`, klik backdrop, `aria-modal`, responsive mobile padding, dan animasi halus |
| **`LoadingButton`** | `components/ui/LoadingButton.tsx` | Tombol aksi terstandar dengan prop `loading`, `loadingText`, ikon `Loader2 animate-spin` otomatis, `disabled` anti double-submit, serta varian (`primary`, `secondary`, `danger`, `amber`) |
| **`TableSkeleton` / `CardSkeleton` / `KanbanSkeleton` / `DashboardSkeleton`** | `components/ui/Skeleton.tsx` | Varian skeleton realistis menyerupai struktur tabel, kartu KPI, kartu absensi, dan kolom Kanban (menggantikan `TableLoadingState` yang tersebar di 3 modul) |
| **`QueryErrorState`** | `components/ui/QueryErrorState.tsx` | Kartu error terstandar dengan pesan jelas + tombol **Coba Lagi** (`onRetry`) dan opsi kembali |
| **`Tabs`** | `components/ui/Tabs.tsx` | Tab bar seragam dengan horizontal scroll di mobile (`overflow-x-auto`), ikon opsional, dan badge counter |
| **`FileDropzone`** | `components/ui/FileDropzone.tsx` | Area unggah drag-and-drop dengan validasi ukuran/ekstensi visual & preview thumbnail gambar (`.jpg`/`.png`) atau badge nama file `.pdf` |
| **`ToastContainer` (Upgrade)** | `components/ui/Toast.tsx` | Batas maksimum stack toast (mis. 4), progress/animasi masuk halus, serta positioning aman di mobile (`left-4 right-4 sm:left-auto`) |

---

## Rencana Pengerjaan Bertahap

### FASE P1 — Pondasi Komponen UI, Animasi & App Shell Responsif

**File Scope:** `app/globals.css`, `app/loading.tsx`, `app/error.tsx`, `components/ui/{Skeleton,Modal,LoadingButton,ConfirmDialog,QueryErrorState,Tabs,DataTable,Toast}.tsx`, `components/layouts/AppLayout.tsx`.

1. **Micro-Animation & Style Dasar (`app/globals.css`):**
   - Tambahkan keyframe ringan (`modalIn`, `fadeIn`, `toastSlideUp`, shimmer halus) dan styling scrollbar tipis untuk kontainer tabel/`aside` serta `focus-visible` ring warna brand (`emerald-800`).
2. **Komponen `Modal.tsx`, `LoadingButton.tsx` & Pembaruan `ConfirmDialog.tsx`:**
   - Buat `components/ui/Modal.tsx` lengkap dengan kunci `Escape`, backdrop click (dinonaktifkan otomatis saat `loading`/`busy`), `role="dialog"`, `aria-modal="true"`, header tetap, area konten scrollable (`max-h-[90vh]`), layout tombol footer responsif (`flex-col-reverse sm:flex-row`), dan animasi masuk.
   - Buat `components/ui/LoadingButton.tsx` agar seluruh tombol simpan/konfirmasi/hapus/absen memiliki spinner `Loader2` (`animate-spin`) + label proses + auto-`disabled` untuk mencegah *double submit*.
   - Refaktor `ConfirmDialog.tsx` agar memakai `Modal.tsx` / `LoadingButton.tsx` (`Escape` + backdrop click + spinner `Loader2` saat `loading`).
3. **Pustaka Skeleton & Error Boundary (`Skeleton.tsx`, `QueryErrorState.tsx`, `app/loading.tsx`, `app/error.tsx`):**
   - Lengkapi `components/ui/Skeleton.tsx` dengan `TableSkeleton` (header + N baris kolom realistis), `CardGridSkeleton`, `KanbanSkeleton` (5 kolom), dan `AppShellSkeleton`.
   - Buat `components/ui/QueryErrorState.tsx` (`title`, `message`, `onRetry`, `retrying`).
   - Tambahkan `app/loading.tsx` (render `AppShellSkeleton`) dan `app/error.tsx` (halaman fallback error yang ramah dengan tombol *Muat Ulang Halaman* & *Kembali ke Dasbor*).
4. **Upgrade `DataTable.tsx` & `Tabs.tsx`:**
   - Di `DataTable.tsx`: tambahkan tombol clear search (`X`), prop opsional `loading`, `error`, `onRetry`, header kolom lebih rapi, ringkasan data *"Menampilkan X–Y dari Z data"*, padding sel ringkas di mobile (`px-3 py-2.5 sm:px-4 sm:py-3`), serta footer pagination yang rapi di layar sempit (`flex-col gap-2 sm:flex-row`).
   - Buat `components/ui/Tabs.tsx` yang mendukung `badgeCount`, warna konsisten, dan scroll horizontal mulus di mobile.
5. **AppLayout Responsif Mobile + AppShell Skeleton (`components/layouts/AppLayout.tsx`):**
   - Ubah sidebar `<aside>` agar hanya tampil permanen pada breakpoint `lg:` (`hidden lg:flex`), dan tambahkan **Mobile Drawer Sidebar** lengkap dengan tombol hamburger (`Menu` icon) di Topbar + overlay backdrop + auto-close saat klik link menu atau route berubah.
   - Sesuaikan padding area konten (`p-4 sm:p-6`), rapikan Topbar di layar sempit (`< sm`: sembunyikan tanggal panjang pada `RealtimeClock` di HP agar jam `HH:mm WIB` tetap muat, `truncate` nama user, dan tombol `Keluar` ringkas).
   - Ganti teks loading `"Memuat sesi Kelo-ERP..."` dengan `AppShellSkeleton`.
   - Perbaiki posisi `ToastProvider` agar nyaman di layar HP (`bottom-4 inset-x-4 sm:left-auto sm:right-5`).

---

### FASE P2 — Migrasi Skeleton, Modal, dan Error State di Modul Operasional (`Sales`, `SCM`, `Finance`)

**Prasyarat:** Fase P1 selesai.  
**File Scope (dapat dikerjakan paralel per modul setelah P1):**
- **Track P2-A (Sales):** `app/sales/**`
- **Track P2-B (SCM):** `app/scm/**`
- **Track P2-C (Finance):** `app/finance/**`

1. **Hapus Duplikasi `TableLoadingState`:**
   - Hapus fungsi `TableLoadingState` lokal dari `app/sales/_components/utils.tsx`, `app/scm/_components/utils.tsx`, dan `app/finance/_components/utils.tsx`; ganti seluruh penggunaannya dengan `TableSkeleton`, `CardGridSkeleton`, atau `KanbanSkeleton` dari `@/components/ui/Skeleton`.
2. **Migrasi Seluruh Modal ke `<Modal>` Terpusat:**
   - **Sales:** `CreateOrderModal.tsx`, `OrderDetailModal.tsx`, `CancelOrderModal.tsx`, `ProductFormModal.tsx`, `CustomerFormModal.tsx`.
     - Bonus UX Sales: di `OrderDetailModal.tsx`, tambahkan tombol **Salin No. Order / No. Resi** cepat (*copy to clipboard* + toast), dan tampilan timeline status yang lebih kontras.
   - **SCM:** Modal Detail Order Selesai & Modal transisi status di `KanbanTab.tsx`, serta Modal Bahan Baku & Modal Supplier di `MasterTab.tsx` (tetap mempertahankan tabel *Order Selesai* dan alur multi-supplier terbaru dari PR #16–#17).
     - Bonus UX SCM: tambahkan indikasi drop zone visual lebih jelas di `KanbanTab.tsx`, horizontal scroll snap Kanban di layar `< lg`, info estimasi jumlah item/unit di kartu Kanban, serta spinner inline per `orderId` saat klik **"Mulai Produksi" / "Tahap Berikutnya" / "Selesaikan Order"**.
   - **Finance:** `ExpenseFormModal.tsx` dan `VerifyPaymentModal.tsx`.
     - Bonus UX Finance: pasang `FileDropzone` pada `VerifyPaymentModal.tsx` (drag-and-drop file `.jpg`/`.png`/`.pdf` max 2 MB + thumbnail pratinjau langsung sebelum upload), serta tombol **Pratinjau Bukti Bayar** inline di modal/tab baru.
3. **Tambahkan `QueryErrorState` & `<Tabs>` di Ketiga Modul:**
   - Pasang `QueryErrorState` pada query utama (`ordersQuery`, `productsQuery`, `customersQuery`, `salesDashboardQuery`, `scmOrdersQuery`, `bomQuery`, `poListQuery`, `stockAlertsQuery`, `invoicesQuery`, `expensesQuery`, `cashflowQuery`, `reportQuery`) dengan tombol **Coba Lagi** (`refetch()`).
   - Pakai komponen `<Tabs>` terpusat, termasuk badge counter (contoh: jumlah Alert Stok di tab Stok SCM, jumlah Invoice Belum Lunas di tab Invoice Finance).

---

### FASE P3 — Migrasi Skeleton, Modal, dan Error State di Modul SDM & Umum (`/hr`, `/absensi`, `/users`, `/`, `/login`)

**Prasyarat:** Fase P1 selesai (bisa paralel dengan Fase P2).  
**File Scope:** `components/ui/EmployeeFormModal.tsx`, `app/hr/page.tsx`, `app/absensi/page.tsx`, `app/users/page.tsx`, `app/page.tsx`, `app/login/page.tsx`, `app/panduan/page.tsx`.

1. **HR (`/hr`) & `EmployeeFormModal.tsx`:**
   - Migrasikan `EmployeeFormModal.tsx` memakai wrapper `<Modal>`.
   - Tambahkan `TableSkeleton` saat `employeesQuery.isLoading` / `payrollsQuery.isLoading` serta `CardGridSkeleton` pada 3 kartu ringkasan payroll.
   - Pasang `QueryErrorState` dengan tombol `refetch()` bila gagal memuat data pegawai/payroll.
   - Pakai `<Tabs>` terpusat untuk `Data Pegawai & PKL` / `Penggajian & Kasbon`.
2. **Absensi (`/absensi`):**
   - Tambahkan `Skeleton` khusus pada kartu absensi hari ini (banner jam kerja + status hari ini), 5 kartu ringkasan bulan, dan `TableSkeleton` pada tabel riwayat pribadi & rekap tim.
   - Migrasikan 2 modal (`Catat Izin / Sakit / Alpa` dan `Pengaturan Jam Kerja & Radius`) ke `<Modal>`.
   - Pasang `QueryErrorState` untuk `myQuery.isError` dan `teamQuery.isError`, plus tombol **Gunakan Lokasi Saya Saat Ini** (auto-isi `office_lat` & `office_lng` lewat GPS browser di modal Pengaturan untuk Owner/Manager — sangat memudahkan setup titik lokasi kerja UMKM!).
3. **Manajemen Pengguna & Hak Akses (`/users`):**
   - Tambahkan `TableSkeleton` saat `usersQuery.isLoading` / `logsQuery.isLoading` serta skeleton untuk matriks RBAC.
   - Migrasikan modal di `app/users/page.tsx` ke `<Modal>` dan pasang `<Tabs>` + `QueryErrorState`.
4. **Dasbor Utama (`/`), Login (`/login`), & Panduan (`/panduan`):**
   - Di `app/page.tsx`: selaraskan skeleton kartu KPI, kartu absensi cepat, grafik Owner, dan daftar pesanan terbaru; tambahkan banner error halus bila query salah satu modul gagal disertai tombol muat ulang.
   - Di `app/login/page.tsx`: rapikan tampilan di layar HP (padding & radius), feedback fokus keyboard, dan loading spinner pada tombol `Masuk` / tombol login cepat.

---

### FASE P4 — Polish Visual Akhir, Aksesibilitas & Uji Responsif Lintas Layar

1. **Audit Konsistensi Visual & Micro-Interaction:**
   - Periksa seluruh tombol aksi utama punya status `disabled` + `Loader2` (`animate-spin`) saat mutasi `isPending` (mencegah double-submit).
   - Pastikan seluruh angka nominal Rupiah dan angka waktu (`WIB`) memakai `tabular-nums` agar rata kanan di tabel tidak bergeser.
   - Periksa kontras teks badge (`StatusBadge.tsx`) serta label `aria-label` untuk semua tombol ikon-only (`X`, `Menu`, `Eye`, `Trash2`).
2. **Uji Responsivitas Browser (Desktop `1440px`, Tablet `768px`, Mobile `375px`):**
   - Uji *Mobile Drawer Sidebar* di semua halaman (`/`, `/absensi`, `/sales`, `/scm`, `/finance`, `/hr`, `/users`, `/panduan`).
   - Pastikan tabel lebar di mobile bisa di-scroll horizontal mulus tanpa membuat halaman ikut overflow horizontal.
   - Uji seluruh `<Modal>` ditutup lewat klik di luar kotak, tombol `Escape`, dan tombol `X`, serta tetap mengunci penutupan saat mutasi sedang loading.
3. **Verifikasi Otomatis:**
   - Jalankan `npm run typecheck`, `npm run lint`, dan `npm run test`.
   - Uji semua halaman langsung lewat `npm run dev` pada mode desktop & mobile preview.

---

## Lampiran Detail 1: Matriks Responsivitas Lintas Layar (`375px` Mobile, `768px` Tablet, `1440px` Desktop)

| Area / Halaman | Masalah Sebelumnya di Layar Sempit | Target Perbaikan Responsif |
| :--- | :--- | :--- |
| **`AppLayout` Sidebar & Topbar** | Sidebar `w-64` tampil permanen menempel sehingga area konten di HP terhimpit | Desktop `lg:flex` permanen; `< lg` pakai **Mobile Drawer** + tombol hamburger; topbar clock ringkas (`hidden sm:inline` untuk tanggal); user info `truncate` + `p-4 sm:p-6` |
| **Header & Tab Semua Modul** | Barisan tab & filter memanjang atau terpotong tanpa scroll halus di HP | `<Tabs>` pakai `overflow-x-auto no-scrollbar`; `PageHeader` `flex-col sm:flex-row` dengan action button wrap rapi |
| **Seluruh `<Modal>` & `ConfirmDialog`** | Tombol footer `justify-end` bisa sempit di `375px`, grid form 2–3 kolom menumpuk terlalu sempit | Grid form pakai `grid-cols-1 sm:grid-cols-2` / `sm:grid-cols-3`; footer tombol `flex-col-reverse gap-2 sm:flex-row sm:justify-end` (`w-full sm:w-auto`) |
| **`DataTable` & Filter Bar** | Footer pagination & input filter tanggal/status rapat di layar kecil | Search & filter stack (`flex-col sm:flex-row`), cell padding `px-3 py-2.5 sm:px-4 sm:py-3`, tabel `overflow-x-auto`, footer pagination `flex-col gap-2 sm:flex-row` |
| **SCM `KanbanTab.tsx`** | Drag-and-drop HTML5 tidak berjalan mulus di layar sentuh HP/tablet | Kolom Kanban scroll horizontal rapi (`min-w-[260px] snap-x`), tombol **Tahap Berikutnya** cukup besar untuk sentuhan (`py-2`), plus badge jumlah order per kolom |
| **Grafik Recharts (`/` & `/sales`)** | Label sumbu & tinggi grafik terlalu tinggi/sempit di layar HP | Container grafik `h-64 sm:h-72 lg:h-80`, ukuran font tick menyesuaikan, kartu KPI `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4` |
| **Absensi `/absensi` & `/users`** | Kartu absensi & matriks permission role padat di HP | Banner absensi `flex-col sm:flex-row`, 5 kartu ringkasan `grid-cols-2 sm:grid-cols-3 lg:grid-cols-5`, matriks permission scroll horizontal aman |

---

## Lampiran Detail 2: Checklist Loader / Spinner (`LoadingButton`) di Seluruh Aksi Mutasi

Setiap aksi yang memanggil API (`useMutation`) atau membaca GPS wajib menampilkan `Loader2` (`animate-spin`), mengubah label menjadi kalimat proses singkat, serta menonaktifkan tombol (anti *double-submit*):

- **Login (`/login`):**
  - Tombol `Masuk` → `Memeriksa...` + spinner; seluruh tombol akun login cepat ikut `disabled` saat `loginMutation.isPending`.
- **Dasbor Utama (`/`) & Absensi (`/absensi`):**
  - Tombol **Absen Masuk** & **Absen Pulang** → `Mengambil lokasi...` / `Mencatat...` + spinner; nonaktif selama pembacaan GPS + mutasi berlangsung.
  - Modal **Catat Izin / Sakit / Alpa** → tombol `Simpan Status` (`Menyimpan...` + spinner).
  - Modal **Pengaturan Jam Kerja & Radius** → tombol `Simpan Pengaturan` + tombol **Ambil Lokasi Saat Ini** (spinner saat membaca GPS).
- **Sales (`/sales`):**
  - Modal Buat Pesanan: tombol **Pakai Pelanggan Ini** (inline customer) & tombol **Simpan Pesanan** (`Menyimpan...` + spinner).
  - Modal Produk & BOM: tombol **Simpan Produk**; Modal Pelanggan: tombol **Simpan Pelanggan**; Modal Batal Order: tombol **Konfirmasi Batalkan**.
  - Aksi **Aktifkan / Nonaktifkan Produk & Pelanggan** (`ConfirmDialog` + `ActionMenu`): `Memproses...` + spinner.
- **SCM (`/scm`):**
  - Kartu Kanban: lacak `advancingOrderId` agar tombol **Tahap Berikutnya** menampilkan spinner **khusus pada kartu yang sedang diproses** (bukan mengunci kartu lain atau tampil pasif tanpa spinner).
  - Modal Transisi Status (`Karantina`, `Siap_Kirim`, `Dikirim`): tombol **Konfirmasi Pindah Status** (`Memproses...` + spinner).
  - Tab BOM & PO: tombol **Buat PO Supplier**; aksi **Tandai Diterima / Selesai** pada PO (indikator loading + disable saat mutasi).
  - Tab Stok & Master: tombol **Tambah Stok Online**, **Simpan Bahan Baku**, **Simpan Supplier**, dan `ConfirmDialog` Nonaktifkan.
- **Finance (`/finance`):**
  - Modal Verifikasi Pembayaran: tombol **Simpan Verifikasi** (`Mengunggah & memverifikasi...` + spinner saat upload file ke Supabase Storage).
  - Modal Biaya (`ExpenseFormModal`): tombol **Simpan Biaya**; `ConfirmDialog` **Hapus Biaya**: spinner + disable.
- **HR (`/hr`) & Manajemen Pengguna (`/users`):**
  - `EmployeeFormModal`: tombol **Simpan Pegawai / Simpan Perubahan** (`Menyimpan...` + spinner).
  - Tab Payroll: tombol **Simpan Catatan Payroll** & `ConfirmDialog` **Hapus Catatan Payroll**.
  - Halaman `/users`: tombol **Simpan Hak Akses Role**, **Simpan Override User**, **Reset Kata Sandi**, **Simpan Akun**, dan **Aktifkan / Nonaktifkan Akun** (`Loader2` + disable).

