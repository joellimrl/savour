import { test } from "node:test";
import assert from "node:assert/strict";
import { align, batches, checkEnglish, guessScript } from "../src/bilingual.ts";
import { parseRecipe, scale, combine } from "../src/model.ts";
import { issue } from "../src/quantities.js";
import cases from "./translation-cases.json" with { type: "json" };
test("review quantities, dimensions and known translation mistakes", () => {
  for (const c of cases)
    assert.equal(
      issue(c.source, c.candidate) === "",
      c.expected === "accept",
      c.id,
    );
});
test("both Chinese scripts and common numbering parse offline", () => {
  const result = parseRecipe(
    "葱油面\n食材：\n面条200克，葱2根\n做法：\n1.煮面\n②拌匀",
  );
  assert.deepEqual(result, {
    title: "葱油面",
    ingredients: ["面条200克", "葱2根"],
    steps: ["煮面", "拌匀"],
  });
  assert.deepEqual(
    parseRecipe("麵包\n材料\n２５０克麵粉\n步驟\n攪拌均勻。靜置").steps,
    ["攪拌均勻", "靜置"],
  );
  assert.equal(guessScript("蒸雞蛋"), "zh-Hant");
  for (const [s, expected] of [
    ["250克面粉", "500 克面粉"],
    ["面粉250克", "500 克面粉"],
    ["250g flour", "500 g flour"],
    ["半茶匙盐", "1 茶匙盐"],
    ["兩個雞蛋", "4 個雞蛋"],
    ["1–2 cloves", "1–2 cloves"],
  ])
    assert.equal(scale(s, 2), expected);
});
test("align moved lines, link new source numbers and require review for changed words", () => {
  const source = {
    title: "面包",
    ingredients: ["250 克面粉", "2 克盐"],
    steps: ["烤20分钟，温度180°C"],
  };
  const english = {
    title: "Bread",
    ingredients: ["250 g flour", "2 g salt"],
    steps: ["Bake at 180°C for 20 minutes."],
  };
  const next = {
    ...source,
    ingredients: ["2 克盐", "500 克面粉", "水"],
    steps: ["烤25分钟，温度160°C"],
  };
  assert.deepEqual(align(next, { source, english }), {
    title: "Bread",
    ingredients: ["2 g salt", "500 g flour", ""],
    steps: ["Bake at 160°C for 25 minutes."],
  });
  assert.equal(checkEnglish(next, english), false);
  assert.equal(
    align(
      { ...source, ingredients: ["250 克面粉", "2 克糖"] },
      { source, english },
    ).ingredients[1],
    "",
  );
  assert.deepEqual(
    combine(
      [{ text: "250 克面粉", done: false }],
      ["250 g flour", "1 cup flour"],
      [{ ...source, english }],
    ),
    [
      { text: "500 g flour", done: false },
      { text: "1 cup flour", done: false },
    ],
  );
});
test("batches respect JSON and line limits and drop repeated requests", () => {
  const lines = Array.from({ length: 550 }, (_, i) => "翻译" + i);
  const groups = batches([
    ...lines,
    ...lines,
    "水".repeat(4000),
    "盐".repeat(4000),
  ]);
  assert.equal(groups.flat().length, 552);
  assert.ok(
    groups.every((g) => JSON.stringify(g).length <= 8000 && g.length <= 201),
  );
});
test("unscalable amounts remain unchanged in both languages", () => {
  assert.equal(scale("Water (250 ml)", 2, "水250毫升"), "500 ml Water");
  assert.equal(scale("1 to 2 cloves", 2), "1 to 2 cloves");
  assert.equal(scale("1 tomato", 2, "适量番茄"), "1 tomato");
  assert.equal(scale("250 g flour", 2, "500 克面粉"), "250 g flour");
  assert.ok(issue("2克盐和5克糖", "5 g salt and 2 g sugar"));
  assert.deepEqual(
    parseRecipe("雞蛋\n材料：\n1、雞蛋2個\n做法：\n1、拌勻").ingredients,
    ["雞蛋2個"],
  );
});
test("bracketed, inline and title-free Chinese lists retain every ingredient", () => {
  assert.deepEqual(parseRecipe("【食材】250克面粉 2克盐\n①加入水②搅拌均匀"), {
    title: "",
    ingredients: ["250克面粉", "2克盐"],
    steps: ["加入水", "搅拌均匀"],
  });
});
