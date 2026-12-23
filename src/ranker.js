export const CRITERIA = [
  { key: "reasoning", label: "Reasoning", color: "#6495ED" },
  { key: "json", label: "Structured JSON", color: "#00BCD4" },
  { key: "speed", label: "Latency / Speed", color: "#7FFFD4" },
  { key: "context", label: "Context Window", color: "#FFCD33" },
  { key: "price", label: "Price Efficiency", color: "#D8FF00" },
  { key: "open_weights", label: "Self-Hostable", color: "#FF6633" },
];

export function isParetoOptimal(candidate, allModels) {
  const keys = CRITERIA.map((c) => c.key);
  for (const other of allModels) {
    if (other.name === candidate.name) continue;
    const allGe = keys.every((k) => other[k] >= candidate[k]);
    const anyGt = keys.some((k) => other[k] > candidate[k]);
    if (allGe && anyGt) return false;
  }
  return true;
}

export function rankModels(models, weights) {
  const totalWeight = CRITERIA.reduce((s, c) => s + Math.max(0, weights[c.key] ?? 0), 0) || 1;
  return models
    .map((model) => {
      const contribs = CRITERIA.map((c) => {
        const w = Math.max(0, weights[c.key] ?? 0) / totalWeight;
        return { key: c.key, color: c.color, value: model[c.key] * w };
      });
      const score = contribs.reduce((s, x) => s + x.value, 0);
      return {
        model,
        score,
        contribs,
        pareto: isParetoOptimal(model, models),
      };
    })
    .sort((a, b) => b.score - a.score);
}

export function findSensitivityFlips(models, weights) {
  const baseRanked = rankModels(models, weights);
  const winner = baseRanked[0]?.model.name;
  const flips = [];

  for (const c of CRITERIA) {
    const bumped = { ...weights, [c.key]: 5 };
    if (weights[c.key] === 5) continue;
    const alt = rankModels(models, bumped)[0];
    if (alt && alt.model.name !== winner) {
      flips.push({ criterion: c.label, nextWinner: alt.model.name });
    }
  }
  return { winner, flips };
}

export function parseModelsCsv(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const vals = line.split(",").map((v) => v.trim());
    const obj = Object.fromEntries(headers.map((h, i) => [h, vals[i] ?? ""]));
    const row = { name: obj.name || "Unnamed Model" };
    for (const c of CRITERIA) {
      const num = Number(obj[c.key]);
      row[c.key] = Number.isFinite(num) ? Math.min(100, Math.max(0, num)) : 50;
    }
    return row;
  });
}
