import { FormEvent, useEffect, useState } from "react";
import { roleLabel, roles, type PublicUser, type Role } from "@burgess/shared";
import { api } from "../api";

export function AdminPage() {
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("user");
  const [inviteUrl, setInviteUrl] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const data = await api<{ users: PublicUser[] }>("/api/admin/users");
    setUsers(data.users);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Could not load"));
  }, []);

  async function onInvite(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      const data = await api<{ inviteUrl: string }>("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ name, email, role }),
      });
      setInviteUrl(data.inviteUrl);
      setName("");
      setEmail("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not invite");
    }
  }

  return (
    <>
      <section className="card">
        <h1>Admin</h1>
        <p className="muted">Add people to the roster and change permissions.</p>
        <form onSubmit={onInvite}>
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label>
            Role
            <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {roles.map((option) => (
                <option key={option} value={option}>
                  {roleLabel(option)}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">Send invite</button>
        </form>
        {inviteUrl ? (
          <p>
            Invite link: <a href={inviteUrl}>{inviteUrl}</a>
          </p>
        ) : null}
        {error ? <p className="error">{error}</p> : null}
        <button
          type="button"
          className="secondary"
          onClick={async () => {
            await api("/api/admin/sync", { method: "POST" });
          }}
        >
          Sync Checkfront now
        </button>
      </section>
      <section className="card">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Active</th>
            </tr>
          </thead>
          <tbody>
            {users.map((person) => (
              <tr key={person.id}>
                <td>{person.name}</td>
                <td>{person.email}</td>
                <td>
                  <select
                    value={person.role}
                    onChange={async (event) => {
                      await api(`/api/admin/users/${person.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ role: event.target.value }),
                      });
                      await load();
                    }}
                  >
                    {roles.map((option) => (
                      <option key={option} value={option}>
                        {roleLabel(option)}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="checkbox"
                    checked={person.active}
                    onChange={async (event) => {
                      await api(`/api/admin/users/${person.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ active: event.target.checked }),
                      });
                      await load();
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
