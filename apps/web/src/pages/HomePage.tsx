import { roleLabel } from "@burgess/shared";
import { useAuth } from "../auth";

export function HomePage() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <>
      <section className="hero">
        <h1>Welcome to the Burgess Shale guiding schedule</h1>
        <p>
          This is the internal roster for guided fossil hikes. Checkfront remains the
          booking system for guests. Here you can mark availability, see your assigned
          hikes, and, if you organize, staff each trip.
        </p>
      </section>
      <section className="card">
        <p>
          Signed in as <strong>{user.name}</strong> · {roleLabel(user.role)} ·{" "}
          {user.organization}
        </p>
      </section>
    </>
  );
}
