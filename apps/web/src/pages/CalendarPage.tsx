import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ScheduleCalendar, toIsoDate } from "@burgess/calendar";
import type { AvailabilityStatus, CalendarDay, CalendarView } from "@burgess/shared";
import { api } from "../api";

function rangeFor(view: CalendarView, anchor: string): { from: string; to: string } {
  const date = new Date(`${anchor}T00:00:00`);
  if (view === "year") {
    return { from: `${date.getFullYear()}-01-01`, to: `${date.getFullYear()}-12-31` };
  }
  if (view === "day") return { from: anchor, to: anchor };
  const start = new Date(date);
  if (view === "week") start.setDate(date.getDate() - date.getDay());
  else start.setDate(1 - new Date(date.getFullYear(), date.getMonth(), 1).getDay());
  const end = new Date(start);
  end.setDate(start.getDate() + (view === "week" ? 6 : 41));
  return { from: toIsoDate(start), to: toIsoDate(end) };
}

export function CalendarPage({
  defaultView,
  userId,
  editable = true,
}: {
  defaultView: CalendarView;
  userId?: string;
  editable?: boolean;
}) {
  const navigate = useNavigate();
  const [view, setView] = useState<CalendarView>(defaultView);
  const [anchor, setAnchor] = useState(toIsoDate(new Date()));
  const [days, setDays] = useState<CalendarDay[]>([]);
  const [error, setError] = useState("");
  const range = useMemo(() => rangeFor(view, anchor), [view, anchor]);

  async function load() {
    const params = new URLSearchParams({ from: range.from, to: range.to });
    if (userId) params.set("userId", userId);
    const data = await api<{ days: CalendarDay[] }>(`/api/calendar?${params}`);
    setDays(data.days);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Could not load"));
  }, [range.from, range.to, userId]);

  async function cycleAvailability(date: string) {
    if (!editable) return;
    const current = days.find((day) => day.date === date)?.availability ?? null;
    const next: AvailabilityStatus | null =
      current === null ? "available" : current === "available" ? "busy" : null;
    await api("/api/availability", {
      method: "PUT",
      body: JSON.stringify({ date, status: next }),
    });
    await load();
  }

  return (
    <section className="card">
      {error ? <p className="error">{error}</p> : null}
      {editable ? (
        <p className="muted">
          Click a day to cycle unmarked → available → busy. Blue is available, red is
          busy, green is booked, yellow is double-booked.
        </p>
      ) : null}
      <ScheduleCalendar
        view={view}
        anchorDate={anchor}
        days={days}
        editable={editable}
        onViewChange={setView}
        onAnchorChange={setAnchor}
        onSelectDate={cycleAvailability}
        onOpenHike={(eventNumber) => navigate(`/calendar/${eventNumber}`)}
      />
    </section>
  );
}
