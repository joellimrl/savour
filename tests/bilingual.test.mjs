test("egg whites and measures track quantity edits in both directions", () => {
  const source = { title: "蛋", ingredients: ["1 个蛋清"], steps: ["蒸2分钟"] };
  const english = {
    title: "Eggs",
    ingredients: ["1 egg white"],
    steps: ["Steam 2 minutes."],
  };
  const next = { ...source, ingredients: ["2 个蛋清"], steps: ["蒸1分钟"] };
  const changed = align(next, { source, english });
  assert.deepEqual(changed.ingredients, ["2 egg whites"]);
  assert.deepEqual(changed.steps, ["Steam 1 minute."]);
  assert.deepEqual(align(source, { source: next, english: changed }), english);
  assert.equal(scale("1 egg white", 2, "1 个蛋清"), "2 egg whites");
  assert.equal(scale("2 eggs", 0.5, "2 个鸡蛋"), "1 egg");
  assert.equal(scale("1 spoonful salt", 3, "1 勺盐"), "3 spoonfuls salt");
  assert.equal(scale("1 kg flour", 3), "3 kg flour");
});

test("a deliberately partial structured import stays partial", () => {
  const draft = {
    title: "凉面",
    ingredients: ["面条"],
    steps: [],
    structured: true,
    caption: "材料：面条，宣传词 1次。做法：试试吧",
  };
  assert.equal(reviewPost(draft), draft);
});
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  align,
  batches,
  checkEnglish,
  guessScript,
  markCounts,
  restoreCounts,
  reviewPost,
} from "../src/bilingual.ts";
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
test("decorated Chinese headings separate recipe steps, seasoning and introductory text", () => {
  const caption =
    "料理影片：家常菜\n今天試試新早餐\n📝番茄煎蛋\n💟食材\n雞蛋3顆\n番茄1個\n💟調味\n鹽適量\n💟作法\n一、\n將番茄切塊。\n二、拌入蛋液，煎4分鐘。";
  const parsed = {
    title: "番茄煎蛋",
    ingredients: ["雞蛋3顆", "番茄1個", "鹽適量"],
    steps: ["將番茄切塊", "拌入蛋液，煎4分鐘"],
  };
  assert.deepEqual(parseRecipe(caption), parsed);
  const post = {
    title: "",
    ingredients: ["今天試試新早餐（料理影片）"],
    steps: [],
    unplaced: ["4"],
    caption,
    videoText: false,
    minutes: 10,
    servings: 2,
    source: "https://www.instagram.com/reel/Example/",
    thumbnail: "preview",
  };
  assert.deepEqual(reviewPost(post), {
    ...post,
    ...parsed,
    unplaced: undefined,
  });
  const video = { ...post, videoText: true, steps: ["額外步驟"] };
  assert.equal(reviewPost(video), video);
  const partial = reviewPost({
    ...post,
    caption: "作法：攪拌",
    ingredients: ["更多說明（作法）"],
  });
  assert.deepEqual(partial.ingredients, []);
  assert.ok(partial.unplaced.includes("更多說明（作法）"));
  assert.deepEqual(parseRecipe("拌麵\n材料：麵200克\n作法：煮熟。拌勻").steps, [
    "煮熟",
    "拌勻",
  ]);
});
test("mark item counts for translation and validate the restored numbers against the untouched source", () => {
  const original = "用兩個碗裝4顆雞蛋，加熱5分鐘";
  assert.equal(markCounts(original), "用⟦2⟧個碗裝⟦4⟧顆雞蛋，加熱5分鐘");
  const restored = restoreCounts(
    "Put ⟦2⟧ bowls with ⟦4⟧ eggs on the heat for 5 minutes.",
  );
  assert.equal(issue(original, restored), "");
  assert.ok(issue(original, restored.replace("4", "5")));
  assert.ok(issue(original, restored.replace("4", "")));
  assert.equal(restoreCounts("Use ⟦two⟧ bowls."), "");
  assert.equal(
    restoreCounts("Place ⟦1⟧ eggs in ⟦1⟧ bowls."),
    "Place 1 egg in 1 bowl.",
  );
  assert.equal(markCounts("用2個碗，每次單一顆"), "用⟦2⟧個碗，每次⟦1⟧顆");
  assert.equal(markCounts("180°C 烤20分鐘"), "180°C 烤20分鐘");
  assert.equal(markCounts("2-3個雞蛋"), "2-3個雞蛋");
});
