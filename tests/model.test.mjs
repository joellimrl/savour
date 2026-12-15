import { test } from "node:test";
import assert from "node:assert/strict";
import * as model from "../src/model.ts";
test("scales quantities without changing preparation instructions or guessing missing amounts", () => {
  assert.equal(model.scale("1/2 tbsp butter", 3), "1½ tbsp butter");
  assert.equal(model.scale("1 1/2 cups flour", 2), "3 cups flour");
  assert.equal(model.scale("Salt to taste", 3), "Salt to taste");
  assert.equal(model.scale("2 kg rice", 0.5), "1 kg rice");
});
test("merges matching groceries and reopens bought items, preserving different measures", () => {
  const result = model.combine(
    [{ text: "250 g pasta", done: true }],
    ["125 g pasta", "1 cup pasta", "salt", "Salt"],
  );
  assert.deepEqual(result, [
    { text: "375 g pasta", done: false },
    { text: "1 cup pasta", done: false },
    { text: "salt", done: false },
  ]);
});
test("pasted recipe text becomes an editable draft without inventing instructions", () => {
  assert.deepEqual(
    model.parseRecipe(
      "Lime rice\nIngredients:\n- 1 lime\n- Rice\nMethod\n1. Cook rice.\n2. Add lime.",
    ),
    {
      title: "Lime rice",
      ingredients: ["1 lime", "Rice"],
      steps: ["Cook rice.", "Add lime."],
    },
  );
  assert.deepEqual(model.parseRecipe("Noodles\n1 egg").steps, []);
});
