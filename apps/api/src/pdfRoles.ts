import { assignmentRoles, type AssignmentRole } from "@burgess/shared";

export type ParsedRoleLine = {
  eventNumber: number;
  role: AssignmentRole;
  person: string;
};

const ROLE_PATTERNS: Array<{ role: AssignmentRole; pattern: RegExp }> = [
  { role: "volunteer_tail_guide", pattern: /volunteer\s+tail\s+guide/i },
  { role: "main_leader", pattern: /main\s+leader/i },
  { role: "tail_guide", pattern: /tail\s+guide/i },
];

function roleFromText(value: string): AssignmentRole | null {
  for (const item of ROLE_PATTERNS) {
    if (item.pattern.test(value)) return item.role;
  }
  return null;
}

function eventFromText(value: string): number | null {
  const labeled = value.match(/\b(?:hike|event)\s*#?\s*(\d+)\b/i);
  if (labeled?.[1]) return Number(labeled[1]);
  const hash = value.match(/#\s*(\d+)\b/);
  if (hash?.[1]) return Number(hash[1]);
  return null;
}

export function parseRoleAssignments(text: string): ParsedRoleLine[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const parsed: ParsedRoleLine[] = [];
  let eventNumber: number | null = null;
  let pendingRole: AssignmentRole | null = null;

  for (const line of lines) {
    const foundEvent = eventFromText(line);
    if (foundEvent) eventNumber = foundEvent;
    const role = roleFromText(line);
    if (!role || !eventNumber) {
      if (pendingRole && eventNumber && !roleFromText(line) && !/^\d+$/.test(line)) {
        parsed.push({ eventNumber, role: pendingRole, person: line });
        pendingRole = null;
      }
      continue;
    }

    const person = line
      .replace(ROLE_PATTERNS.find((item) => item.role === role)!.pattern, "")
      .replace(/\b(?:hike|event)\s*#?\s*\d+\b/i, "")
      .replace(/#\s*\d+\b/, "")
      .replace(/^[\s:|\-–—,]+|[\s:|\-–—,]+$/g, "")
      .trim();

    if (person) {
      parsed.push({ eventNumber, role, person });
      pendingRole = null;
    } else {
      pendingRole = role;
    }
  }

  return parsed.filter((row) => assignmentRoles.includes(row.role) && row.person.length > 0);
}
