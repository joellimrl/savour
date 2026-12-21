import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeEdit, readBackup, validBook } from "../src/cookbook.ts";
const old = {
  id: "local-a",
  title: "面条",
  minutes: 15,
  servings: 2,
  category: "Dinner",
  ingredients: ["250 克面条"],
  steps: ["煮面"],
};
const remote = {
  ...old,
  ingredients: ["500 克面条"],
  english: {
    title: "Noodles",
    ingredients: ["500 g noodles"],
    steps: ["Cook noodles."],
  },
};
test("edits merge independent metadata but cannot clobber competing text or a deletion", () => {
  assert.deepEqual(mergeEdit(old, { ...old, minutes: 20 }, remote), {
    ...remote,
    minutes: 20,
  });
  assert.equal(mergeEdit(old, { ...old, title: "other" }, remote), undefined);
  assert.equal(mergeEdit(old, old, undefined), undefined);
  assert.equal(
    mergeEdit(old, { ...old, minutes: 10 }, { ...old, minutes: 12 }),
    undefined,
  );
});
test("backups validate references, both languages, photos, version and allowed fields", () => {
  const book = {
    recipes: [remote],
    meals: [],
    favourites: [remote.id],
    groceries: [],
  };
  assert.deepEqual(readBackup(JSON.stringify({ version: 1, book })), book);
  assert.throws(() => readBackup(JSON.stringify({ version: 9, book })));
  for (const wrong of [
    { key: "secret" },
    { favourites: ["unknown"] },
    { recipes: [{ ...remote, english: {} }] },
    { recipes: [{ ...remote, photo: "https://example.org/a.jpg" }] },
  ])
    assert.equal(validBook({ ...book, ...wrong }), false);
});
test("author credits survive independent edits and backups, competing changes require review", () => {
  const credited = { ...remote, author: "陳 Mei" };
  const book = {
    recipes: [credited],
    favourites: [],
    meals: [],
    groceries: [],
  };
  assert.deepEqual(readBackup(JSON.stringify({ version: 1, book })), book);
  assert.deepEqual(mergeEdit(old, { ...old, minutes: 20 }, credited), {
    ...credited,
    minutes: 20,
  });
  assert.deepEqual(mergeEdit(credited, remote, credited), remote);
  assert.equal(mergeEdit(old, { ...old, author: "Pat" }, credited), undefined);
  for (const author of [
    "",
    "  ",
    " A",
    "a\nb",
    "a\u202eb",
    "x".repeat(61),
    [],
    false,
    null,
  ]) {
    assert.equal(
      validBook({ ...book, recipes: [{ ...credited, author }] }),
      false,
    );
  }
});
