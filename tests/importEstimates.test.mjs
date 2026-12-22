import test from "node:test";
import assert from "node:assert/strict";
import { estimateImport, recipeTime } from "../src/importEstimates.ts";

const draft = (extra) => ({
  title: "Quick dinner",
  ingredients: [],
  steps: [],
  source: "https://xhslink.com/o/Dish",
  videoText: false,
  caption: "",
  ...extra,
});

test("explicit values and existing timer estimates take priority", () => {
  const stated = draft({
    minutes: 45,
    servings: 4,
    ingredients: ["300 g beef"],
    steps: ["Pan-fry", "Stir-fry"],
  });
  assert.deepEqual(estimateImport(stated), stated);
  const timed = draft({
    minutes: 7,
    estimatedMinutes: true,
    servings: 1,
    steps: ["煎", "翻炒"],
  });
  assert.deepEqual(estimateImport(timed), timed);
  const pieces = draft({ servings: 6, portionYield: true, minutes: 30 });
  assert.deepEqual(estimateImport(pieces), pieces);
});

test("serving suggestions use main weights, declared portions and batch yield only", () => {
  for (const [line, expected] of [
    ["300 g 牛肉", 2],
    ["五花肉500克", 3],
    ["1.2 kg chicken breast", 8],
    ["1200 g 鸡胸肉", 8],
  ]) {
    const x = estimateImport(draft({ ingredients: [line, "盐少许"] }));
    assert.equal(x.servings, expected);
    assert.match(x.servingHint, /150 g/);
  }
  const pockets = estimateImport(draft({ title: "韭菜盒子", yieldPieces: 6 }));
  assert.equal(pockets.servings, 3);
  assert.equal(pockets.yieldPieces, 6);
  assert.equal(estimateImport(draft({ caption: "两人份" })).servings, 2);
  assert.equal(estimateImport(draft({ caption: "2–3人份" })).servings, 2);
});

test("a single serving is explicitly labelled as a fallback, never inferred from method quantities", () => {
  for (const ingredients of [
    [],
    ["牛肉酱300g"],
    ["300-500 g beef"],
    ["鸡胸肉3片"],
    ["300 g flour"],
    ["鸡肉300克", "300克牛肉"],
    ["beef stock 500 g"],
  ]) {
    const x = estimateImport(
      draft({ ingredients, steps: ["切成3-4片", "1斤肉配3克小苏打"] }),
    );
    assert.equal(x.servings, 1);
    assert.match(x.servingHint, /Default/);
  }
});

test("method-based estimates do not alter any original text", () => {
  for (const [title, steps, n] of [
    ["Pesto pasta", ["Pan-fry shrimp", "Add cooked pasta"], 20],
    ["虾饼", ["蒸熟土豆", "煎至金黄"], 30],
    ["果茶", ["柠檬洗净切片", "加入冰块搅拌均匀"], 10],
    ["Tea", ["Mix with ice"], 10],
  ]) {
    const x = estimateImport(draft({ title, steps }));
    assert.equal(x.minutes, n);
    assert.equal(x.estimatedMinutes, true);
    assert.ok(x.timeHint);
    assert.deepEqual(x.steps, steps);
  }
});

test("an overnight marinade stays visible when showing active kitchen time", () => {
  const x = estimateImport(
    draft({
      overnight: true,
      alternatives: true,
      steps: ["腌制冷藏一晚", "第一种方法油煎", "第二种方法水煎"],
    }),
  );
  assert.equal(x.minutes, 30);
  assert.match(x.timeHint, /overnight/);
  assert.equal(recipeTime(x), "~30 min + overnight");
  assert.equal(
    recipeTime({ ...x, estimatedMinutes: undefined, minutes: 480 }),
    "480 min",
  );
});

test("missing steps and ambiguous or lengthy methods have no invented time", () => {
  for (const extra of [
    { title: "炒面", ingredients: ["面条"] },
    { steps: ["煎香", "放入烤箱"] },
    { steps: ["蒸熟", "煎香"], checkTiming: true },
    { steps: ["煎熟", "放入冰箱隔夜"] },
    {
      steps: ["Pan-fry the vegetables", "Stir-fry the beef"],
      alternatives: true,
    },
  ]) {
    const x = estimateImport(draft(extra));
    assert.equal(x.minutes, undefined);
    assert.equal(x.estimatedMinutes, undefined);
  }
});
