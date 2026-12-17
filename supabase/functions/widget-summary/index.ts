// Edge Function: widget-summary
// Resumen mínimo de gasto, solo de lectura, pensado para un widget externo
// (ej. el widget de pantalla de inicio de la app de Claude). Deliberadamente
// NO usa la anon key ni expone transacciones individuales — solo un puñado
// de cifras agregadas, protegidas por su propio token dedicado (WIDGET_TOKEN),
// revocable sin afectar nada más del sistema.
//
// GET /widget-summary?token=<WIDGET_TOKEN>

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const WIDGET_TOKEN = Deno.env.get("WIDGET_TOKEN")!;

const pad = (n: number) => String(n).padStart(2, "0");
const LIMA_OFFSET = "-05:00";

/** Año y mes (1-12) actuales en America/Lima (UTC-5, sin DST). */
function limaYearMonth(): { year: number; month: number } {
  const lima = new Date(Date.now() - 5 * 3600_000);
  return { year: lima.getUTCFullYear(), month: lima.getUTCMonth() + 1 };
}

function monthRange(year: number, month: number) {
  const start = `${year}-${pad(month)}-01T00:00:00${LIMA_OFFSET}`;
  const ny = month === 12 ? year + 1 : year;
  const nm = month === 12 ? 1 : month + 1;
  const end = `${ny}-${pad(nm)}-01T00:00:00${LIMA_OFFSET}`;
  return { start, end };
}

async function monthTotals(year: number, month: number) {
  const { start, end } = monthRange(year, month);
  const [spend, refunds] = await Promise.all([
    admin.from("transactions").select("amount_pen, category")
      .eq("direction", "out").eq("status", "confirmed")
      .gte("occurred_at", start).lt("occurred_at", end),
    admin.from("transactions").select("amount_pen")
      .in("status", ["refunded", "reversed"])
      .gte("occurred_at", start).lt("occurred_at", end),
  ]);
  const spendRows = spend.data ?? [];
  const total = Number(
    (spendRows.reduce((a, r) => a + (r.amount_pen ?? 0), 0) -
      (refunds.data ?? []).reduce((a, r) => a + (r.amount_pen ?? 0), 0)).toFixed(2),
  );
  const byCat = new Map<string, number>();
  // Gastos del mes que siguen sin clasificar: cuántos son y cuánto suman.
  const unclassified = { count: 0, amount: 0 };
  for (const r of spendRows) {
    if (r.category === "Sin categoría") {
      unclassified.count += 1;
      unclassified.amount = Number((unclassified.amount + (r.amount_pen ?? 0)).toFixed(2));
      continue;
    }
    byCat.set(r.category, Number(((byCat.get(r.category) ?? 0) + (r.amount_pen ?? 0)).toFixed(2)));
  }
  const top = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0];
  return { total, top: top ? { name: top[0], amount: top[1] } : null, unclassified };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = new URL(req.url);
  const token = url.searchParams.get("token") ??
    (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!WIDGET_TOKEN || token !== WIDGET_TOKEN) return json({ error: "unauthorized" }, 401);

  const now = limaYearMonth();
  const prev = now.month === 1 ? { year: now.year - 1, month: 12 } : { year: now.year, month: now.month - 1 };

  const [cur, prevData] = await Promise.all([
    monthTotals(now.year, now.month),
    monthTotals(prev.year, prev.month),
  ]);

  const monthLabel = new Date(Date.UTC(now.year, now.month - 1, 1))
    .toLocaleDateString("es-PE", { month: "long", year: "numeric", timeZone: "UTC" });

  return json({
    month_label: monthLabel,
    month_total: cur.total,
    prev_month_total: prevData.total,
    top_category: cur.top,
    unclassified: cur.unclassified,
    currency: "PEN",
  });
});
