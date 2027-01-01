import { call, start, iso, fromIso, number, plural, czechDate, element } from "./common.js";

const $ = (id) => document.getElementById(id);
const LIMITS = {
  minutes: { min: 1, max: 1440, error: "Dobu napiš v minutách, třeba 30 nebo 45,5." },
  km: { min: 0, max: 1000, error: "Vzdálenost napiš v kilometrech, třeba 12,5." },
  kcal: { min: 0, max: 10000, error: "Kalorie napiš jako číslo, třeba 250 nebo 250,5." },
  kg: { min: 20, max: 300, error: "Hmotnost napiš v kilogramech, třeba 84,5." },
};
/** Jízda a hmotnost se zapisují, mažou i vrací stejně, liší se jen tímhle. */
const KINDS = {
  ride: {
    form: $("ride"), save: $("save"), message: $("message"), button: $("mode-ride"), fields: ["km", "minutes", "kcal"], day: "ridden_on", items: [],
    added: "Jízda je zapsaná", removed: "Jízda je smazaná", restored: "Jízda je zpátky",
    add: (ride) => call("add_ride", { p_id: ride.id, p_ridden_on: ride.ridden_on, p_minutes: ride.minutes, p_km: ride.km, p_kcal: ride.kcal }),
    remove: (ride) => call("delete_ride", { p_id: ride.id }),
    read: () => ({ km: read("km"), minutes: read("minutes"), kcal: $("kcal").value.trim() ? read("kcal") : null }),
    text: (ride) => [`${number(ride.km)} km`, `${number(ride.minutes)} min`, ...(ride.kcal === null ? [] : [`${number(ride.kcal)} kcal`])].join(" · "),
  },
  weight: {
    form: $("weight"), save: $("save-weight"), message: $("weight-message"), button: $("mode-weight"), fields: ["kg"], day: "weighed_on", items: [],
    added: "Hmotnost je zapsaná", removed: "Hmotnost je smazaná", restored: "Hmotnost je zpátky",
    add: (weight) => call("add_weight", { p_id: weight.id, p_weighed_on: weight.weighed_on, p_kg: weight.kg }),
    remove: (weight) => call("delete_weight", { p_id: weight.id }),
    read: () => ({ kg: read("kg") }),
    text: (weight) => `${number(weight.kg)} kg`,
  },
};

let mode = KINDS.ride;
let selected = iso(new Date());
let shown = firstOfMonth(new Date());
let fresh = null;
let toastTimer;
const FUTURE = "Tenhle den ještě nenastal. Zapíšeš do něj, až přijde.";

function firstOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/** Kalendář i výběr data sahají do konce příštího roku. */
function lastDay() {
  return new Date(new Date().getFullYear() + 1, 11, 31);
}

function newId() {
  return crypto.randomUUID();
}

function say(text) {
  mode.message.textContent = text;
}

/** Krátká hláška dole. Tlačítko s akcí zmizí po 5 sekundách i s ní. */
function toast(text, label, action) {
  const [message, button] = $("toast").children;
  message.textContent = text;
  button.hidden = !action;
  button.textContent = label ?? "";
  button.onclick = () => {
    hideToast();
    action();
  };
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 5000);
}

function hideToast() {
  clearTimeout(toastTimer);
  $("toast").hidden = true;
}

function showKcal(visible) {
  $("kcal-field").hidden = !visible;
  $("more").hidden = visible;
  $("fields").classList.toggle("three", visible);
}

function setMode(kind) {
  say("");
  mode = kind;
  for (const other of Object.values(KINDS)) {
    other.form.hidden = other !== kind;
    other.button.setAttribute("aria-pressed", other === kind);
  }
}

async function add(kind, item) {
  await kind.add(item);
  kind.items.push(item);
  kind.items.sort((a, b) => a[kind.day].localeCompare(b[kind.day]));
  if (kind === KINDS.ride) fresh = item.ridden_on;
  select(item[kind.day]);
}

async function remove(kind, item) {
  await kind.remove(item);
  kind.items = kind.items.filter((other) => other.id !== item.id);
  select(item[kind.day]);
}

async function undoAdd(kind, item) {
  try {
    await remove(kind, item);
    setMode(kind);
    for (const name of kind.fields) $(name).value = item[name] === null ? "" : String(item[name]).replace(".", ",");
    toast("Zápis je zrušený");
  } catch {
    toast("Zrušit se to nepodařilo", "Zkusit znovu", () => undoAdd(kind, item));
  }
}

async function undoRemove(kind, item) {
  try {
    await add(kind, item);
    toast(kind.restored);
  } catch {
    toast("Vrátit se to nepodařilo", "Zkusit znovu", () => undoRemove(kind, item));
  }
}

function read(name) {
  // Bere čárku i tečku, podle toho, co klávesnice telefonu nabídne.
  const text = $(name).value.replace(/\s/g, "").replace(",", ".");
  const { min, max, error } = LIMITS[name];
  const value = Math.round(Number(text) * 100) / 100;
  if (/^(\d+\.?\d*|\.\d+)$/.test(text) && value >= min && value <= max) return value;
  $(name).focus();
  throw new RangeError(error);
}

function select(day) {
  selected = day;
  shown = firstOfMonth(fromIso(day));
  draw();
}

