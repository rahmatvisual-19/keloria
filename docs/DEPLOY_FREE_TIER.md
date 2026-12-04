# Panduan Deploy Free / Student Tier — Kelo-ERP

Kelo-ERP dirancang ringan agar dapat dijalankan gratis pada tier pelajar/UMKM menggunakan **Vercel / Render / Railway** untuk aplikasi Next.js dan **Supabase** (PostgreSQL + Storage) atau **Neon**.

---

## 1. Menyiapkan Database PostgreSQL & Storage (Supabase)

1. Buat proyek baru di [Supabase](https://supabase.com) (atau [Neon](https://neon.tech) untuk DB saja). Pilih region terdekat (misal Singapore `ap-southeast-1` / Tokyo `ap-northeast-1`).
2. Salin connection string PostgreSQL dari menu **Connect**:
   - `DATABASE_URL`: URI **Transaction Pooler** (port `6543` dengan `?pgbouncer=true`).
   - `DIRECT_URL`: URI **Direct / Session Pooler** (port `5432`).
3. Buat **Private Bucket** untuk bukti bayar di **Supabase Dashboard → Storage → New bucket**:
   - Nama bucket: **`payment-proofs`**
   - Matikan opsi **Public bucket** (harus *Private*).
4. Ambil kredensial API di **Supabase Dashboard → Project Settings → API**:
   - `SUPABASE_URL`: **Project URL** (`https://[PROJECT-REF].supabase.co`).
   - `SUPABASE_SERVICE_ROLE_KEY`: key **`sb_secret_...`** (bagian *Secret keys*) atau legacy **`service_role`** JWT (*jangan* memakai `sb_publishable_...` / `anon`).
5. Dari komputer lokal (dengan `.env` mengarah ke `DATABASE_URL` & `DIRECT_URL` Supabase), terapkan skema & seed awal:
   ```bash
   npx prisma db push
   npm run db:generate
   npm run db:seed
   ```
6. **Segera login sebagai `owner` (password seed: `owner123`) dan ganti password awal!**

---

## 2. Deploy Aplikasi Next.js (Vercel / Render / Railway)

### Opsi A: Satu Domain (Direkomendasikan — Vercel / Render)
Setel variabel lingkungan berikut di dashboard platform:

| Variabel | Nilai Produksi |
|---|---|
| `DATABASE_URL` | Connection string Transaction Pooler Supabase (`?pgbouncer=true`) |
| `DIRECT_URL` | Connection string Direct / Session Pooler Supabase (port `5432`) |
| `JWT_SECRET` | String acak kriptografis minimal 32 karakter (`openssl rand -hex 32`) |
| `JWT_EXPIRES_IN` | `8h` |
| `COOKIE_NAME` | `kelo_session` |
| `COOKIE_SAME_SITE` | `lax` *(karena frontend & API berada di satu domain)* |
| `CLIENT_ORIGIN` | `https://kelo-erp.domainanda.com` *(tanpa trailing slash)* |
| `NEXT_PUBLIC_API_BASE_URL` | *(kosongkan agar request memakai origin yang sama)* |
| `STORAGE_DRIVER` | `supabase` |
| `SUPABASE_URL` | `https://[PROJECT-REF].supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Key `sb_secret_...` atau legacy `service_role` *(hanya di server)* |
| `SUPABASE_STORAGE_BUCKET` | `payment-proofs` |
| `NODE_ENV` | `production` |

### Opsi B: Frontend & API di Domain Berbeda (Lintas Domain)
Jika Anda memisahkan deployment frontend (`https://app.keloria.id`) dan API (`https://api.keloria.id`):
- Setel `COOKIE_SAME_SITE="none"` (cookie otomatis diberi flag `Secure` di HTTPS).
- Setel `CLIENT_ORIGIN="https://app.keloria.id"` pada server API agar header CORS (`Access-Control-Allow-Origin` + `Allow-Credentials: true`) dan pemeriksaan CSRF header `Origin` di `proxy.ts` cocok.
- Setel `NEXT_PUBLIC_API_BASE_URL="https://api.keloria.id"` pada frontend.

---

## 3. Penyimpanan Bukti Bayar (`lib/storage.ts`)

- Implementasi default (`STORAGE_DRIVER="supabase"`) mengunggah file bukti bayar (`.jpg`, `.jpeg`, `.png`, `.pdf`, maks **2 MB**) ke **private bucket Supabase Storage** (`proofs/<uuid>.<ext>`) dan membacanya kembali melalui endpoint terautentikasi `GET /api/v1/finance/payments/:id/proof`.
- `lib/storage.ts` mendukung key format baru **`sb_secret_...`** (header `apikey`) maupun legacy **`service_role`** JWT (`Authorization: Bearer` + `apikey`).
- Karena file disimpan di Supabase Storage (bukan disk container), deployment di platform serverless seperti **Vercel** aman dan persisten.
- Opsi `STORAGE_DRIVER="local"` (`UPLOAD_DIR="./storage/uploads"`) tetap tersedia sebagai fallback bila menjalankan di VPS/lokal tanpa Supabase Storage.

---

## 4. Keterbatasan Rate-Limit & Backup Database

- **Rate-limit login (`lib/rate-limit.ts`):** Memakai `Map` in-memory (5 percobaan/menit/IP). Pada serverless/multi-instance, counter tidak terbagi antar instance dan ter-reset saat cold start. Untuk perlindungan produksi skala besar, migrasikan ke **Upstash Redis**.
- **Backup otomatis PostgreSQL:**
  - Supabase menyediakan snapshot harian otomatis sesuai tier proyek.
  - Untuk backup tambahan mandiri, jadwalkan `scripts/backup-db.sh` (Linux/macOS) atau `scripts/backup-db.ps1` (Windows) berbasis `pg_dump`.
