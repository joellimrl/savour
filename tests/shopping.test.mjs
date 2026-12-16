import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ingredient,
  productUrl,
  searchUrl,
  remainingText,
} from "../src/shopping.ts";

test("search uses food names, keeping product types and dropping preparation and units", () => {
  for (const [text, term] of [
    ["1½ tbsp olive oil", "olive oil"],
    ["300g bread flour", "bread flour"],
    ["1/2 cup chopped cherry tomatoes (Filling)", "cherry tomatoes"],
    ["2 cloves garlic, minced", "garlic"],
    ["2 crushed garlic cloves (Topping)", "garlic"],
    ["2 x eggs (wash)", "eggs"],
    ["1 cup chilled cooked rice", "rice"],
    ["Salt to taste", "salt"],
    ["180 g farfalle", "farfalle"],
    ["250 ml oat milk", "oat milk"],
    ["2 tbsp extra virgin olive oil", "extra virgin olive oil"],
    ["3 tbsp soy sauce", "soy sauce"],
    ["1 tin diced tomatoes", "diced tomatoes"],
    ["300 克高筋粉", "bread flour"],
    ["高筋面粉300克", "bread flour"],
    ["橄榄油10克", "olive oil"],
    ["2 个鸡腿（鸡肉）", "chicken legs"],
    ["酵母粉3克", "yeast"],
    ["100 g 紫薯", "紫薯"],
    ["黑胡椒适量", "black pepper"],
    ["5 spice powder", "5 spice powder"],
    ["7-Up", "7-up"],
  ])
    assert.equal(ingredient(text).term, term, text);
});
test("bilingual icons, precise word matches and safe unknown fallback", () => {
  for (const [text, icon] of [
    ["1 tbsp olive oil", "oil"],
    ["橄榄油", "oil"],
    ["2 eggs", "egg"],
    ["鸡蛋", "egg"],
    ["eggplant", "aubergine"],
    ["nutmeg", "spice"],
    ["buttermilk", "milk"],
    ["almond flour", "flour"],
    ["盐", "salt"],
    ["蒜末", "garlic"],
    ["1 mystery item", "basket"],
    ["eggless cookies", "basket"],
  ]) {
    assert.equal(ingredient(text).icon, icon, text);
  }
});
test("only FairPrice product links are stored; remove share tokens and encode searches", () => {
  const path =
    "https://www.fairprice.com.sg/product/fairprice-bread-flour-1kg-13185111";
  assert.equal(productUrl(path + "?ref=test#other"), path);
  assert.equal(
    productUrl(
      "https://fairprice.com.sg/product/fairprice-bread-flour-1kg-13185111/",
    ),
    path,
  );
  for (const url of [
    "javascript:alert(1)",
    "http://www.fairprice.com.sg/product/thing",
    "https://www.fairprice.com.sg.example.net/product/thing",
    "https://www.fairprice.com.sg/my/account",
    "https://fake@www.fairprice.com.sg/product/foo",
    "https://www.fairprice.com.sg/product/foo%2fbar",
    "https://www.fairprice.com.sg/product/../cart",
  ])
    assert.equal(productUrl(url), undefined, url);
  const u = new URL(searchUrl("salt & pepper + herbs#foo"));
  assert.equal(u.origin, "https://www.fairprice.com.sg");
  assert.equal(u.pathname, "/search");
  assert.deepEqual(
    [...u.searchParams],
    [["query", "salt & pepper + herbs#foo"]],
  );
});
test("copy only unbought quantities in purchase order", () => {
  assert.equal(
    remainingText([
      { text: "2 eggs", done: false },
      { text: "tea", done: true },
      { text: "300 克面粉", done: false },
    ]),
    "2 eggs\n300 克面粉",
  );
});
test("keep meaningful product details and distinguish food from preparation notes", () => {
  for (const [line, expected] of [
    ["1 spoonful of Orleans marinade", "orleans marinade"],
    ["1.5 tbsp finely chopped garlic", "garlic"],
    ["1 1/2 tsp ground black pepper", "ground black pepper"],
    ["½ cup bread flour (dough)", "bread flour"],
    ["1 egg (wash)", "egg"],
    ["250 毫升牛奶", "milk"],
    ["1 tbsp soy sauce, divided", "soy sauce"],
    ["6 whole eggs", "eggs"],
    ["100% dark chocolate", "100% dark chocolate"],
    ["1 garlic clove", "garlic"],
    ["100 克高筋面粉（面团）", "bread flour"],
    ["2 瓣蒜", "garlic"],
    ["1 bag frozen peas", "frozen peas"],
  ])
    assert.equal(ingredient(line).term, expected, line);
});