function draw() {
  const today = iso(new Date());
  $("date").max = iso(lastDay());
  $("date").value = selected;
  const date = fromIso(selected);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  $("pick").textContent = sameYear ? `${date.getDate()}. ${date.getMonth() + 1}.` : czechDate(date);
  $("pick").setAttribute("aria-label", `${$("pick").textContent}, změnit den`);

  $("month").textContent = shown.toLocaleDateString("cs-CZ", { month: "long", year: "numeric" });
  // Dopředu jde listovat do konce příštího roku, zapisovat jen do dneška.
  $("next").disabled = shown >= firstOfMonth(lastDay());

  const done = new Set(KINDS.ride.items.map((ride) => ride.ridden_on));
  const prefix = iso(shown).slice(0, 7);
  const count = [...done].filter((day) => day.startsWith(prefix)).length;
  $("count").textContent = count ? `${plural(count, "den", "dny", "dní")} na kole` : "Zatím žádná jízda";

  const cells = ["po", "út", "st", "čt", "pá", "so", "ne"].map((name) => element("span", { textContent: name }));
  const length = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate();
  for (let n = 1; n <= length; n++) {
    const day = `${prefix}-${String(n).padStart(2, "0")}`;
    const button = element("button", { type: "button", textContent: n, disabled: day > today });
    if (n === 1) button.style.gridColumnStart = ((shown.getDay() + 6) % 7) + 1;
    button.classList.toggle("done", done.has(day));
    button.classList.toggle("today", day === today);
    button.classList.toggle("selected", day === selected);
    button.classList.toggle("fresh", day === fresh);
    button.setAttribute("aria-label", `${n}.${done.has(day) ? ", zapsaná jízda" : ""}`);
    button.setAttribute("aria-pressed", day === selected);
    button.addEventListener("click", () => {
      say("");
      select(day);
      $("days").querySelector(".selected").focus({ preventScroll: true });
    });
    cells.push(button);
  }
  $("days").replaceChildren(...cells);
  fresh = null;
  drawDay();
}

function drawDay() {
  const date = fromIso(selected);
  const items = Object.values(KINDS).flatMap((kind) => kind.items.filter((item) => item[kind.day] === selected).map((item) => {
    const button = element("button", { type: "button", textContent: "Smazat" });
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await remove(kind, item);
        toast(kind.removed, "Zpět", () => undoRemove(kind, item));
      } catch {
        button.disabled = false;
        toast("Smazat se to nepodařilo. Zkontroluj internet.");
      }
    });
    return element("li", {}, kind.text(item), button);
  }));
  $("day").replaceChildren(
    element("h2", { textContent: czechDate(date) }),
    items.length ? element("ul", {}, ...items) : element("p", { textContent: "Zatím nezapsáno" }),
  );

  const last = KINDS.weight.items.at(-1);
  $("last").replaceChildren(...(last
    ? [`Naposledy ${fromIso(last.weighed_on).getDate()}. ${fromIso(last.weighed_on).getMonth() + 1}.`, element("b", { textContent: `${number(last.kg)} kg` })]
    : []));
}

for (const kind of Object.values(KINDS)) {
  // Id se mění až po uložení, takže opakovaný pokus nezapíše totéž dvakrát.
  let id = newId();
  kind.button.addEventListener("click", () => setMode(kind));
  kind.form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (kind.save.disabled) return;
    if (selected > iso(new Date())) {
      say(FUTURE);
      return;
    }
    let item;
    try {
      item = { id, [kind.day]: selected, ...kind.read() };
    } catch (error) {
      say(error.message);
      return;
    }

    kind.save.disabled = true;
    say("");
    hideToast();
    try {
      await add(kind, item);
      id = newId();
      for (const name of kind.fields) $(name).value = "";
      document.activeElement?.blur();
      toast(kind.added, "Zpět", () => undoAdd(kind, item));
    } catch {
      kind.message.textContent = "Neuložilo se to. Zkontroluj internet a zkus to znovu.";
    } finally {
      kind.save.disabled = false;
    }
  });
}

$("more").addEventListener("click", () => {
  showKcal(true);
  $("kcal").focus();
});

$("pick").addEventListener("click", () => $("date").showPicker());
$("date").addEventListener("change", (event) => {
  const today = iso(new Date());
  const day = event.target.value || today;
  say(day > today ? FUTURE : "");
  select(day);
});
$("previous").addEventListener("click", () => turn(-1));
$("next").addEventListener("click", () => turn(1));

function turn(step) {
  shown = new Date(shown.getFullYear(), shown.getMonth() + step, 1);
  draw();
}

// Appka zůstává na telefonu otevřená přes noc, ráno má nabídnout nový den.
let openedOn = iso(new Date());
document.addEventListener("visibilitychange", () => {
  const today = iso(new Date());
  if (document.hidden || today === openedOn) return;
  openedOn = today;
  say("");
  select(today);
});

start((rides, weights) => {
  KINDS.ride.items = rides;
  KINDS.weight.items = weights;
  // Kdo naposledy zapsal kalorie, má políčko rovnou otevřené.
  showKcal(rides.length > 0 && rides.at(-1).kcal !== null);
  draw();
});
