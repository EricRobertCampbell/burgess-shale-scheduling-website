import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { assignmentRoleLabel, type HikeDetail } from "@burgess/shared";
import { api } from "../api";

export function HikePage() {
  const { eventNumber } = useParams();
  const [hike, setHike] = useState<HikeDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ hike: HikeDetail }>(`/api/hikes/${eventNumber}`)
      .then((data) => setHike(data.hike))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load hike"));
  }, [eventNumber]);

  if (error) return <p className="error">{error}</p>;
  if (!hike) return <p>Loading hike…</p>;

  return (
    <section className="card">
      <p>
        <Link to="/calendar">Back to calendar</Link>
      </p>
      <h1>
        Hike #{hike.eventNumber}: {hike.title}
      </h1>
      <p>
        {new Date(hike.startAt).toLocaleString("en-CA")} –{" "}
        {new Date(hike.endAt).toLocaleTimeString("en-CA")}
      </p>
      <p>Location: {hike.location}</p>
      <p>Guests: {hike.guestCount}</p>
      <p>Type: {hike.hikeType}</p>
      <h2>Assigned team</h2>
      {hike.assignments.length === 0 ? <p>No one is assigned yet.</p> : null}
      <ul>
        {hike.assignments.map((assignment) => (
          <li key={assignment.id}>
            {assignment.userName} · {assignmentRoleLabel(assignment.role)}
          </li>
        ))}
      </ul>
    </section>
  );
}
