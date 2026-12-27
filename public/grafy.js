import { start, iso, number, plural, czechDate, element } from "./common.js";

const SERIES = [
  { key: "km", title: "Vzdálenost", unit: "km", color: "var(--distance)" },
  { key: "minutes", title: "Doba", unit: "min", color: "var(--time)" },
  { key: "kcal", title: "Kalorie", unit: "kcal", color: "var(--energy)" },
];
const HEIGHT = 118;
const TOP = 8;
const BOTTOM = 22;

let rides = [];
let range = "days";
let active = null;

/** Sečte jízdy po dnech nebo po měsících, včetně období bez jízdy. */
function buckets() {
  const now = new Date();
  const list = [];
  if (range === "days") {
    for (let i = 29; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      list.push({
        id: iso(date),
        name: czechDate(date),
        tick: i % 7 === 0 ? `${date.getDate()}. ${date.getMonth() + 1}.` : "",
      });
    }
  } else {
    for (let i = 11; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      list.push({
        id: iso(date).slice(0, 7),
        name: date.toLocaleDateString("cs-CZ", { month: "long", year: "numeric" }),
        tick: String(date.getMonth() + 1),
      });
    }
  }
  const byId = new Map(list.map((bucket) => [bucket.id, Object.assign(bucket, { rides: 0, withKcal: 0, minutes: 0, km: 0, kcal: 0 })]));
  for (const ride of rides) {
    const bucket = byId.get(ride.ridden_on.slice(0, range === "days" ? 10 : 7));
    if (!bucket) continue;
    bucket.rides += 1;
    if (ride.kcal !== null) bucket.withKcal += 1;
    for (const { key } of SERIES) bucket[key] += ride[key] ?? 0;
  }
  return list;
}

/** Nejbližší pěkné číslo, aby osa měla kulaté popisky. */
function niceMax(value) {
  if (value <= 0) return 10;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 6, 8, 10].find((step) => step * power >= value) * power;
}

/** Hodnota s jednotkou. Jízdy bez zapsaných kalorií mají pomlčku, ne nulu. */
function value(bucket, key, unit = "") {
  if (key === "kcal" && bucket.rides > 0 && bucket.withKcal === 0) return "–";
  return `${number(bucket[key])} ${unit}`.trim();
}

function svg(tag, attributes, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Nakreslí graf a vrátí funkci, která v něm zvýrazní sloupec. */
function drawChart(series, data, total, pick) {
  const readout = element("p", { className: "readout" });
  const plot = svg("svg", { role: "img", tabindex: 0 });
  const period = range === "days" ? "za posledních 30 dní" : "za posledních 12 měsíců";
  plot.setAttribute("aria-label", `${series.title} ${period}, celkem ${number(total)} ${series.unit}. Jednotlivé hodnoty jsou v tabulce pod grafy.`);
  const header = element("header", {}, element("h2", {}, series.title, element("span", { textContent: ` (${series.unit})` })), readout);
  $charts.append(element("section", { className: "chart" }, header, plot));

  const max = niceMax(Math.max(...data.map((bucket) => bucket[series.key])));
  const width = plot.clientWidth;
  const left = 12 + 8 * number(max).length;
  const slot = (width - left) / data.length;
  const bar = Math.min(24, slot - 2);
  const floor = HEIGHT - BOTTOM;
  const y = (value) => floor - (value / max) * (floor - TOP);

  const guide = svg("rect", { class: "guide", y: TOP, width: slot, height: floor - TOP, visibility: "hidden" });
  plot.append(guide);
  for (const step of [0, max / 2, max]) {
    plot.append(
      svg("line", { class: step ? "grid" : "base", x1: left, x2: width, y1: y(step), y2: y(step) }),
      svg("text", { x: left - 6, y: y(step) + 5, "text-anchor": "end" }, number(step)),
    );
  }
  data.forEach((bucket, i) => {
    const x = left + i * slot + (slot - bar) / 2;
    const top = y(bucket[series.key]);
    if (bucket[series.key] > 0) {
      const r = Math.min(4, bar / 2, floor - top);
      plot.append(svg("path", {
        fill: series.color,
        d: `M${x} ${floor}V${top + r}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${floor}z`,
      }));
    }
    if (bucket.tick) {
      const last = i === data.length - 1 && range === "days";
      plot.append(svg("text", { x: last ? width : x + bar / 2, y: HEIGHT - 6, "text-anchor": last ? "end" : "middle" }, bucket.tick));
    }
  });

  const point = (event) => pick(Math.floor((event.clientX - plot.getBoundingClientRect().left - left) / slot));
  plot.addEventListener("pointerdown", point);
  plot.addEventListener("pointermove", point);
  plot.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    pick((active ?? data.length) + step);
  });

  return (i) => {
    guide.setAttribute("x", left + i * slot);
    guide.setAttribute("visibility", "visible");
    readout.replaceChildren(`${data[i].name}  `, element("b", { textContent: value(data[i], series.key, series.unit) }));
  };
}

const $charts = document.querySelector("#charts");

function draw() {
  const data = buckets();
  const sum = (key) => data.reduce((total, bucket) => total + bucket[key], 0);

  document.querySelector("#totals").replaceChildren(...SERIES.map(({ key, unit }) =>
    element("div", {}, element("b", { textContent: number(sum(key)) }), element("span", { textContent: unit }))));
  const count = sum("rides");
  document.querySelector("#rides").textContent = count
    ? `${plural(count, "jízda", "jízdy", "jízd")}. Klepni na sloupec a uvidíš hodnoty.`
    : "V tomhle období není žádná jízda.";

  $charts.replaceChildren();
  // Klepnutí v jednom grafu ukáže stejný den ve všech třech.
  active = null;
  const pick = (i) => {
    active = Math.max(0, Math.min(data.length - 1, i));
    for (const highlight of highlights) highlight(active);
  };
  const highlights = SERIES.map((series) => drawChart(series, data, sum(series.key), pick));

  const rows = data.filter((bucket) => bucket.rides > 0).reverse().map((bucket) =>
    element("tr", {}, ...[bucket.name, number(bucket.km), number(bucket.minutes), value(bucket, "kcal")].map((text) => element("td", { textContent: text }))));
  document.querySelector("#rows").replaceChildren(...rows);
  for (const button of document.querySelectorAll("[data-range]")) {
    button.setAttribute("aria-pressed", button.dataset.range === range);
  }
}

for (const button of document.querySelectorAll("[data-range]")) {
  button.addEventListener("click", () => {
    range = button.dataset.range;
    draw();
  });
}

let width = innerWidth;
addEventListener("resize", () => {
  if (innerWidth === width) return;
  width = innerWidth;
  if (!document.querySelector("main").hidden) draw();
});

start((loaded) => {
  rides = loaded;
  draw();
});
