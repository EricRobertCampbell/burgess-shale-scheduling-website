# Burgess Shale guiding schedule

Internal, password-protected schedule for Burgess Shale guiding. Guest bookings stay in Checkfront. This site copies hike dates in, records guide availability, and lets organizers assign teams.

## Local development

```bash
pnpm install
pnpm --filter shared build
pnpm --filter calendar build
pnpm dev
```

Open [http://localhost:5174](http://localhost:5174). Port 5173 is avoided because it is often already in use; Vite is pinned to 5174.

If `DATABASE_URL` is empty, the API uses an embedded Postgres-compatible database in `.data/pglite`.

Default local admin, used only when the roster is empty:

- Email: `admin@burgess-shale.local`
- Password: `ChangeMeNow1`

Copy `.env.example` to `.env` to point at Neon, Checkfront, and email.

## Roles

- **User**: own schedule and availability
- **Organizer**: assign people, see all calendars, can also be scheduled
- **Admin**: roster, permissions, Checkfront sync

## Deploy

- Database: Neon Postgres (`DATABASE_URL`)
- App and daily cron: Render, using `render.yaml`

The daily job syncs Checkfront and emails each person a digest of schedule changes.

To deploy:

1. Create a Neon project and copy the Postgres connection string.
2. Create a Render Blueprint from this repo, or create a Web Service plus Cron Job from `render.yaml`.
3. Set `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `APP_URL`, and optionally Checkfront and Resend keys.
4. After the first boot, sign in as the admin and invite the roster.

The live site is [https://burgess-shale-schedule.onrender.com](https://burgess-shale-schedule.onrender.com). The Render web service is on the Free plan until a billing card is added; Starter and the daily cron job both require payment information. Checkfront still uses the stub schedule until API credentials are set.
