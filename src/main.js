import { CRITERIA, rankModels, findSensitivityFlips, parseModelsCsv } from "./ranker.js";

const DEFAULT_MODELS = [
  { name: "Frontier-Reasoner (API)", reasoning: 96, json: 94, speed: 52, context: 92, price: 32, open_weights: 0 },
  { name: "Balanced-Flagship (API)", reasoning: 90, json: 95, speed: 74, context: 88, price: 62, open_weights: 0 },
  { name: "Fast-Mini (API)", reasoning: 76, json: 88, speed: 96, context: 78, price: 95, open_weights: 0 },
  { name: "Open-70B-Instruct", reasoning: 86, json: 85, speed: 60, context: 75, price: 78, open_weights: 100 },
  { name: "Open-8B-Quantized", reasoning: 68, json: 79, speed: 92, context: 68, price: 96, open_weights: 100 },
];

const PRESETS = {
  balanced: { reasoning: 3, json: 3, speed: 3, context: 2, price: 3, open_weights: 1 },
  agents: { reasoning: 5, json: 5, speed: 3, context: 4, price: 2, open_weights: 0 },
  extraction: { reasoning: 2, json: 5, speed: 5, context: 3, price: 5, open_weights: 1 },
  selfhosted: { reasoning: 3, json: 3, speed: 3, context: 2, price: 3, open_weights: 5 },
};

const els = {
  csvInput: document.getElementById("csv-input"),
  preset: document.getElementById("preset-select"),
  scorecard: document.getElementById("scorecard"),
  weightsView: document.getElementById("weights-view"),
  sensitivityView: document.getElementById("sensitivity-view"),
  rankingView: document.getElementById("ranking-view"),
  matrixView: document.getElementById("matrix-view"),
};

let models = DEFAULT_MODELS;
let weights = { ...PRESETS.balanced };

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function renderWeights() {
  els.weightsView.innerHTML = CRITERIA.map((c) => `
    <div class="weight-row">
      <label class="weight-label" for="w-${c.key}">
        <span class="dot" style="background:${c.color}"></span>${c.label}
      </label>
      <input id="w-${c.key}" data-key="${c.key}" type="range" min="0" max="5" step="1" value="${weights[c.key]}" />
      <span class="weight-val" id="wv-${c.key}">${weights[c.key]}</span>
    </div>
  `).join("");

  els.weightsView.querySelectorAll('input[type="range"]').forEach((input) => {
    input.addEventListener("input", () => {
      weights[input.dataset.key] = Number(input.value);
      document.getElementById(`wv-${input.dataset.key}`).textContent = input.value;
      renderResults();
    });
  });
}

function renderResults() {
  const ranked = rankModels(models, weights);
  const top = ranked[0];
  const runnerUp = ranked[1];
  const margin = top && runnerUp ? (top.score - runnerUp.score).toFixed(1) : "—";
  const paretoCount = ranked.filter((r) => r.pareto).length;
  const { flips } = findSensitivityFlips(models, weights);

  els.scorecard.innerHTML = `
    <span>Top Pick: <strong>${escapeHtml(top?.model.name ?? "—")}</strong></span>
    <span>Score: <strong>${top ? top.score.toFixed(1) : "0.0"} / 100</strong></span>
    <span>Lead Margin: <strong>+${margin} pts</strong></span>
    <span>Pareto Frontier: <strong>${paretoCount} / ${ranked.length}</strong></span>
  `;

  els.sensitivityView.innerHTML = flips.length === 0
    ? `Sensitivity: <strong>${escapeHtml(top?.model.name ?? "—")}</strong> remains #1 even when any single priority is maxed to 5.`
    : `Sensitivity: maxing ${flips.map((f) => `<strong>${escapeHtml(f.criterion)}</strong> → ${escapeHtml(f.nextWinner)}`).join(" · ")} flips #1.`;

  els.rankingView.innerHTML = ranked.map((r, idx) => `
    <div class="rank-card${idx === 0 ? " top" : ""}">
      <div class="rank-head">
        <div>
          <span class="rank-name">#${idx + 1} ${escapeHtml(r.model.name)}</span>
          ${r.pareto ? `<span class="badge pareto">Pareto</span>` : ""}
        </div>
        <span class="rank-score">${r.score.toFixed(1)}</span>
      </div>
      <div class="stack-bar" title="Weighted contribution breakdown">
        ${r.contribs.map((ct) => `<div class="stack-seg" style="width:${ct.value.toFixed(2)}%;background:${ct.color}"></div>`).join("")}
      </div>
    </div>
  `).join("");

  const maxByKey = Object.fromEntries(
    CRITERIA.map((c) => [c.key, Math.max(...models.map((m) => m[c.key]))])
  );

  els.matrixView.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Model</th>
          ${CRITERIA.map((c) => `<th>${c.label}</th>`).join("")}
        </tr>
      </thead>
      <tbody>
        ${ranked.map((r) => `
          <tr>
            <td class="mono">${escapeHtml(r.model.name)}</td>
            ${CRITERIA.map((c) => {
              const v = r.model[c.key];
              return `<td class="${v === maxByKey[c.key] ? "best" : ""}">${v}</td>`;
            }).join("")}
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

els.preset.addEventListener("change", () => {
  weights = { ...PRESETS[els.preset.value] };
  renderWeights();
  renderResults();
});

els.csvInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const parsed = parseModelsCsv(await file.text());
  if (parsed.length > 0) { models = parsed; renderResults(); }
});

window.addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("dragover"); });
window.addEventListener("dragleave", () => document.body.classList.remove("dragover"));
window.addEventListener("drop", async (e) => {
  e.preventDefault();
  document.body.classList.remove("dragover");
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  const parsed = parseModelsCsv(await file.text());
  if (parsed.length > 0) { models = parsed; renderResults(); }
});

renderWeights();
renderResults();
