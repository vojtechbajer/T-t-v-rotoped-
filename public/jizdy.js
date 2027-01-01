import { start, fromIso, number, czechDate, element } from "./common.js";

/** Databáze řadí od nejstarší, v tabulce je nahoře nejnovější. */
function fill(id, items, columns) {
  const section = document.getElementById(id);
  const rows = [...items].reverse().map((item) =>
    element("tr", {}, ...columns(item).map((text) => element("td", { textContent: text }))));
  section.querySelector("tbody").replaceChildren(...rows);
  section.querySelector("table").hidden = rows.length === 0;
  section.querySelector("p").hidden = rows.length > 0;
}

const buttons = document.querySelectorAll("[data-list]");
for (const button of buttons) {
  button.addEventListener("click", () => {
    for (const other of buttons) {
      other.setAttribute("aria-pressed", other === button);
      document.getElementById(other.dataset.list).hidden = other !== button;
    }
    scrollTo(0, 0);
  });
}

start((rides, weights) => {
  fill("rides", rides, (ride) =>
    [czechDate(fromIso(ride.ridden_on)), number(ride.km), number(ride.minutes), ride.kcal === null ? "–" : number(ride.kcal)]);
  fill("weights", weights, (weight) => [czechDate(fromIso(weight.weighed_on)), number(weight.kg)]);
});
