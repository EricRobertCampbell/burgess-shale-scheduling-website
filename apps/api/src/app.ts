import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  acceptInviteSchema,
  assignmentCreateSchema,
  availabilityUpdateSchema,
  canManageSchedule,
  inviteUserSchema,
  loginSchema,
  updateUserSchema,
  type AvailabilityStatus,
} from "@burgess/shared";
import {
  clearSessionCookie,
  createSession,
  destroySession,
  loadUserFromRequest,
  requireRole,
  requireUser,
  setSessionCookie,
  type AppEnv,
} from "./auth.js";
import { createToken, hashPassword, hashToken, verifyPassword } from "./crypto.js";
import { getDb } from "./db/client.js";
import {
  assignments,
  availability,
  hikes,
  invites,
  notifications,
  users,
} from "./db/schema.js";
import { env } from "./env.js";
import { sendMail } from "./mail.js";
import {
  assignmentWarnings,
  calendarForUser,
  getHikeByEventNumber,
  hikeDate,
  listHikesForViewer,
  listOrganizerBoard,
  recordChange,
  syncCheckfrontHikes,
  toPublicUser,
  unreadNotifications,
} from "./services.js";

export const app = new Hono<AppEnv>();

app.use(
  "/api/*",
  cors({
    origin: env.appUrl,
    credentials: true,
  }),
);

app.get("/api/health", (c) => c.json({ ok: true }));

app.post("/api/internal/daily", async (c) => {
  const secret = c.req.header("x-cron-secret");
  if (secret !== env.cronSecret) return c.json({ error: "Not allowed" }, 403);
  const { runDailyJobs } = await import("./jobs/runDaily.js");
  const result = await runDailyJobs();
  return c.json(result);
});

app.post("/api/auth/login", async (c) => {
  const body = loginSchema.parse(await c.req.json());
  const db = await getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, body.email.toLowerCase()));
  if (!user?.passwordHash || !user.active) {
    return c.json({ error: "Invalid email or password" }, 401);
  }
  const ok = await verifyPassword(body.password, user.passwordHash);
  if (!ok) return c.json({ error: "Invalid email or password" }, 401);
  const token = await createSession(user.id);
  setSessionCookie(c, token);
  return c.json({ user: toPublicUser(user) });
});

app.post("/api/auth/logout", async (c) => {
  await destroySession(c);
  clearSessionCookie(c);
  return c.json({ ok: true });
});

app.get("/api/auth/me", async (c) => {
  const user = await loadUserFromRequest(c);
  if (!user) return c.json({ user: null });
  return c.json({ user });
});

app.post("/api/auth/accept-invite", async (c) => {
  const body = acceptInviteSchema.parse(await c.req.json());
  const db = await getDb();
  const [invite] = await db
    .select()
    .from(invites)
    .where(eq(invites.tokenHash, hashToken(body.token)));
  if (!invite || invite.acceptedAt || invite.expiresAt.getTime() < Date.now()) {
    return c.json({ error: "Invite is invalid or expired" }, 400);
  }
  const [user] = await db.select().from(users).where(eq(users.id, invite.userId));
  if (!user) return c.json({ error: "Invite is invalid or expired" }, 400);
  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(body.password),
      name: body.name ?? user.name,
      active: true,
    })
    .where(eq(users.id, user.id));
  await db
    .update(invites)
    .set({ acceptedAt: new Date() })
    .where(eq(invites.id, invite.id));
  const token = await createSession(user.id);
  setSessionCookie(c, token);
  const [updated] = await db.select().from(users).where(eq(users.id, user.id));
  return c.json({ user: toPublicUser(updated!) });
});

app.use("/api/*", requireUser);

app.get("/api/notifications", async (c) => {
  const user = c.get("user");
  const rows = await unreadNotifications(user.id);
  return c.json({
    notifications: rows.map((row) => ({
      id: row.id,
      message: row.message,
      createdAt: row.createdAt.toISOString(),
      readAt: row.readAt?.toISOString() ?? null,
    })),
  });
});

app.post("/api/notifications/read", async (c) => {
  const user = c.get("user");
  const db = await getDb();
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(eq(notifications.userId, user.id));
  return c.json({ ok: true });
});

app.get("/api/calendar", async (c) => {
  const user = c.get("user");
  const from = c.req.query("from");
  const to = c.req.query("to");
  const userId = c.req.query("userId") ?? user.id;
  if (!from || !to) return c.json({ error: "from and to are required" }, 400);
  if (userId !== user.id && !canManageSchedule(user.role) && user.role !== "admin") {
    return c.json({ error: "Not allowed" }, 403);
  }
  if (user.role === "user" && userId !== user.id) {
    return c.json({ error: "Not allowed" }, 403);
  }
  const days = await calendarForUser(userId, from, to);
  return c.json({ days });
});

app.put("/api/availability", async (c) => {
  const user = c.get("user");
  const body = availabilityUpdateSchema.parse(await c.req.json());
  const db = await getDb();
  const [existing] = await db
    .select()
    .from(availability)
    .where(and(eq(availability.userId, user.id), eq(availability.date, body.date)));
  if (body.status === null) {
    if (existing) {
      await db.delete(availability).where(eq(availability.id, existing.id));
    }
  } else if (existing) {
    await db
      .update(availability)
      .set({ status: body.status })
      .where(eq(availability.id, existing.id));
  } else {
    await db.insert(availability).values({
      userId: user.id,
      date: body.date,
      status: body.status,
    });
  }
  return c.json({ ok: true, status: body.status as AvailabilityStatus | null });
});

