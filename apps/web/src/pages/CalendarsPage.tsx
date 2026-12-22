import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { HikeSummary, PublicUser } from "@burgess/shared";
import { api } from "../api";

export function CalendarsPage() {
  const [people, setPeople] = useState<PublicUser[]>([]);
  const [unassigned, setUnassigned] = useState<HikeSummary[]>([]);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    api<{ people: PublicUser[]; unassigned: HikeSummary[] }>("/api/calendars")
      .then((data) => {
        setPeople(data.people);
        setUnassigned(data.unassigned);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load"));
  }, []);

  return (
    <>
      <section className="card">
        <h1>Calendars</h1>
        <p className="muted">Events for each person, plus hikes that still need a team.</p>
        {error ? <p className="error">{error}</p> : null}
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Organization</th>
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <tr key={person.id}>
                <td>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => navigate(`/calendars/${person.id}`)}
                  >
                    {person.name}
                  </button>
                </td>
                <td>{person.role}</td>
                <td>{person.organization}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h2>Unassigned hikes</h2>
        {unassigned.length === 0 ? <p>Every copied hike has at least one person assigned.</p> : null}
        <ul>
          {unassigned.map((hike) => (
            <li key={hike.id}>
              <button
                type="button"
                className="secondary"
                onClick={() => navigate(`/calendar/${hike.eventNumber}`)}
              >
                #{hike.eventNumber} {hike.title}
              </button>{" "}
              · {new Date(hike.startAt).toLocaleString("en-CA")} · {hike.guestCount} guests
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
