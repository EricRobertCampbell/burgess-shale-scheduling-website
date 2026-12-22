import { eq, inArray } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { scheduleChanges } from "../db/schema.js";
import { sendMail } from "../mail.js";
import { pendingDigestChanges, syncCheckfrontHikes } from "../services.js";

export async function runDailyJobs() {
  const synced = await syncCheckfrontHikes();
  const pending = await pendingDigestChanges();
  const byUser = new Map<string, { email: string; name: string; lines: string[]; ids: string[] }>();
  for (const row of pending) {
    const current = byUser.get(row.user.id) ?? {
      email: row.user.email,
      name: row.user.name,
      lines: [],
      ids: [],
    };
    current.lines.push(`- ${row.change.summary}`);
    current.ids.push(row.change.id);
    byUser.set(row.user.id, current);
  }

  const db = await getDb();
  for (const entry of byUser.values()) {
    await sendMail({
      to: entry.email,
      subject: "Your Burgess Shale schedule changed",
      text: `Hello ${entry.name},\n\nHere are the latest changes to your guiding schedule:\n\n${entry.lines.join("\n")}\n`,
    });
    if (entry.ids.length > 0) {
      await db
        .update(scheduleChanges)
        .set({ digestedAt: new Date() })
        .where(inArray(scheduleChanges.id, entry.ids));
    }
  }

  return { synced, emails: byUser.size };
}

export async function markDigested(ids: string[]) {
  if (ids.length === 0) return;
  const db = await getDb();
  await db
    .update(scheduleChanges)
    .set({ digestedAt: new Date() })
    .where(inArray(scheduleChanges.id, ids));
}

void eq;
