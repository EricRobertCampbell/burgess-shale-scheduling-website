import { eq } from "drizzle-orm";
import type { Context, Next } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Role, SessionUser } from "@burgess/shared";
import { createToken, hashToken } from "./crypto.js";
import { getDb } from "./db/client.js";
import { sessions, users } from "./db/schema.js";
import { toPublicUser } from "./services.js";

const COOKIE = "bs_session";

export type AppEnv = {
  Variables: {
    user: SessionUser;
  };
};

export async function createSession(userId: string): Promise<string> {
  const db = await getDb();
  const token = createToken();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14);
  await db.insert(sessions).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
  });
  return token;
}

export function setSessionCookie(c: Context, token: string) {
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export function clearSessionCookie(c: Context) {
  deleteCookie(c, COOKIE, { path: "/" });
}

export async function loadUserFromRequest(c: Context): Promise<SessionUser | null> {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const db = await getDb();
  const [session] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, hashToken(token)));
  if (!session || session.expiresAt.getTime() < Date.now()) return null;
  const [user] = await db.select().from(users).where(eq(users.id, session.userId));
  if (!user || !user.active || !user.passwordHash) return null;
  return toPublicUser(user);
}

export async function destroySession(c: Context) {
  const token = getCookie(c, COOKIE);
  if (!token) return;
  const db = await getDb();
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export async function requireUser(c: Context<AppEnv>, next: Next) {
  const user = await loadUserFromRequest(c);
  if (!user) return c.json({ error: "Sign in required" }, 401);
  c.set("user", user);
  await next();
}

export function requireRole(...roles: Role[]) {
  return async (c: Context<AppEnv>, next: Next) => {
    const user = c.get("user");
    if (!roles.includes(user.role)) return c.json({ error: "Not allowed" }, 403);
    await next();
  };
}
