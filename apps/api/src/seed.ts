import { eq } from "drizzle-orm";
import { env } from "./env.js";
import { hashPassword } from "./crypto.js";
import { getDb } from "./db/client.js";
import { users } from "./db/schema.js";
import { syncCheckfrontHikes } from "./services.js";

export async function seedIfNeeded() {
  const db = await getDb();
  const existing = await db.select().from(users);
  if (existing.length === 0) {
    await db.insert(users).values({
      email: env.adminEmail.toLowerCase(),
      name: env.adminName,
      passwordHash: await hashPassword(env.adminPassword),
      role: "admin",
      organization: "Burgess Shale Geoscience Foundation",
      active: true,
    });
    console.log(`Seeded admin ${env.adminEmail}`);
  } else {
    const [admin] = await db
      .select()
      .from(users)
      .where(eq(users.email, env.adminEmail.toLowerCase()));
    if (admin && !admin.passwordHash) {
      await db
        .update(users)
        .set({ passwordHash: await hashPassword(env.adminPassword) })
        .where(eq(users.id, admin.id));
    }
  }
  await syncCheckfrontHikes();
}
