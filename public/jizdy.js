import { start, fromIso, number, czechDate, element } from "./common.js";

start((rides) => {
  // Databáze řadí od nejstarší, v tabulce je nahoře nejnovější.
  const rows = [...rides].reverse().map((ride) => {
    const values = [czechDate(fromIso(ride.ridden_on)), number(ride.km), number(ride.minutes), ride.kcal === null ? "–" : number(ride.kcal)];
    return element("tr", {}, ...values.map((text) => element("td", { textContent: text })));
  });
  document.querySelector("#rows").replaceChildren(...rows);
  document.querySelector("table").hidden = rows.length === 0;
  document.querySelector("#empty").hidden = rows.length > 0;
});
