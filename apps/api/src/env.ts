import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), "../../.env") });
config();

export const env = {
  port: Number(process.env.PORT ?? 3001),
  databaseUrl: (process.env.DATABASE_URL ?? "").replace(/^"|"$/g, ""),
  sessionSecret: process.env.SESSION_SECRET ?? "dev-session-secret-change-me",
  adminEmail: process.env.ADMIN_EMAIL ?? "admin@burgess-shale.local",
  adminPassword: process.env.ADMIN_PASSWORD ?? "ChangeMeNow1",
  adminName: process.env.ADMIN_NAME ?? "Site Admin",
  checkfrontHost: process.env.CHECKFRONT_HOST ?? "",
  checkfrontApiKey: process.env.CHECKFRONT_API_KEY ?? "",
  checkfrontApiSecret: process.env.CHECKFRONT_API_SECRET ?? "",
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  mailFrom: process.env.MAIL_FROM ?? "schedule@burgess-shale.local",
  appUrl: process.env.APP_URL ?? "http://localhost:5174",
  cronSecret: process.env.CRON_SECRET ?? "dev-cron-secret",
  isProd: process.env.NODE_ENV === "production",
};
