import { call, start, iso, fromIso, number, plural, element } from "./common.js";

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

function firstOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function newId() {
  return crypto.randomUUID();
}

function say(text, isError = false) {
  $("message").textContent = text;
  $("message").classList.toggle("error", isError);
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
  document.querySelector("h1").textContent = selected === today ? "Kolik jsi dnes ujel?" : "Kolik jsi ujel?";

  $("month").textContent = shown.toLocaleDateString("cs-CZ", { month: "long", year: "numeric" });
  $("next").disabled = shown >= firstOfMonth(new Date());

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

function drawDay() {
  const title = fromIso(selected).toLocaleDateString("cs-CZ", { weekday: "long", day: "numeric", month: "long" });
  const list = rides.filter((ride) => ride.ridden_on === selected);
  const items = list.map((ride) => {
    const remove = element("button", { type: "button", textContent: "Smazat" });
    remove.addEventListener("click", async () => {
      // Mazání potvrzuje druhé klepnutí.
      if (!remove.dataset.sure) {
        remove.dataset.sure = "1";
        remove.textContent = "Opravdu smazat?";
        return;
      }
      remove.disabled = true;
      try {
        await call("delete_ride", { p_id: ride.id });
        rides = rides.filter((other) => other !== ride);
        draw();
      } catch {
        remove.disabled = false;
        remove.textContent = "Nejde to, zkusit znovu";
      }
    });
    return element("li", {}, `${number(ride.minutes)} min, ${number(ride.km)} km, ${number(ride.kcal)} kcal`, remove);
  });
  $("day").replaceChildren(
    element("h2", { textContent: title }),
    items.length ? element("ul", {}, ...items) : element("p", { textContent: "Tenhle den nemáš zapsanou jízdu." }),
  );
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector("button");
  if (button.disabled) return;
  let ride;
  try {
    ride = { id: rideId, ridden_on: selected, minutes: read("minutes"), km: read("km"), kcal: read("kcal") };
  } catch (error) {
    say(error.message, true);
    return;
  }

  button.disabled = true;
  say("Ukládám…");
  try {
    await call("add_ride", {
      p_id: ride.id, p_ridden_on: ride.ridden_on, p_minutes: ride.minutes, p_km: ride.km, p_kcal: ride.kcal,
    });
    rides.push(ride);
    rideId = newId();
    for (const name of Object.keys(LIMITS)) $(name).value = "";
    document.activeElement?.blur();
    fresh = ride.ridden_on;
    select(ride.ridden_on);
    say("Zapsáno, den je zelený.");
    document.querySelector(".calendar").scrollIntoView({ block: "end" });
  } catch {
    say("Neuložilo se to. Zkontroluj internet a zkus to znovu.", true);
  } finally {
    button.disabled = false;
  }
});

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
  draw();
});
