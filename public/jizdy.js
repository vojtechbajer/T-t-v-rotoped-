import { start, fromIso, number, czechDate, element } from "./common.js";

start((rides, weights) => {
  // Z více vážení za den platí poslední. Den jen s vážením má vlastní řádek.
  const kgByDay = new Map(weights.map((weight) => [weight.weighed_on, weight.kg]));
  const ridden = new Set(rides.map((ride) => ride.ridden_on));
  const days = [...rides, ...[...kgByDay.keys()].filter((day) => !ridden.has(day)).map((day) => ({ ridden_on: day }))]
    .sort((a, b) => a.ridden_on.localeCompare(b.ridden_on));
  // Databáze řadí od nejstarší, v tabulce je nahoře nejnovější.
  const show = (value) => (value == null ? "–" : number(value));
  const rows = days.reverse().map((ride) => {
    const kg = kgByDay.get(ride.ridden_on);
    kgByDay.delete(ride.ridden_on); // u dne s více jízdami stačí hmotnost jednou
    const values = [czechDate(fromIso(ride.ridden_on)), show(ride.km), show(ride.minutes), show(ride.kcal), show(kg)];
    return element("tr", {}, ...values.map((text) => element("td", { textContent: text })));
  });
  document.querySelector("#rows").replaceChildren(...rows);
  document.querySelector("table").hidden = rows.length === 0;
  document.querySelector("#empty").hidden = rows.length > 0;
});
