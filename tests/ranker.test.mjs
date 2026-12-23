import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Load browser ES module without adding package.json ("type": "module").
async function loadEsm(relativePath) {
  const source = await readFile(new URL(relativePath, import.meta.url), "utf8");
  return import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
}

const {
  CRITERIA,
  isParetoOptimal,
  rankModels,
  findSensitivityFlips,
  parseModelsCsv,
} = await loadEsm("../src/ranker.js");

const SAMPLE_MODELS = [
  { name: "Alpha", reasoning: 95, json: 90, speed: 50, context: 90, price: 40, open_weights: 0 },
  { name: "Beta", reasoning: 80, json: 80, speed: 40, context: 80, price: 30, open_weights: 0 },
  { name: "Gamma", reasoning: 70, json: 85, speed: 95, context: 70, price: 95, open_weights: 100 },
];

test("CRITERIA exposes the six expected scoring keys", () => {
  assert.deepEqual(
    CRITERIA.map((c) => c.key),
    ["reasoning", "json", "speed", "context", "price", "open_weights"]
  );
});

test("isParetoOptimal identifies dominated, non-dominated, and tied models", () => {
  assert.equal(isParetoOptimal(SAMPLE_MODELS[0], SAMPLE_MODELS), true);
  assert.equal(isParetoOptimal(SAMPLE_MODELS[1], SAMPLE_MODELS), false);
  assert.equal(isParetoOptimal(SAMPLE_MODELS[2], SAMPLE_MODELS), true);

  const tied = [
    { name: "A", reasoning: 80, json: 80, speed: 80, context: 80, price: 80, open_weights: 80 },
    { name: "B", reasoning: 80, json: 80, speed: 80, context: 80, price: 80, open_weights: 80 },
  ];
  assert.equal(isParetoOptimal(tied[0], tied), true);
  assert.equal(isParetoOptimal(tied[0], [tied[0]]), true);
});

test("rankModels sorts descending and sums contributions to score", () => {
  const weights = { reasoning: 5, json: 2, speed: 0, context: 1, price: 0, open_weights: 0 };
  const ranked = rankModels(SAMPLE_MODELS, weights);
  assert.equal(ranked[0].model.name, "Alpha");
  assert.equal(ranked[0].pareto, true);
  assert.equal(ranked[1].model.name, "Beta");
  assert.equal(ranked[1].pareto, false);

  const expectedAlpha = (95 * 5 + 90 * 2 + 90 * 1) / 8;
  assert.ok(Math.abs(ranked[0].score - expectedAlpha) < 1e-9);
  const contribSum = ranked[0].contribs.reduce((s, c) => s + c.value, 0);
  assert.ok(Math.abs(contribSum - ranked[0].score) < 1e-9);
});

test("rankModels handles zero and negative weights safely", () => {
  const zeroRanked = rankModels(SAMPLE_MODELS, {
    reasoning: 0,
    json: -3,
    speed: 0,
    context: 0,
    price: 0,
    open_weights: 0,
  });
  assert.equal(zeroRanked.length, 3);
  for (const r of zeroRanked) {
    assert.equal(r.score, 0);
    assert.ok(Number.isFinite(r.score));
  }
});

test("findSensitivityFlips detects criteria that flip #1 and skips maxed weights", () => {
  const weights = { reasoning: 5, json: 3, speed: 1, context: 3, price: 1, open_weights: 1 };
  const { winner, flips } = findSensitivityFlips(SAMPLE_MODELS, weights);
  assert.equal(winner, "Alpha");
  assert.ok(flips.some((f) => f.criterion === "Self-Hostable" && f.nextWinner === "Gamma"));
  assert.ok(!flips.some((f) => f.criterion === "Reasoning"));

  const stable = findSensitivityFlips([SAMPLE_MODELS[0], SAMPLE_MODELS[1]], weights);
  assert.equal(stable.winner, "Alpha");
  assert.deepEqual(stable.flips, []);
});

test("parseModelsCsv parses rows, clamps values, defaults missing fields, and handles CRLF", () => {
  const csv = [
    "Name, Reasoning, JSON, Speed, Context, Price, Open_Weights",
    "Model-X, 120, -10, 75, bad, , 100",
    ", 80, 80, 80, 80, 80, 0",
  ].join("\r\n");

  const parsed = parseModelsCsv(csv);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], {
    name: "Model-X",
    reasoning: 100,
    json: 0,
    speed: 75,
    context: 50,
    price: 0, // Number("") === 0
    open_weights: 100,
  });
  assert.equal(parsed[1].name, "Unnamed Model");
  assert.deepEqual(parseModelsCsv(""), []);
  assert.deepEqual(parseModelsCsv("name,reasoning"), []);
});
