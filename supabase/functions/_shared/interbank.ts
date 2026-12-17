// Lectura de las constancias de Interbank (Plin, Yape desde Interbank,
// transferencias, pagos con débito y pagos de tarjeta). El asunto del correo
// solo dice "Constancia de ..."; el dato útil viene en campos "Etiqueta / valor".

export interface BankReceipt {
  merchant: string | null; // destinatario o comercio real
  isPerson: boolean; // vino como "Destinatario" (persona o empresa)
  ownMoney: "card_payment" | "own_account" | "fx" | null; // no es gasto
}

const OWN_ACCOUNT = /^(cuenta (simple|sueldo|corriente|negocios|millonaria)|ahorro)\b/i;
const FX_HOUSES = /\b(tucambista|kambista|rextie)\b/i;

function field(text: string, label: string): string | null {
  const m = text.match(new RegExp(`(?:^|\\n)[ \\t]*${label}[ \\t]*\\r?\\n\\s*([^\\r\\n]+)`, "i"));
  return m ? m[1].trim() || null : null;
}

export function isReceipt(text: string | null | undefined): boolean {
  return !!text && /interbank/i.test(text) && /constancia de/i.test(text);
}

export function parseReceipt(text: string | null | undefined): BankReceipt | null {
  if (!isReceipt(text)) return null;
  const t = text as string;
  const shop = field(t, "Comercio");
  const recipient = field(t, "Destinatario");
  const account = field(t, "Cuenta destino");
  const card = field(t, "Tarjeta de cr[eé]dito");
  if (shop) return { merchant: shop, isPerson: false, ownMoney: null };
  if (recipient) {
    return { merchant: recipient, isPerson: true, ownMoney: FX_HOUSES.test(recipient) ? "fx" : null };
  }
  if (account) {
    return OWN_ACCOUNT.test(account)
      ? { merchant: `Entre mis cuentas: ${account}`, isPerson: false, ownMoney: "own_account" }
      : { merchant: account, isPerson: true, ownMoney: null };
  }
  if (card) return { merchant: `Pago de tarjeta ${card}`, isPerson: false, ownMoney: "card_payment" };
  return null;
}

/** Reglas por palabra completa: "MORA" no debe coincidir con "TIMORAN". */
export function categorizeWholeWord(
  name: string,
  rules: { match_text: string; category: string; priority: number }[],
): string {
  const padded = ` ${name.toUpperCase().replace(/\s+/g, " ").trim()} `;
  let best: { category: string; priority: number } | null = null;
  for (const r of rules) {
    const w = (r.match_text ?? "").toUpperCase().trim();
    if (w && padded.includes(` ${w} `) && (!best || r.priority > best.priority)) best = r;
  }
  return best ? best.category : "Sin categoría";
}

/** "IZI SANIFARMA" e "IZI SANIFARMA SANTIAGO DE SUR" son el mismo comercio. */
export function sameShop(a: string, b: string): boolean {
  const [s, l] = [a, b].map((x) => x.toUpperCase().replace(/\s+\d+$/, "").trim()).sort((x, y) => x.length - y.length);
  return s.length >= 5 && (l === s || l.startsWith(s + " "));
}
