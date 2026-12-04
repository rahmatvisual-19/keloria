# Entity Relationship Diagram (ERD) — Kelo-ERP

Diagram berikut merangkum **24 tabel** dalam `prisma/schema.prisma` untuk UMKM Keloria (termasuk Modul 07 Absensi Kehadiran, `user_permissions`, dan `activity_logs`).

```mermaid
erDiagram
    roles ||--o{ users : "memiliki"
    roles ||--o{ role_permissions : "mengatur"
    modules ||--o{ role_permissions : "dicakup"
    users ||--o{ user_permissions : "izin khusus"
    modules ||--o{ user_permissions : "di-override"
    users ||--o{ session_logs : "login"
    users ||--o{ activity_logs : "audit aktivitas"
    users ||--o{ payrolls : "menerima / mencatat"
    users ||--o{ attendances : "absensi harian / dicatat manual"

    customers ||--o{ orders : "memesan"
    users ||--o{ orders : "membuat"
    orders ||--o{ order_items : "berisi"
    products ||--o{ order_items : "dipesan"
    orders ||--o{ order_status_logs : "riwayat status"
    users ||--o{ order_status_logs : "mengubah"

    products ||--o{ product_bom : "komposisi"
    materials ||--o{ product_bom : "dibutuhkan"

    orders ||--o{ purchase_orders : "memicu PO bahan"
    suppliers ||--o{ purchase_orders : "memasok"
    users ||--o{ purchase_orders : "membuat"
    purchase_orders ||--o{ purchase_order_items : "rincian bahan"
    materials ||--o{ purchase_order_items : "dipesan"

    orders ||--o{ invoices : "tagihan DP/Pelunasan/Full"
    invoices ||--o{ invoice_payments : "pembayaran"
    users ||--o{ invoice_payments : "memverifikasi"

    purchase_orders ||--o| expenses : "biaya otomatis saat Diterima"
    users ||--o{ expenses : "mencatat"

    attendance_settings {
        int setting_id PK
        string work_start_time
        string work_end_time
        int late_tolerance_minutes
        int early_leave_tolerance_minutes
        decimal office_lat
        decimal office_lng
        int radius_meters
    }

    document_sequences {
        string seq_key PK
        int last_number
    }
```

## Pengelompokan 24 Tabel per Modul

1. **Akses, RBAC & Audit (7 tabel):** `roles`, `modules`, `role_permissions`, `user_permissions`, `users` (dilengkapi `start_date` & `end_date`), `session_logs`, `activity_logs`.
2. **Human Resources (1 tabel):** `payrolls` (berelasi ke `users` sebagai penerima & pencatat).
3. **Absensi Kehadiran (2 tabel):** `attendances` (`UNIQUE(user_id, attendance_date)`), `attendance_settings` (singleton konfigurasi jam kerja, toleransi ±30 menit, dan titik koordinat kantor).
4. **Sales & Marketing (5 tabel):** `customers`, `products`, `orders`, `order_items`, `order_status_logs`.
5. **Supply Chain Management (5 tabel):** `materials`, `product_bom`, `suppliers`, `purchase_orders`, `purchase_order_items`.
6. **Finance & Accounting (3 tabel):** `invoices`, `invoice_payments`, `expenses`.
7. **Utilitas Penomoran (1 tabel):** `document_sequences`.

## Ringkasan Keputusan Skema

- Semua nominal uang menggunakan `Decimal(12, 2)` (tidak pernah `Float`), koordinat GPS memakai `Decimal(10, 7)`, dan kuantitas BOM memakai `Decimal(12, 4)`.
- Relasi transaksi memakai `onDelete: Restrict` untuk mencegah kehilangan histori keuangan, pesanan, maupun kehadiran (`product_bom` ke `products` memakai `Cascade`).
- `users` (`status: Nonaktif`), `products` (`is_active: false`), `customers` (`is_active: false`), `materials`, dan `suppliers` menggunakan **soft-delete**.
- `expenses.po_id` bertipe `unique` (nullable) untuk menjamin pembuatan biaya otomatis `Pembelian Supplier` saat PO `Diterima` bersifat **idempoten** (tidak pernah dobel).
- `attendances` memakai constraint unik `(user_id, attendance_date)` (tanggal WIB `Asia/Jakarta`) dan terpisah dari perhitungan `payrolls`.
- `document_sequences` menjamin penomoran dokumen (`ORD-YYYYMM-0001`, `INV-YYYYMM-0001`, `PO-YYYYMM-0001`) aman dari race condition di dalam `prisma.$transaction`.
