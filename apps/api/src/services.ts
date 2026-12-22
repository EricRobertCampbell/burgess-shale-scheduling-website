import { and, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import {
  canManageSchedule,
  dayColor,
  type AssignmentRole,
  type AvailabilityStatus,
  type CalendarDay,
  type HikeDetail,
  type HikeSummary,
  type PublicUser,
  type Role,
  type SessionUser,
} from "@burgess/shared";
import { getDb } from "./db/client.js";
import {
  assignments,
  availability,
  guests,
  hikes,
  notifications,
  scheduleChanges,
  users,
} from "./db/schema.js";
import { createCheckfrontClient } from "./checkfront.js";

export function toPublicUser(row: typeof users.$inferSelect): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as Role,
    organization: row.organization,
    active: row.active,
  };
}

export function hikeDate(startAt: Date): string {
  return startAt.toLocaleDateString("en-CA", { timeZone: "America/Edmonton" });
}

function toHikeSummary(
  hike: typeof hikes.$inferSelect,
  assignedCount: number,
): HikeSummary {
  return {
    id: hike.id,
    eventNumber: hike.eventNumber,
    title: hike.title,
    hikeType: hike.hikeType,
    startAt: hike.startAt.toISOString(),
    endAt: hike.endAt.toISOString(),
    location: hike.location,
    guestCount: hike.guestCount,
    assignedCount,
  };
}

export async function recordChange(userId: string, summary: string, hikeId?: string) {
  const db = await getDb();
  await db.insert(scheduleChanges).values({ userId, summary, hikeId });
  await db.insert(notifications).values({ userId, message: summary });
}

export async function syncCheckfrontHikes(): Promise<number> {
  const db = await getDb();
  const client = createCheckfrontClient();
  const from = new Date();
  from.setMonth(from.getMonth() - 1);
  const to = new Date();
  to.setMonth(to.getMonth() + 12);
  const remote = await client.listHikes(from, to);
  const existing = await db.select().from(hikes);
  const byCode = new Map(existing.map((hike) => [hike.checkfrontCode, hike]));
  let nextNumber =
    existing.reduce((max, hike) => Math.max(max, hike.eventNumber), 0) + 1;
  let changed = 0;

  for (const item of remote) {
    const current = byCode.get(item.code);
    if (!current) {
      const [created] = await db
        .insert(hikes)
        .values({
          eventNumber: nextNumber,
          checkfrontCode: item.code,
          title: item.title,
          hikeType: item.hikeType,
          startAt: item.startAt,
          endAt: item.endAt,
          location: item.location,
          guestCount: item.guestCount,
          status: item.status,
        })
        .returning();
      if (created) await replaceGuests(created.id, item.guests);
      nextNumber += 1;
      changed += 1;
      continue;
    }
    const existingGuests = await db.select().from(guests).where(eq(guests.hikeId, current.id));
    const guestSignature = item.guests.map((guest) => `${guest.name}|${guest.email}`).join("\n");
    const storedSignature = existingGuests.map((guest) => `${guest.name}|${guest.email}`).join("\n");
    const same =
      current.title === item.title &&
      current.startAt.getTime() === item.startAt.getTime() &&
      current.endAt.getTime() === item.endAt.getTime() &&
      current.location === item.location &&
      current.guestCount === item.guestCount &&
      guestSignature === storedSignature;
    if (guestSignature !== storedSignature) {
      await replaceGuests(current.id, item.guests);
    }
    if (!same) {
      await db
        .update(hikes)
        .set({
          title: item.title,
          hikeType: item.hikeType,
          startAt: item.startAt,
          endAt: item.endAt,
          location: item.location,
          guestCount: item.guestCount,
          status: item.status,
          updatedAt: new Date(),
        })
        .where(eq(hikes.id, current.id));
      const assigned = await db
        .select()
        .from(assignments)
        .where(eq(assignments.hikeId, current.id));
      for (const row of assigned) {
        await recordChange(
          row.userId,
          `Hike #${current.eventNumber} (${item.title}) was updated from Checkfront.`,
          current.id,
        );
      }
      changed += 1;
    }
  }
  return changed;
}

async function replaceGuests(hikeId: string, rows: { name: string; email: string }[]) {
  const db = await getDb();
  await db.delete(guests).where(eq(guests.hikeId, hikeId));
  if (rows.length === 0) return;
  await db.insert(guests).values(rows.map((guest) => ({ hikeId, name: guest.name, email: guest.email })));
}

