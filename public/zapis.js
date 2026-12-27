import { call, start, iso, fromIso, number, plural, czechDate, streaks, element } from "./common.js";

const $ = (id) => document.getElementById(id);
const form = $("ride");
const LIMITS = {
  minutes: { min: 1, max: 1440, whole: true, error: "Doba musí být celé číslo v minutách, třeba 30." },
  km: { min: 0, max: 1000, whole: false, error: "Vzdálenost napiš v kilometrech, třeba 12,5." },
  kcal: { min: 0, max: 10000, whole: true, error: "Kalorie musí být celé číslo, třeba 250." },
};

let rides = [];
let selected = iso(new Date());
let shown = firstOfMonth(new Date());
let rideId = newId();
let fresh = null;
let toastTimer;

function firstOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function newId() {
  return crypto.randomUUID();
}

function say(text) {
  $("message").textContent = text;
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

async function add(ride) {
  await call("add_ride", {
    p_id: ride.id, p_ridden_on: ride.ridden_on, p_minutes: ride.minutes, p_km: ride.km, p_kcal: ride.kcal,
  });
  rides.push(ride);
  fresh = ride.ridden_on;
  select(ride.ridden_on);
}

async function remove(ride) {
  await call("delete_ride", { p_id: ride.id });
  rides = rides.filter((other) => other.id !== ride.id);
  select(ride.ridden_on);
}

async function undoAdd(ride) {
  try {
    await remove(ride);
    for (const name of Object.keys(LIMITS)) $(name).value = ride[name] === null ? "" : String(ride[name]).replace(".", ",");
    toast("Zápis je zrušený");
  } catch {
    toast("Zrušit se to nepodařilo", "Zkusit znovu", () => undoAdd(ride));
  }
}

async function undoRemove(ride) {
  try {
    await add(ride);
    toast("Jízda je zpátky");
  } catch {
    toast("Vrátit se to nepodařilo", "Zkusit znovu", () => undoRemove(ride));
  }
}

function read(name) {
  const text = $(name).value.trim().replace(",", ".");
  const { min, max, whole, error } = LIMITS[name];
  const pattern = whole ? /^\d+$/ : /^\d+(\.\d{1,2})?$/;
  const value = Number(text);
  if (pattern.test(text) && value >= min && value <= max) return value;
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
  $("date").max = today;
  $("date").value = selected;
  const date = fromIso(selected);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  $("pick").textContent = sameYear ? `${date.getDate()}. ${date.getMonth() + 1}.` : czechDate(date);
  $("pick").setAttribute("aria-label", `${$("pick").textContent}, změnit den`);

  $("month").textContent = shown.toLocaleDateString("cs-CZ", { month: "long", year: "numeric" });
  $("next").disabled = shown >= firstOfMonth(new Date());

  drawStreak(today);

  const done = new Set(rides.map((ride) => ride.ridden_on));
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

const inRow = (n) => `${plural(n, "den", "dny", "dní")} v řadě`;
const currentStreak = () => streaks(rides.map((ride) => ride.ridden_on), iso(new Date()));

function drawStreak(today) {
  const { current, best, doneToday } = currentStreak();
  $("streak-title").textContent = current ? inRow(current) : "Začni sérii";
  let note = `Rekord ${plural(best, "den", "dny", "dní")}`;
  if (!best) note = "Zapiš první jízdu";
  else if (current && !doneToday) note = "Dnes ještě nezapsáno";
  else if (current > 1 && current === best) note = "To je tvůj rekord";
  $("streak-note").textContent = note;
  $("streak").classList.toggle("lit", doneToday);
  $("streak").classList.toggle("fresh", fresh === today);
}

function drawDay() {
  const date = fromIso(selected);
  const items = rides.filter((ride) => ride.ridden_on === selected).map((ride) => {
    const button = element("button", { type: "button", textContent: "Smazat" });
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await remove(ride);
        toast("Jízda je smazaná", "Zpět", () => undoRemove(ride));
      } catch {
        button.disabled = false;
        toast("Smazat se to nepodařilo. Zkontroluj internet.");
      }
    });
    const values = [`${number(ride.km)} km`, `${number(ride.minutes)} min`];
    if (ride.kcal !== null) values.push(`${number(ride.kcal)} kcal`);
    return element("li", {}, values.join(" · "), button);
  });
  $("day").replaceChildren(
    element("h2", { textContent: czechDate(date) }),
    items.length ? element("ul", {}, ...items) : element("p", { textContent: "Zatím nezapsáno" }),
  );
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if ($("save").disabled) return;
  let ride;
  try {
    ride = { id: rideId, ridden_on: selected, km: read("km"), minutes: read("minutes"), kcal: $("kcal").value.trim() ? read("kcal") : null };
  } catch (error) {
    say(error.message);
    return;
  }

  $("save").disabled = true;
  say("");
  hideToast();
  try {
    const before = currentStreak();
    await add(ride);
    const after = currentStreak();
    rideId = newId();
    for (const name of Object.keys(LIMITS)) $(name).value = "";
    document.activeElement?.blur();
    let text = "Jízda je zapsaná";
    if (after.current > 1 && after.current > before.best) text = `Nový rekord: ${inRow(after.current)}`;
    else if (after.current > 1 && after.current > before.current) text = `Zapsáno, ${inRow(after.current)}`;
    toast(text, "Zpět", () => undoAdd(ride));
  } catch {
    say("Neuložilo se to. Zkontroluj internet a zkus to znovu.");
  } finally {
    $("save").disabled = false;
  }
});

$("more").addEventListener("click", () => {
  showKcal(true);
  $("kcal").focus();
});

$("pick").addEventListener("click", () => $("date").showPicker());
$("date").addEventListener("change", (event) => {
  const { value, max } = event.target;
  say("");
  select(value && value <= max ? value : max);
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

start((loaded) => {
  rides = loaded;
  // Kdo naposledy zapsal kalorie, má políčko rovnou otevřené.
  showKcal(rides.length > 0 && rides.at(-1).kcal !== null);
  draw();
});
