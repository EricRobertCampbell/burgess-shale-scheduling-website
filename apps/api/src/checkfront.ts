import { env } from "./env.js";

export type CheckfrontGuest = {
  name: string;
  email: string;
};

export type CheckfrontHike = {
  code: string;
  title: string;
  hikeType: string;
  startAt: Date;
  endAt: Date;
  location: string;
  guestCount: number;
  guests: CheckfrontGuest[];
  status: string;
};

export type CheckfrontClient = {
  listHikes: (from: Date, to: Date) => Promise<CheckfrontHike[]>;
};

const LOCATIONS: Record<string, string> = {
  walcott: "Yoho National Park Visitor Centre, Field, BC",
  stephen: "Yoho National Park Visitor Centre, Field, BC",
  helen: "Helen Lake trailhead, Banff National Park",
};

function hikeMeta(name: string): { hikeType: string; location: string; hours: number } {
  const lower = name.toLowerCase();
  if (lower.includes("walcott")) {
    return { hikeType: "Walcott Quarry", location: LOCATIONS.walcott!, hours: 11 };
  }
  if (lower.includes("stephen") || lower.includes("trilobite")) {
    return { hikeType: "Mount Stephen", location: LOCATIONS.stephen!, hours: 7.5 };
  }
  if (lower.includes("helen")) {
    return { hikeType: "Helen Lake", location: LOCATIONS.helen!, hours: 7 };
  }
  return {
    hikeType: name,
    location: "Yoho National Park Visitor Centre, Field, BC",
    hours: 8,
  };
}

const GUEST_FIRST = ["Avery", "Blake", "Casey", "Drew", "Ellis", "Finley", "Gray", "Harper"];
const GUEST_LAST = ["Nguyen", "Patel", "Singh", "Chen", "Garcia", "Brown", "Khan", "Lee"];

function stubGuests(index: number, count: number): CheckfrontGuest[] {
  return Array.from({ length: count }, (_, offset) => {
    const name = `${GUEST_FIRST[(index + offset) % GUEST_FIRST.length]} ${GUEST_LAST[(index * 3 + offset) % GUEST_LAST.length]}`;
    const email = `${name.toLowerCase().replaceAll(" ", ".")}.${index}@example.com`;
    return { name, email };
  });
}

function stubHikes(from: Date, to: Date): CheckfrontHike[] {
  const hikes: CheckfrontHike[] = [];
  const cursor = new Date(from);
  cursor.setHours(0, 0, 0, 0);
  let index = 1;
  while (cursor <= to) {
    const weekday = cursor.getDay();
    if (weekday !== 0) {
      const types = weekday % 2 === 0 ? ["Walcott Quarry"] : ["Mount Stephen Trilobite Beds"];
      if (weekday === 6) types.push("Mount Stephen Trilobite Beds");
      for (const title of types) {
        const meta = hikeMeta(title);
        const startAt = new Date(cursor);
        startAt.setHours(title.includes("Walcott") ? 7 : 8, title.includes("Walcott") ? 0 : 45, 0, 0);
        const endAt = new Date(startAt.getTime() + meta.hours * 60 * 60 * 1000);
        const code = `STUB-${cursor.toISOString().slice(0, 10)}-${index}`;
        const guests = stubGuests(index, 2 + (index % 3));
        hikes.push({
          code,
          title,
          hikeType: meta.hikeType,
          startAt,
          endAt,
          location: meta.location,
          guestCount: guests.length,
          guests,
          status: "scheduled",
        });
        index += 1;
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return hikes;
}

type CheckfrontBooking = {
  code?: string;
  status_id?: string;
  status_name?: string;
  summary?: string;
  start_date?: string | number;
  end_date?: string | number;
  qty?: number;
  item_qty?: number;
  customer_name?: string;
  customer_email?: string;
  email?: string;
  customer?: {
    name?: string;
    email?: string;
    customer_name?: string;
    customer_email?: string;
  };
};

function parseCheckfrontDate(value: string | number | undefined, fallback: Date): Date {
  if (typeof value === "number") return new Date(value * 1000);
  if (typeof value === "string" && value) {
    const numeric = Number(value);
    if (!Number.isNaN(numeric) && value.length <= 12) return new Date(numeric * 1000);
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return fallback;
}

async function fetchLiveHikes(from: Date, to: Date): Promise<CheckfrontHike[]> {
  const host = env.checkfrontHost.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const auth = Buffer.from(`${env.checkfrontApiKey}:${env.checkfrontApiSecret}`).toString("base64");
  const params = new URLSearchParams({
    start_date: from.toISOString().slice(0, 10).replaceAll("-", ""),
    end_date: to.toISOString().slice(0, 10).replaceAll("-", ""),
    limit: "250",
  });
  const response = await fetch(`https://${host}/api/3.0/booking/index?${params}`, {
    headers: {
      Authorization: `Basic ${auth}`,
      Accept: "application/json",
    },
  });
  if (!response.ok) {
    throw new Error(`Checkfront API error ${response.status}`);
  }
  const payload = (await response.json()) as {
    booking?: Record<string, CheckfrontBooking> | CheckfrontBooking[];
  };
  const bookings = Array.isArray(payload.booking)
    ? payload.booking
    : Object.values(payload.booking ?? {});

  return bookings
    .filter((booking) => booking.code && booking.status_id !== "VOID" && booking.status_id !== "CANCEL")
    .map((booking) => {
      const title = booking.summary ?? "Burgess Shale hike";
      const meta = hikeMeta(title);
      const startAt = parseCheckfrontDate(booking.start_date, from);
      const endAt = parseCheckfrontDate(
        booking.end_date,
        new Date(startAt.getTime() + meta.hours * 60 * 60 * 1000),
      );
      const guests = guestsFromBooking(booking);
      return {
        code: booking.code!,
        title,
        hikeType: meta.hikeType,
        startAt,
        endAt,
        location: meta.location,
        guestCount: guests.length || booking.qty || booking.item_qty || 0,
        guests,
        status: booking.status_name ?? "scheduled",
      };
    });
}

function guestsFromBooking(booking: CheckfrontBooking): CheckfrontGuest[] {
  const name = booking.customer?.name ?? booking.customer?.customer_name ?? booking.customer_name ?? "";
  const email = booking.customer?.email ?? booking.customer?.customer_email ?? booking.customer_email ?? booking.email ?? "";
  if (!name && !email) return [];
  return [{ name: name || email, email: email || "" }];
}

export function createCheckfrontClient(): CheckfrontClient {
  const live = Boolean(env.checkfrontHost && env.checkfrontApiKey && env.checkfrontApiSecret);
  return {
    async listHikes(from, to) {
      if (!live) return stubHikes(from, to);
      return fetchLiveHikes(from, to);
    },
  };
}