export async function calendarForUser(
  userId: string,
  from: string,
  to: string,
): Promise<CalendarDay[]> {
  const db = await getDb();
  const marks = await db
    .select()
    .from(availability)
    .where(and(eq(availability.userId, userId), gte(availability.date, from), lte(availability.date, to)));
  const assigned = await db
    .select({
      hike: hikes,
      assignment: assignments,
    })
    .from(assignments)
    .innerJoin(hikes, eq(assignments.hikeId, hikes.id))
    .where(eq(assignments.userId, userId));

  const counts = await assignmentCounts();
  const days = new Map<string, CalendarDay>();

  const cursor = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  while (cursor <= end) {
    const date = cursor.toLocaleDateString("en-CA");
    days.set(date, {
      date,
      availability: null,
      bookingCount: 0,
      color: "none",
      hikes: [],
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  for (const mark of marks) {
    const day = days.get(mark.date);
    if (day) day.availability = mark.status as AvailabilityStatus;
  }

  for (const row of assigned) {
    const date = hikeDate(row.hike.startAt);
    const day = days.get(date);
    if (!day) continue;
    day.hikes.push(toHikeSummary(row.hike, counts.get(row.hike.id) ?? 0));
    day.bookingCount += 1;
  }

  for (const day of days.values()) {
    day.color = dayColor({
      availability: day.availability,
      bookingCount: day.bookingCount,
    });
  }

  return [...days.values()];
}

async function assignmentCounts(): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db
    .select({
      hikeId: assignments.hikeId,
      count: sql<number>`count(*)`,
    })
    .from(assignments)
    .groupBy(assignments.hikeId);
  return new Map(rows.map((row) => [row.hikeId, Number(row.count)]));
}

export async function listHikesForViewer(user: SessionUser): Promise<HikeSummary[]> {
  const db = await getDb();
  const counts = await assignmentCounts();
  if (canManageSchedule(user.role) && user.role === "admin") {
    const rows = await db.select().from(hikes).orderBy(hikes.startAt);
    return rows.map((hike) => toHikeSummary(hike, counts.get(hike.id) ?? 0));
  }
  const rows = await db
    .select({ hike: hikes })
    .from(assignments)
    .innerJoin(hikes, eq(assignments.hikeId, hikes.id))
    .where(eq(assignments.userId, user.id))
    .orderBy(hikes.startAt);
  return rows.map((row) => toHikeSummary(row.hike, counts.get(row.hike.id) ?? 0));
}

export async function getHikeByEventNumber(
  eventNumber: number,
  user: SessionUser,
): Promise<HikeDetail | null> {
  const db = await getDb();
  const [hike] = await db.select().from(hikes).where(eq(hikes.eventNumber, eventNumber));
  if (!hike) return null;
  const [assigned, hikeGuests] = await Promise.all([
    db
      .select({
        assignment: assignments,
        user: users,
      })
      .from(assignments)
      .innerJoin(users, eq(assignments.userId, users.id))
      .where(eq(assignments.hikeId, hike.id)),
    db.select().from(guests).where(eq(guests.hikeId, hike.id)),
  ]);

  const allowed =
    user.role === "admin" ||
    user.role === "organizer" ||
    assigned.some((row) => row.user.id === user.id);
  if (!allowed) return null;

  return {
    ...toHikeSummary(hike, assigned.length),
    checkfrontCode: hike.checkfrontCode,
    assignments: assigned.map((row) => ({
      id: row.assignment.id,
      hikeId: hike.id,
      userId: row.user.id,
      userName: row.user.name,
      role: row.assignment.role as AssignmentRole,
    })),
    guests: hikeGuests.map((guest) => ({ name: guest.name, email: guest.email })),
  };
}

export async function assignmentWarnings(userId: string, hikeId: string) {
  const db = await getDb();
  const [hike] = await db.select().from(hikes).where(eq(hikes.id, hikeId));
  if (!hike) return { reasons: ["Hike not found"] };
  const date = hikeDate(hike.startAt);
  const [mark] = await db
    .select()
    .from(availability)
    .where(and(eq(availability.userId, userId), eq(availability.date, date)));
  const sameDay = await db
    .select({ hike: hikes })
    .from(assignments)
    .innerJoin(hikes, eq(assignments.hikeId, hikes.id))
    .where(eq(assignments.userId, userId));
  const bookings = sameDay.filter((row) => hikeDate(row.hike.startAt) === date);
  const reasons: string[] = [];
  if (!mark) reasons.push("This person has not marked themselves available.");
  if (mark?.status === "busy") reasons.push("This person marked the day as busy.");
  if (bookings.length >= 1) reasons.push("This person is already booked on this day.");
  return { date, reasons };
}

export async function listOrganizerBoard() {
  const db = await getDb();
  const people = await db.select().from(users).where(eq(users.active, true));
  const allHikes = await db.select().from(hikes).orderBy(hikes.startAt);
  const allAssignments = await db.select().from(assignments);
  const assignedHikeIds = new Set(allAssignments.map((row) => row.hikeId));
  return {
    people: people.map(toPublicUser),
    unassigned: allHikes.filter((hike) => !assignedHikeIds.has(hike.id)).map((hike) =>
      toHikeSummary(hike, 0),
    ),
    hikes: allHikes.map((hike) =>
      toHikeSummary(
        hike,
        allAssignments.filter((row) => row.hikeId === hike.id).length,
      ),
    ),
  };
}

export async function unreadNotifications(userId: string) {
  const db = await getDb();
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt));
}

export async function pendingDigestChanges() {
  const db = await getDb();
  return db
    .select({
      change: scheduleChanges,
      user: users,
    })
    .from(scheduleChanges)
    .innerJoin(users, eq(scheduleChanges.userId, users.id))
    .where(isNull(scheduleChanges.digestedAt));
}

export { and, eq, inArray };
