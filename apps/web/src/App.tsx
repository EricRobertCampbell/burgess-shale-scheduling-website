import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import type { NotificationItem } from "@burgess/shared";
import { api } from "./api";
import { useAuth } from "./auth";
import { AdminPage } from "./pages/AdminPage";
import { CalendarPage } from "./pages/CalendarPage";
import { CalendarsPage } from "./pages/CalendarsPage";
import { HikePage } from "./pages/HikePage";
import { HomePage } from "./pages/HomePage";
import { InvitePage } from "./pages/InvitePage";
import { LoginPage } from "./pages/LoginPage";
import { OrganizationPage } from "./pages/OrganizationPage";
import { PersonCalendarPage } from "./pages/PersonCalendarPage";

function Guard({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: Array<"user" | "organizer" | "admin">;
}) {
  const { user, loading } = useAuth();
  if (loading) return <p>Loading…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function Shell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [notes, setNotes] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!user) return;
    const load = () =>
      api<{ notifications: NotificationItem[] }>("/api/notifications")
        .then((data) => setNotes(data.notifications.filter((item) => !item.readAt)))
        .catch(() => undefined);
    load();
    const timer = window.setInterval(load, 15000);
    return () => window.clearInterval(timer);
  }, [user]);

  if (!user) return <>{children}</>;

  return (
    <div className="shell">
      <header className="topbar">
        <strong>Burgess Shale schedule</strong>
        <nav className="nav">
          <button className="nav-item" type="button" onClick={() => navigate("/")}>
            Home
          </button>
          <button className="nav-item" type="button" onClick={() => navigate("/calendar")}>
            Calendar
          </button>
          {user.role !== "user" ? (
            <button className="nav-item" type="button" onClick={() => navigate("/calendars")}>
              Calendars
            </button>
          ) : null}
          {user.role !== "user" ? (
            <button className="nav-item" type="button" onClick={() => navigate("/organization")}>
              Organization
            </button>
          ) : null}
          {user.role === "admin" ? (
            <button className="nav-item" type="button" onClick={() => navigate("/admin")}>
              Admin
            </button>
          ) : null}
          <span className="badge">{notes.length} notices</span>
          {notes.length > 0 ? (
            <button
              className="linkish"
              type="button"
              onClick={async () => {
                await api("/api/notifications/read", { method: "POST" });
                setNotes([]);
              }}
            >
              Mark read
            </button>
          ) : null}
          <button className="linkish" type="button" onClick={() => logout()}>
            Sign out
          </button>
        </nav>
      </header>
      <main className="main">{children}</main>
    </div>
  );
}

export function App() {
  return (
    <Shell>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/invite/:token" element={<InvitePage />} />
        <Route
          path="/"
          element={
            <Guard>
              <HomePage />
            </Guard>
          }
        />
        <Route path="/schedule" element={<Navigate to="/calendar" replace />} />
        <Route
          path="/calendar"
          element={
            <Guard>
              <CalendarPage defaultView="month" />
            </Guard>
          }
        />
        <Route
          path="/calendar/:eventNumber"
          element={
            <Guard>
              <HikePage />
            </Guard>
          }
        />
        <Route
          path="/calendars"
          element={
            <Guard roles={["organizer", "admin"]}>
              <CalendarsPage />
            </Guard>
          }
        />
        <Route
          path="/calendars/:organizer"
          element={
            <Guard roles={["organizer", "admin"]}>
              <PersonCalendarPage />
            </Guard>
          }
        />
        <Route
          path="/organization"
          element={
            <Guard roles={["organizer", "admin"]}>
              <OrganizationPage />
            </Guard>
          }
        />
        <Route
          path="/admin"
          element={
            <Guard roles={["admin"]}>
              <AdminPage />
            </Guard>
          }
        />
      </Routes>
    </Shell>
  );
}
