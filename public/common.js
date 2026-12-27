const SUPABASE_URL = "https://gukqqtixhufqlfspvuov.supabase.co";
// Veřejný klíč. Data chrání přístupový kód, který si ověřuje databáze.
const SUPABASE_KEY = "sb_publishable_W2nwrDcY_iSuZDDSxFEMyQ_bMHQ5dUm";
const CODE_KEY = "rotoped-kod";

const fromLink = new URLSearchParams(location.hash.slice(1)).get("kod");
if (fromLink) localStorage.setItem(CODE_KEY, fromLink);

class WrongCode extends Error {}

export async function call(name, args = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ p_code: localStorage.getItem(CODE_KEY) ?? "", ...args }),
    signal: AbortSignal.timeout(15000),
  });
  if (response.ok) return response.status === 204 ? null : response.json();
  const body = await response.json().catch(() => ({}));
  if (body.code === "28000") throw new WrongCode();
  throw new Error(body.message ?? `HTTP ${response.status}`);
}

/** Načte jízdy a zobrazí stránku. Bez platného kódu ukáže políčko na jeho zadání. */
export async function start(render) {
  const main = document.querySelector("main");
  const gate = document.querySelector("#gate");
  const status = document.querySelector("#status");
  gate.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    localStorage.setItem(CODE_KEY, gate.querySelector("input").value.trim().toLowerCase());
    load();
  });
  document.querySelector("#retry").addEventListener("click", load);

  async function load() {
    status.hidden = true;
    try {
      const rides = await call("list_rides");
      gate.hidden = true;
      main.hidden = false;
      render(rides);
    } catch (error) {
      if (error instanceof WrongCode) {
        gate.hidden = false;
        gate.querySelector(".error").textContent = localStorage.getItem(CODE_KEY) ? "Tenhle kód nesedí. Zkus ho opsat znovu." : "";
      } else {
        status.hidden = false;
      }
    }
  }
  // Návrat tlačítkem Zpět může ukázat starou kopii stránky, tak si data načti znovu.
  addEventListener("pageshow", (event) => event.persisted && load());
  await load();
}

/** Datum jako RRRR-MM-DD v místním čase. */
export function iso(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const fromIso = (text) => new Date(`${text}T12:00:00`);
export const number = (value) => value.toLocaleString("cs-CZ", { maximumFractionDigits: 2 });

export const czechDate = (date) => `${date.getDate()}. ${date.getMonth() + 1}. ${date.getFullYear()}`;

/** České tvary: plural(3, "den", "dny", "dní") → „3 dny“ */
export const plural = (n, one, few, many) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;

/**
 * Spočítá dny v řadě z dat RRRR-MM-DD. Dokud dnešek neskončí, šňůra ze včerejška pořád platí.
 */
export function streaks(dates, today) {
  const days = [...new Set(dates)].sort();
  const next = (day) => {
    const date = fromIso(day);
    date.setDate(date.getDate() + 1);
    return iso(date);
  };
  let run = 0;
  let best = 0;
  let previous = null;
  for (const day of days) {
    run = previous && next(previous) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  const doneToday = previous === today;
  const alive = doneToday || (previous !== null && next(previous) === today);
  return { current: alive ? run : 0, best, doneToday };
}

export function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
