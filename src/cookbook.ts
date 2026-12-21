import { categories, type Book, type Recipe } from "./model.ts";

export const bookKey = "savour.book.v1";
export const maxBytes = 800000;
export const sizeOf = (book: Book) =>
  new TextEncoder().encode(JSON.stringify(book)).length;
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

// Only independent metadata changes can merge automatically. Treat both texts as a unit.
export function mergeEdit(
  base: Recipe,
  draft: Recipe,
  current?: Recipe,
): Recipe | undefined {
  if (!current) return;
  const merged = { ...current };
  const groups: (keyof Recipe)[][] = [
    ["title", "ingredients", "steps", "english"],
    ["minutes", "estimatedMinutes"],
    ["servings", "yieldPieces"],
    ["category"],
    ["author"],
    ["photo"],
  ];
  for (const group of groups) {
    const unchanged = (a: Recipe, b: Recipe) =>
      group.every((k) => same(a[k], b[k]));
    if (unchanged(base, draft)) continue;
    if (!unchanged(base, current) && !unchanged(draft, current)) return;
    for (const k of group) {
      if (draft[k] === undefined) delete merged[k];
      else Object.assign(merged, { [k]: draft[k] });
    }
  }
  return merged;
}

const text = (s: unknown, max: number) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= max;
export const validAuthor = (name: unknown): name is string =>
  typeof name === "string" &&
  text(name, 60) &&
  name === name.trim() &&
  !/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(name);
const count = (n: number, max: number) =>
  Number.isInteger(n) && n > 0 && n <= max;
const rows = (v: unknown) =>
  Array.isArray(v) && count(v.length, 500) && v.every((l) => text(l, 4000));
const keys = (o: unknown, allowed: string[]) =>
  o &&
  typeof o === "object" &&
  !Array.isArray(o) &&
  Object.keys(o).every((k) => allowed.includes(k));
const validSource = (s: string) =>
  /^https:\/\/(?:www\.)?(?:instagram\.com\/(?:(?:p|reel|tv)\/|share\/(?:(?:p|reel)\/)?)[\w-]{3,64}\/|xhslink\.(?:com|cn)\/(?:[a-z]\/)?[\w-]{3,100}\/?|(?:xiaohongshu|rednote)\.com\/(?:explore|discovery\/item)\/[a-f0-9]{24}\/?)$/i.test(
    s,
  );

export function validBook(value: unknown): value is Book {
  if (!keys(value, ["recipes", "favourites", "meals", "groceries"]))
    return false;
  const b = value as Book;
  if (
    ![b.recipes, b.favourites, b.meals, b.groceries].every(
      (a) => Array.isArray(a) && a.length <= 5000,
    )
  )
    return false;
  const ids = new Set([
    "pesto",
    "ramen",
    "salmon",
    "toast",
    "tacos",
    "pancakes",
    "bowl",
    "pizza",
    "brownie",
    "rice",
    "salad",
    "cake",
  ]);
  for (const r of b.recipes) {
    if (
      !keys(r, [
        "id",
        "author",
        "title",
        "ingredients",
        "steps",
        "english",
        "category",
        "minutes",
        "servings",
        "source",
        "photo",
        "yieldPieces",
        "estimatedMinutes",
      ]) ||
      (r.author !== undefined && !validAuthor(r.author)) ||
      (r.yieldPieces !== undefined && !count(r.yieldPieces, 100)) ||
      (r.estimatedMinutes !== undefined && r.estimatedMinutes !== true) ||
      !text(r.id, 64) ||
      !/^local-[a-zA-Z0-9-]+$/.test(r.id) ||
      ids.has(r.id) ||
      !text(r.title, 100) ||
      !categories.includes(r.category) ||
      !count(r.minutes, 9999) ||
      !count(r.servings, 100) ||
      !rows(r.ingredients) ||
      !rows(r.steps) ||
      (r.source !== undefined &&
        (typeof r.source !== "string" || !validSource(r.source))) ||
      (r.photo !== undefined &&
        (!text(r.photo, 48000) ||
          !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(
            r.photo,
          )))
    )
      return false;
    const e = r.english;
    if (
      e !== undefined &&
      (!keys(e, ["title", "ingredients", "steps"]) ||
        !text(e.title, 100) ||
        !rows(e.ingredients) ||
        !rows(e.steps) ||
        e.ingredients.length !== r.ingredients.length ||
        e.steps.length !== r.steps.length)
    )
      return false;
    ids.add(r.id);
  }
  return (
    new Set(b.favourites).size === b.favourites.length &&
    b.favourites.every((id) => ids.has(id)) &&
    b.meals.every(
      (m) =>
        keys(m, ["id", "day", "portions"]) &&
        ids.has(m.id) &&
        count(m.portions, 100) &&
        typeof m.day === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(m.day) &&
        Number.isFinite(Date.parse(m.day)) &&
        new Date(m.day).toISOString().slice(0, 10) === m.day,
    ) &&
    b.groceries.every(
      (g) =>
        keys(g, ["text", "done"]) &&
        text(g.text, 4100) &&
        typeof g.done === "boolean",
    )
  );
}

export function differences(local: Book, remote: Book) {
  const map = new Map(remote.recipes.map((r) => [r.id, r]));
  const names = local.recipes
    .filter((r) => !same(r, map.get(r.id)))
    .map((r) => r.title);
  const localIds = new Set(local.recipes.map((r) => r.id));
  return [
    ...names,
    ...remote.recipes.filter((r) => !localIds.has(r.id)).map((r) => r.title),
    ...(["groceries", "meals", "favourites"] as const).filter(
      (k) => !same(local[k], remote[k]),
    ),
  ];
}

export function readBackup(raw: string) {
  const data = JSON.parse(raw);
  if (
    data?.version !== 1 ||
    !validBook(data.book) ||
    sizeOf(data.book) > maxBytes
  )
    throw Error("Invalid backup");
  return data.book;
}
export function snapshot(book: Book) {
  if (!validBook(book)) throw Error("Unable to back up this cookbook.");
  localStorage.setItem(
    "savour.recovery.v1",
    JSON.stringify({ version: 1, book }),
  );
}
