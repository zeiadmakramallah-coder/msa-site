# MSA Scalable Photo Gallery

Production-ready Next.js 14 gallery stack for large event albums with:

- Event-first browsing (`/gallery`)
- Filter/sort API + infinite scrolling
- Virtualized event photo browsing (`/gallery/[slug]`)
- Public original-photo download via short-lived signed URLs
- Admin dashboard (`/admin/gallery`) with allowlisted email + password auth
- Multipart uploads to S3 + async processing queue
- Bulk import CLI (`scripts/import-events.mjs`)
- File-backed datastore by default (`.data/gallery.json`)
- Prisma/Postgres schema included for future migration

## Quick Start

1. Install dependencies:

```bash
npm install
```

2. Copy env template and fill secrets:

```bash
cp .env.example .env
```

3. Start development server (no Postgres required):

```bash
npm run dev
```

The app will bootstrap its local JSON datastore at:

- `.data/gallery.json`

Minimum env values for local admin access:

- `ADMIN_EMAIL_ALLOWLIST=you@example.com`
- `ADMIN_LOGIN_PASSWORD=your-password`
- `ADMIN_API_TOKEN=long-random-token`
- `NEXTAUTH_SECRET=long-random-secret` (used for signing admin cookie)
- `STORAGE_BACKEND=local`
- `PROCESS_UPLOAD_INLINE=true` (process photo variants immediately without queue worker)

For pure local testing with no AWS, keep:

- `STORAGE_BACKEND=local`
- `AWS_S3_BUCKET` empty
- `AWS_ACCESS_KEY_ID` empty
- `AWS_SECRET_ACCESS_KEY` empty

## Optional Prisma/Postgres Later

Prisma files are already included in `prisma/`. When you decide to move to Postgres:

```bash
npm run prisma:migrate
npm run prisma:seed
```

## Key Routes

- Public:
  - `/gallery`
  - `/gallery/[slug]`
- Admin:
  - `/login`
  - `/admin/gallery`
  - `POST /api/admin/session/login`
  - `POST /api/admin/session/logout`
  - `POST /api/admin/upload-jobs/process-pending`
- API:
  - `GET /api/gallery/events`
  - `GET /api/gallery/events/[slug]/photos`
  - `GET /api/gallery/filters`
  - `GET /api/gallery/photos/[photoId]/original-link`
  - `POST /api/admin/events`
  - `PATCH /api/admin/events/[eventId]`
  - `POST /api/admin/events/[eventId]/uploads/initiate`
  - `POST /api/admin/events/[eventId]/uploads/complete`
  - `POST /api/admin/events/[eventId]/uploads/local`
  - `POST /api/admin/import`

## Bulk Import CLI

```bash
npm run import:events -- \
  --manifest ./manifest.csv \
  --api http://localhost:3000 \
  --token "$ADMIN_API_TOKEN" \
  --concurrency 3
```

Manifest columns:

- `event_title`
- `team_slug`
- `event_date` (`YYYY-MM-DD`)
- `academic_year` (`YYYY-YYYY`)
- `file_path`

## Auth Behavior (No DB Mode)

- Login is cookie-based using allowlisted email + password.
- API also accepts `Authorization: Bearer $ADMIN_API_TOKEN` for CLI/automation.
- OTP/email-link auth remains a future enhancement for Postgres mode.

## Worker

The image processor entrypoint is:

- `workers/lambda-image-processor/index.mjs`

Wire this lambda to your SQS upload queue and set the same environment variables used by the app.

## S3 CORS Requirement

Multipart uploads need the `ETag` response header exposed to the browser. Add bucket CORS rules that allow:

- Methods: `PUT`, `POST`, `GET`, `HEAD`
- Headers: `*`
- Exposed headers: `ETag`
