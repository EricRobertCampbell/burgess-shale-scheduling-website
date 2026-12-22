import { FormEvent, useEffect, useState } from "react";
import {
  assignmentRoleLabel,
  assignmentRoles,
  type AssignmentRole,
  type HikeSummary,
  type PublicUser,
} from "@burgess/shared";
import { api, upload } from "../api";

type AssignmentRow = {
  id: string;
  hikeId: string;
  userId: string;
  role: AssignmentRole;
};

export function OrganizationPage() {
  const [people, setPeople] = useState<PublicUser[]>([]);
  const [hikes, setHikes] = useState<HikeSummary[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [hikeId, setHikeId] = useState("");
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState<AssignmentRole>("main_leader");
  const [warning, setWarning] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfResult, setPdfResult] = useState("");

  async function load() {
    const data = await api<{
      people: PublicUser[];
      hikes: HikeSummary[];
      assignments: AssignmentRow[];
    }>("/api/organization");
    setPeople(data.people);
    setHikes(data.hikes);
    setAssignments(data.assignments);
    if (!hikeId && data.hikes[0]) setHikeId(data.hikes[0].id);
    if (!userId && data.people[0]) setUserId(data.people[0].id);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Could not load"));
  }, []);

  async function assign(confirmWarning: boolean) {
    setError("");
    try {
      await api("/api/organization/assignments", {
        method: "POST",
        body: JSON.stringify({ hikeId, userId, role, confirmWarning }),
      });
      setWarning([]);
      await load();
    } catch (err) {
      const typed = err as Error & { status?: number; warning?: { reasons: string[] } };
      if (typed.status === 409 && typed.warning) {
        setWarning(typed.warning.reasons);
        return;
      }
      setError(typed.message);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    await assign(false);
  }

  const selectedHike = hikes.find((hike) => hike.id === hikeId);

  return (
    <>
      <section className="card">
        <h1>Organization</h1>
        <p className="muted">
          Assign people to a hike and set Main Leader, Tail Guide, or Volunteer Tail Guide.
        </p>
        <form onSubmit={onSubmit}>
          <label>
            Hike
            <select value={hikeId} onChange={(e) => setHikeId(e.target.value)}>
              {hikes.map((hike) => (
                <option key={hike.id} value={hike.id}>
                  #{hike.eventNumber} {hike.title} · {new Date(hike.startAt).toLocaleDateString("en-CA")}
                </option>
              ))}
            </select>
          </label>
          <label>
            Person
            <select value={userId} onChange={(e) => setUserId(e.target.value)}>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Role
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AssignmentRole)}
            >
              {assignmentRoles.map((option) => (
                <option key={option} value={option}>
                  {assignmentRoleLabel(option)}
                </option>
              ))}
            </select>
          </label>
          {warning.length > 0 ? (
            <div className="warning">
              <strong>Availability warning</strong>
              <ul>
                {warning.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              <button type="button" onClick={() => assign(true)}>
                Assign anyway
              </button>
            </div>
          ) : null}
          {error ? <p className="error">{error}</p> : null}
          <button type="submit">Assign</button>
        </form>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (!pdfFile) return;
            setError("");
            setPdfResult("");
            try {
              const result = await upload<{
                assigned: string[];
                skipped: string[];
                warnings: string[];
              }>("/api/organization/assignments/pdf", pdfFile);
              setPdfResult(
                [
                  result.assigned.length ? `Assigned: ${result.assigned.join("; ")}` : "No new assignments.",
                  result.skipped.length ? `Skipped: ${result.skipped.join("; ")}` : "",
                  result.warnings.length ? `Warnings: ${result.warnings.join("; ")}` : "",
                ]
                  .filter(Boolean)
                  .join(" "),
              );
              setPdfFile(null);
              await load();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not read the PDF");
            }
          }}
        >
          <label>
            Assignment PDF
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => setPdfFile(event.target.files?.[0] ?? null)}
            />
          </label>
          <p className="muted">
            The PDF should name each hike number and the Main Leader, Tail Guide, or
            Volunteer Tail Guide. Names or emails must match the roster.
          </p>
          <button type="submit" disabled={!pdfFile}>
            Upload and assign
          </button>
          {pdfResult ? <p>{pdfResult}</p> : null}
        </form>
      </section>
      <section className="card">
        <h2>{selectedHike ? `Team for hike #${selectedHike.eventNumber}` : "Team"}</h2>
        <ul>
          {assignments
            .filter((row) => row.hikeId === hikeId)
            .map((row) => {
              const person = people.find((item) => item.id === row.userId);
              return (
                <li key={row.id}>
                  {person?.name ?? row.userId} · {assignmentRoleLabel(row.role)}{" "}
                  <button
                    type="button"
                    className="secondary"
                    onClick={async () => {
                      await api(`/api/organization/assignments/${row.id}`, { method: "DELETE" });
                      await load();
                    }}
                  >
                    Remove
                  </button>
                </li>
              );
            })}
        </ul>
      </section>
    </>
  );
}
