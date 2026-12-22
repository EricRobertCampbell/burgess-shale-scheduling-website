import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { PublicUser } from "@burgess/shared";
import { api } from "../api";
import { CalendarPage } from "./CalendarPage";

export function PersonCalendarPage() {
  const { organizer } = useParams();
  const [person, setPerson] = useState<PublicUser | null>(null);

  useEffect(() => {
    if (!organizer) return;
    const from = `${new Date().getFullYear()}-01-01`;
    const to = `${new Date().getFullYear()}-12-31`;
    api<{ person: PublicUser }>(`/api/calendars/${organizer}?from=${from}&to=${to}`)
      .then((data) => setPerson(data.person))
      .catch(() => setPerson(null));
  }, [organizer]);

  return (
    <>
      <section className="card">
        <h1>{person ? person.name : "Person calendar"}</h1>
        {person ? (
          <p className="muted">
            Organization: {person.organization} · {person.role}
          </p>
        ) : null}
      </section>
      {organizer ? (
        <CalendarPage defaultView="month" userId={organizer} editable={false} />
      ) : null}
    </>
  );
}
