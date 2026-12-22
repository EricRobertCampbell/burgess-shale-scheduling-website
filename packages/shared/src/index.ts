import { z } from "zod";

export const roles = ["user", "organizer", "admin"] as const;
export type Role = (typeof roles)[number];

export const availabilityStatuses = ["available", "busy"] as const;
export type AvailabilityStatus = (typeof availabilityStatuses)[number];

export const assignmentRoles = [
  "main_leader",
  "tail_guide",
  "volunteer_tail_guide",
] as const;
export type AssignmentRole = (typeof assignmentRoles)[number];

export const calendarViews = ["month", "week", "day", "year"] as const;
export type CalendarView = (typeof calendarViews)[number];

export const dayColors = ["blue", "red", "green", "yellow", "none"] as const;
export type DayColor = (typeof dayColors)[number];

export const roleSchema = z.enum(roles);
export const availabilityStatusSchema = z.enum(availabilityStatuses);
export const assignmentRoleSchema = z.enum(assignmentRoles);

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export const acceptInviteSchema = z.object({
  token: z.string().min(16),
  password: z.string().min(8),
  name: z.string().min(1).max(120).optional(),
});

export const availabilityUpdateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: availabilityStatusSchema.nullable(),
});

export const inviteUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(120),
  role: roleSchema,
  organization: z.string().min(1).max(160).optional(),
});

export const updateUserSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  role: roleSchema.optional(),
  organization: z.string().min(1).max(160).optional(),
  active: z.boolean().optional(),
});

export const assignmentCreateSchema = z.object({
  hikeId: z.string().uuid(),
  userId: z.string().uuid(),
  role: assignmentRoleSchema,
  confirmWarning: z.boolean().optional(),
});

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  organization: string;
  active: boolean;
};

export type SessionUser = PublicUser;

export type AvailabilityDay = {
  date: string;
  status: AvailabilityStatus;
};

export type HikeSummary = {
  id: string;
  eventNumber: number;
  title: string;
  hikeType: string;
  startAt: string;
  endAt: string;
  location: string;
  guestCount: number;
  assignedCount: number;
};

export type AssignmentSummary = {
  id: string;
  hikeId: string;
  userId: string;
  userName: string;
  role: AssignmentRole;
};

export type GuestSummary = {
  name: string;
  email: string;
};

export type HikeDetail = HikeSummary & {
  checkfrontCode: string | null;
  assignments: AssignmentSummary[];
  guests: GuestSummary[];
};

export type CalendarDay = {
  date: string;
  availability: AvailabilityStatus | null;
  bookingCount: number;
  color: DayColor;
  hikes: HikeSummary[];
};

export type NotificationItem = {
  id: string;
  message: string;
  createdAt: string;
  readAt: string | null;
};

export type AssignmentWarning = {
  userId: string;
  date: string;
  reasons: string[];
};

export function canManageSchedule(role: Role): boolean {
  return role === "organizer" || role === "admin";
}

export function canAdmin(role: Role): boolean {
  return role === "admin";
}

export function assignmentRoleLabel(role: AssignmentRole): string {
  switch (role) {
    case "main_leader":
      return "Main Leader";
    case "tail_guide":
      return "Tail Guide";
    case "volunteer_tail_guide":
      return "Volunteer Tail Guide";
  }
}

export function roleLabel(role: Role): string {
  switch (role) {
    case "user":
      return "User";
    case "organizer":
      return "Organizer";
    case "admin":
      return "Admin";
  }
}

export function dayColor(input: {
  availability: AvailabilityStatus | null;
  bookingCount: number;
}): DayColor {
  if (input.bookingCount >= 2) return "yellow";
  if (input.bookingCount === 1 && input.availability !== "busy") return "green";
  if (input.availability === "available") return "blue";
  if (input.availability === "busy") return "red";
  return "none";
}

export function dayColorLabel(color: DayColor): string {
  switch (color) {
    case "blue":
      return "Available";
    case "red":
      return "Not available";
    case "green":
      return "Available and booked";
    case "yellow":
      return "Double-booked";
    case "none":
      return "Unmarked";
  }
}