app.get("/api/hikes", async (c) => {
  const user = c.get("user");
  return c.json({ hikes: await listHikesForViewer(user) });
});

app.get("/api/hikes/:eventNumber", async (c) => {
  const user = c.get("user");
  const eventNumber = Number(c.req.param("eventNumber"));
  const hike = await getHikeByEventNumber(eventNumber, user);
  if (!hike) return c.json({ error: "Hike not found" }, 404);
  return c.json({ hike });
});

app.get("/api/calendars", requireRole("organizer", "admin"), async (c) => {
  return c.json(await listOrganizerBoard());
});

app.get("/api/calendars/:userId", requireRole("organizer", "admin"), async (c) => {
  const db = await getDb();
  const userId = c.req.param("userId");
  if (!userId) return c.json({ error: "Person not found" }, 404);
  const [person] = await db.select().from(users).where(eq(users.id, userId));
  if (!person) return c.json({ error: "Person not found" }, 404);
  const from = c.req.query("from") ?? `${new Date().getFullYear()}-01-01`;
  const to = c.req.query("to") ?? `${new Date().getFullYear()}-12-31`;
  return c.json({
    person: toPublicUser(person),
    days: await calendarForUser(person.id, from, to),
  });
});

app.get("/api/organization", requireRole("organizer", "admin"), async (c) => {
  const db = await getDb();
  const board = await listOrganizerBoard();
  const allAssignments = await db.select().from(assignments);
  const hikeRows = await db.select().from(hikes);
  return c.json({
    ...board,
    assignments: allAssignments,
    hikeDetails: hikeRows.map((hike) => ({
      id: hike.id,
      eventNumber: hike.eventNumber,
      title: hike.title,
      date: hikeDate(hike.startAt),
    })),
  });
});

app.post("/api/organization/assignments", requireRole("organizer", "admin"), async (c) => {
  const actor = c.get("user");
  const body = assignmentCreateSchema.parse(await c.req.json());
  const warning = await assignmentWarnings(body.userId, body.hikeId);
  if (warning.reasons.length > 0 && !body.confirmWarning) {
    return c.json({ warning }, 409);
  }
  const db = await getDb();
  const [hike] = await db.select().from(hikes).where(eq(hikes.id, body.hikeId));
  const [person] = await db.select().from(users).where(eq(users.id, body.userId));
  if (!hike || !person) return c.json({ error: "Hike or person not found" }, 404);
  if (body.role === "main_leader") {
    const existingLead = await db
      .select()
      .from(assignments)
      .where(and(eq(assignments.hikeId, body.hikeId), eq(assignments.role, "main_leader")));
    if (existingLead.length > 0) {
      return c.json({ error: "This hike already has a Main Leader" }, 400);
    }
  }
  await db.insert(assignments).values({
    hikeId: body.hikeId,
    userId: body.userId,
    role: body.role,
  });
  await recordChange(
    person.id,
    `${actor.name} assigned you as ${body.role.replaceAll("_", " ")} on hike #${hike.eventNumber} (${hike.title}).`,
    hike.id,
  );
  return c.json({ ok: true, warning });
});

app.delete("/api/organization/assignments/:id", requireRole("organizer", "admin"), async (c) => {
  const actor = c.get("user");
  const db = await getDb();
  const [row] = await db
    .select()
    .from(assignments)
    .where(eq(assignments.id, c.req.param("id") ?? ""));
  if (!row) return c.json({ error: "Assignment not found" }, 404);
  const [hike] = await db.select().from(hikes).where(eq(hikes.id, row.hikeId));
  await db.delete(assignments).where(eq(assignments.id, row.id));
  if (hike) {
    await recordChange(
      row.userId,
      `${actor.name} removed you from hike #${hike.eventNumber} (${hike.title}).`,
      hike.id,
    );
  }
  return c.json({ ok: true });
});

app.get("/api/admin/users", requireRole("admin"), async (c) => {
  const db = await getDb();
  const rows = await db.select().from(users);
  return c.json({ users: rows.map(toPublicUser) });
});

app.post("/api/admin/users", requireRole("admin"), async (c) => {
  const body = inviteUserSchema.parse(await c.req.json());
  const db = await getDb();
  const email = body.email.toLowerCase();
  const [existing] = await db.select().from(users).where(eq(users.email, email));
  if (existing) return c.json({ error: "That email is already on the roster" }, 400);
  const [created] = await db
    .insert(users)
    .values({
      email,
      name: body.name,
      role: body.role,
      organization: body.organization ?? "Burgess Shale Geoscience Foundation",
      active: true,
    })
    .returning();
  const token = createToken();
  await db.insert(invites).values({
    userId: created!.id,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
  });
  const inviteUrl = `${env.appUrl}/invite/${token}`;
  await sendMail({
    to: email,
    subject: "You're invited to the Burgess Shale guiding schedule",
    text: `Hello ${body.name},\n\nSet your password and join the schedule:\n${inviteUrl}\n`,
  });
  return c.json({ user: toPublicUser(created!), inviteUrl });
});

app.patch("/api/admin/users/:id", requireRole("admin"), async (c) => {
  const body = updateUserSchema.parse(await c.req.json());
  const db = await getDb();
  const [updated] = await db
    .update(users)
    .set(body)
    .where(eq(users.id, c.req.param("id") ?? ""))
    .returning();
  if (!updated) return c.json({ error: "Person not found" }, 404);
  return c.json({ user: toPublicUser(updated) });
});

app.post("/api/admin/sync", requireRole("admin"), async (c) => {
  const changed = await syncCheckfrontHikes();
  return c.json({ changed });
});
