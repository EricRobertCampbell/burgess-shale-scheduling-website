import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { assignmentRoleLabel, type HikeDetail } from "@burgess/shared";
import { api } from "../api";

export function HikePage() {
  const { eventNumber } = useParams();
  const navigate = useNavigate();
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
        <button type="button" className="secondary" onClick={() => navigate("/calendar")}>
          Back to calendar
        </button>
      </p>
      <h1>
        Hike #{hike.eventNumber}: {hike.title}
      </h1>
      <p>
        {new Date(hike.startAt).toLocaleString("en-CA")} –{" "}
        {new Date(hike.endAt).toLocaleTimeString("en-CA")}
      </p>
      <p>Location: {hike.location}</p>
      <p>Type: {hike.hikeType}</p>
      <h2>Guests</h2>
      {hike.guests.length === 0 ? <p>No guest details yet.</p> : null}
      <ul>
        {hike.guests.map((guest) => (
          <li key={`${guest.email}-${guest.name}`}>
            {guest.name} · {guest.email}
          </li>
        ))}
      </ul>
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
