import { Link, NavLink, Outlet } from "react-router-dom";
import { supabase } from "../lib/supabase";
import HealthBanner from "./HealthBanner";

const links: [string, string][] = [
  ["/", "Resumen"],
  ["/analisis", "Análisis"],
  ["/transacciones", "Transacciones"],
  ["/presupuestos", "Presupuestos"],
  ["/insights", "Recomendaciones"],
  ["/ajustes", "Ajustes"],
];

export default function Layout({ email }: { email: string | null }) {
  return (
    <div className="app">
      <aside className="sidebar">
        <h1>💸 Gastos</h1>
        <nav className="nav">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/"}>{label}</NavLink>
          ))}
        </nav>
        <div style={{ padding: "16px 20px" }}>
          {email ? (
            <>
              <p className="muted">Sesión: {email}</p>
              <button className="link" onClick={() => supabase.auth.signOut()}>Cerrar sesión</button>
            </>
          ) : (
            <Link to="/entrar">Iniciar sesión</Link>
          )}
        </div>
      </aside>
      <main className="main">
        <HealthBanner />
        <Outlet />
      </main>
    </div>
  );
}
