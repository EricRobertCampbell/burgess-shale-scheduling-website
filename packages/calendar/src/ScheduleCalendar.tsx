import { useMemo } from "react";
import {
  dayColorLabel,
  type CalendarDay,
  type CalendarView,
  type DayColor,
} from "@burgess/shared";
import {
  addDays,
  addMonths,
  formatDayTitle,
  formatMonthTitle,
  formatWeekTitle,
  monthGrid,
  parseIsoDate,
  toIsoDate,
  weekDays,
  yearMonths,
} from "./dates.js";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type ScheduleCalendarProps = {
  view: CalendarView;
  anchorDate: string;
  days: CalendarDay[];
  editable?: boolean;
  onViewChange: (view: CalendarView) => void;
  onAnchorChange: (isoDate: string) => void;
  onSelectDate?: (isoDate: string) => void;
  onOpenHike?: (eventNumber: number) => void;
};

function dayMap(days: CalendarDay[]): Map<string, CalendarDay> {
  return new Map(days.map((day) => [day.date, day]));
}

function colorFor(map: Map<string, CalendarDay>, iso: string): DayColor {
  return map.get(iso)?.color ?? "none";
}

export function ScheduleCalendar({
  view,
  anchorDate,
  days,
  editable = false,
  onViewChange,
  onAnchorChange,
  onSelectDate,
  onOpenHike,
}: ScheduleCalendarProps) {
  const anchor = parseIsoDate(anchorDate);
  const map = useMemo(() => dayMap(days), [days]);

  const title =
    view === "month"
      ? formatMonthTitle(anchor)
      : view === "week"
        ? formatWeekTitle(anchor)
        : view === "day"
          ? formatDayTitle(anchor)
          : String(anchor.getFullYear());

  function shift(direction: number) {
    if (view === "month") onAnchorChange(toIsoDate(addMonths(anchor, direction)));
    else if (view === "week") onAnchorChange(toIsoDate(addDays(anchor, direction * 7)));
    else if (view === "day") onAnchorChange(toIsoDate(addDays(anchor, direction)));
    else onAnchorChange(toIsoDate(new Date(anchor.getFullYear() + direction, 0, 1)));
  }

  return (
    <section className="bs-calendar">
      <div className="bs-calendar-toolbar">
        <div className="bs-calendar-nav">
          <button type="button" onClick={() => shift(-1)}>
            Previous
          </button>
          <button type="button" onClick={() => onAnchorChange(toIsoDate(new Date()))}>
            Today
          </button>
          <button type="button" onClick={() => shift(1)}>
            Next
          </button>
        </div>
        <h2>{title}</h2>
        <div className="bs-calendar-views">
          {(["day", "week", "month", "year"] as CalendarView[]).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => onViewChange(option)}
            >
              {option[0]!.toUpperCase() + option.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="bs-legend">
        {(["blue", "red", "green", "yellow"] as DayColor[]).map((color) => (
          <span key={color}>
            <i className={`bs-swatch ${color}`} />
            {dayColorLabel(color)}
          </span>
        ))}
      </div>

      {view === "month" ? (
        <MonthView
          anchor={anchor}
          map={map}
          editable={editable}
          onSelectDate={onSelectDate}
          onOpenHike={onOpenHike}
        />
      ) : null}
      {view === "week" ? (
        <WeekView map={map} anchor={anchor} onSelectDate={onSelectDate} onOpenHike={onOpenHike} />
      ) : null}
      {view === "day" ? (
        <DayView map={map} anchor={anchor} editable={editable} onSelectDate={onSelectDate} onOpenHike={onOpenHike} />
      ) : null}
      {view === "year" ? (
        <YearView
          anchor={anchor}
          map={map}
          onSelectDate={(iso) => {
            onAnchorChange(iso);
            onViewChange("day");
            onSelectDate?.(iso);
          }}
        />
      ) : null}
    </section>
  );
}

function MonthView({
  anchor,
  map,
  editable,
  onSelectDate,
  onOpenHike,
}: {
  anchor: Date;
  map: Map<string, CalendarDay>;
  editable: boolean;
  onSelectDate?: (isoDate: string) => void;
  onOpenHike?: (eventNumber: number) => void;
}) {
  const cells = monthGrid(anchor);
  return (
    <div className="bs-month-grid">
      {WEEKDAYS.map((day) => (
        <div key={day} className="bs-dow">
          {day}
        </div>
      ))}
      {cells.map((date) => {
        const iso = toIsoDate(date);
        const info = map.get(iso);
        return (
          <button
            key={iso}
            type="button"
            className={`bs-day ${colorFor(map, iso)} ${date.getMonth() === anchor.getMonth() ? "" : "outside"}`}
            onClick={() => onSelectDate?.(iso)}
          >
            <span className="bs-day-number">{date.getDate()}</span>
            {info?.hikes.map((hike) => (
              <span
                key={hike.id}
                className="bs-hike-chip"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpenHike?.(hike.eventNumber);
                }}
              >
                {hike.title}
              </span>
            ))}
            {editable && info?.availability ? (
              <span className="bs-hike-chip">{info.availability}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function WeekView({
  anchor,
  map,
  onSelectDate,
  onOpenHike,
}: {
  anchor: Date;
  map: Map<string, CalendarDay>;
  onSelectDate?: (isoDate: string) => void;
  onOpenHike?: (eventNumber: number) => void;
}) {
  return (
    <div className="bs-week-grid">
      {weekDays(anchor).map((date) => {
        const iso = toIsoDate(date);
        const info = map.get(iso);
        return (
          <button
            key={iso}
            type="button"
            className={`bs-day ${colorFor(map, iso)}`}
            onClick={() => onSelectDate?.(iso)}
          >
            <span className="bs-day-number">
              {date.toLocaleDateString("en-CA", { weekday: "short", day: "numeric" })}
            </span>
            {info?.hikes.map((hike) => (
              <span
                key={hike.id}
                className="bs-hike-chip"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpenHike?.(hike.eventNumber);
                }}
              >
                {hike.title}
              </span>
            ))}
          </button>
        );
      })}
    </div>
  );
}

function DayView({
  anchor,
  map,
  editable,
  onSelectDate,
  onOpenHike,
}: {
  anchor: Date;
  map: Map<string, CalendarDay>;
  editable: boolean;
  onSelectDate?: (isoDate: string) => void;
  onOpenHike?: (eventNumber: number) => void;
}) {
  const iso = toIsoDate(anchor);
  const info = map.get(iso);
  return (
    <div className={`bs-day-detail ${colorFor(map, iso)}`}>
      <p>
        Status: {info ? dayColorLabel(info.color) : "Unmarked"}
        {info?.availability ? ` · marked ${info.availability}` : ""}
      </p>
      {editable ? (
        <button type="button" className="primary" onClick={() => onSelectDate?.(iso)}>
          Change availability
        </button>
      ) : null}
      <ul>
        {(info?.hikes ?? []).map((hike) => (
          <li key={hike.id}>
            <button type="button" onClick={() => onOpenHike?.(hike.eventNumber)}>
              {hike.title}
            </button>{" "}
            {new Date(hike.startAt).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" })}
            {" · "}
            {hike.location} · {hike.guestCount} guests
          </li>
        ))}
      </ul>
    </div>
  );
}

function YearView({
  anchor,
  map,
  onSelectDate,
}: {
  anchor: Date;
  map: Map<string, CalendarDay>;
  onSelectDate?: (isoDate: string) => void;
}) {
  return (
    <div className="bs-year-grid">
      {yearMonths(anchor).map((month) => (
        <div key={month.getMonth()} className="bs-mini-month">
          <h3>{month.toLocaleDateString("en-CA", { month: "long" })}</h3>
          <div className="bs-mini-grid">
            {WEEKDAYS.map((day) => (
              <span key={day} className="bs-mini-dow">
                {day[0]}
              </span>
            ))}
            {monthGrid(month).map((date) => {
              const iso = toIsoDate(date);
              if (date.getMonth() !== month.getMonth()) {
                return <span key={iso} className="bs-mini-pad" />;
              }
              return (
                <button
                  key={iso}
                  type="button"
                  className={`bs-mini-day ${colorFor(map, iso)}`}
                  onClick={() => onSelectDate?.(iso)}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
