import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mergeEdit,
  readBackup,
  validBook,
  sizeOf,
  maxBytes,
} from "../src/cookbook.ts";
import { mergeBooks } from "../src/merge.ts";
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
const base = { recipes: [old], favourites: [], meals: [], groceries: [] };
test("exactly 5 MB of UTF-8 cookbook fits, one more byte fails", () => {
  const recipe = {
    ...old,
    photo: "data:image/jpeg;base64,/9j/" + "A".repeat(47000),
  };
  const book = {
    ...base,
    recipes: Array.from({ length: 106 }, (_, i) => ({
      ...recipe,
      id: "local-" + i,
    })),
  };
  const photo = book.recipes.at(-1);
  photo.photo = photo.photo.slice(0, -30000);
  let missing = maxBytes - sizeOf(book);
  while (missing > 3900) {
    book.groceries.push({ done: false, text: "米".repeat(1200) });
    missing = maxBytes - sizeOf(book);
  }
  photo.photo += "A".repeat(missing);
  assert.equal(sizeOf(book), maxBytes);
  const read = () => readBackup(JSON.stringify({ version: 1, book }));
  assert.equal(read().recipes.length, 106);
  photo.photo += "A";
  assert.throws(read);
});
test("different recipes, metadata, favourites, plans and shopping rows merge without changing the originals", () => {
  const local = {
    ...base,
    recipes: [
      { ...old, id: "local-b" },
      { ...old, author: "Mei" },
    ],
    favourites: ["ramen"],
    meals: [{ id: old.id, day: "2026-12-25", portions: 2 }],
    groceries: [{ text: "Salt", done: false }],
  };
  const cloud = {
    ...base,
    recipes: [{ ...old, id: "local-c" }, remote],
    favourites: ["cake"],
    meals: [{ id: old.id, day: "2026-12-26", portions: 4 }],
    groceries: [{ text: "Onion", done: true }],
  };
  const { book, conflicts } = mergeBooks(base, local, cloud, base);
  assert.deepEqual(conflicts, []);
  assert.equal(book.recipes.length, 3);
  assert.deepEqual(
    book.recipes.find((r) => r.id === old.id),
    { ...remote, author: "Mei" },
  );
  assert.deepEqual(book.meals, [...local.meals, ...cloud.meals]);
  assert.deepEqual(book.groceries, [...local.groceries, ...cloud.groceries]);
  assert.deepEqual(book.favourites, ["ramen", "cake"]);
  assert.equal(cloud.recipes[1].author, undefined);
  assert.ok(validBook(book));
});
test("resolve only colliding fields, retaining independent time, photo and author changes", () => {
  const left = { ...old, title: "local", author: "Jo", minutes: 12 };
  const right = {
    ...remote,
    title: "cloud",
    photo: "data:image/jpeg;base64,/9j/AAAA",
    servings: 5,
  };
  for (const side of ["local", "cloud"]) {
    const { book, conflicts } = mergeBooks(
      base,
      { ...base, recipes: [left] },
      { ...base, recipes: [right] },
      base,
      { [old.id]: side },
    );
    assert.equal(conflicts.length, 1);
    assert.deepEqual(book.recipes[0], {
      ...(side === "local" ? left : right),
      photo: right.photo,
      author: "Jo",
      minutes: 12,
      servings: 5,
    });
  }
});
test("delete versus edit or a new meal needs review and never leaves dangling links", () => {
  const absent = { ...base, recipes: [] };
  for (const r of [old, remote]) {
    const linked = {
      ...base,
      recipes: [r],
      favourites: [r.id],
      meals: [{ day: "2026-12-27", id: r.id, portions: 3 }],
    };
    const deleted = mergeBooks(base, absent, linked, base, { [r.id]: "local" });
    assert.equal(deleted.conflicts.length, 1);
    assert.deepEqual(deleted.book, absent);
    assert.deepEqual(
      mergeBooks(base, absent, linked, base, { [r.id]: "cloud" }).book,
      linked,
    );
  }
  assert.deepEqual(mergeBooks(base, absent, base, base), {
    book: absent,
    conflicts: [],
  });
  assert.equal(mergeBooks(base, absent, base, absent).conflicts.length, 1);
});
test("concurrent quantity changes do not double-count the same grocery", () => {
  const list = (n) => ({
    ...base,
    groceries: [{ text: n + " g flour", done: false }],
  });
  const result = mergeBooks(list(10), list(20), list(30), base, {
    "item:g flour": "local",
  });
  assert.equal(result.conflicts.length, 1);
  assert.deepEqual(result.book.groceries, list(20).groceries);
});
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
