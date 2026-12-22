import { mergeEdit } from "./cookbook.ts";
import { split, type Book, type Recipe } from "./model.ts";

export type Side = "local" | "cloud";
export type Choices = Record<string, Side>;
export type Conflict = {
  key: string;
  title: string;
  fields: Field[];
  local?: Recipe | string[];
  cloud?: Recipe | string[];
};
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export type Field = keyof Recipe | "created" | "deleted";
export const fieldNames: Partial<Record<Field, string>> = {
  created: "New recipe",
  deleted: "Deletion",
  english: "English",
  title: "Recipe text and translation",
  minutes: "Time",
  servings: "Servings and yield",
  photo: "Photo",
  author: "Author",
  category: "Category",
  source: "Source",
};
function groups<T>(rows: T[], key: (row: T) => string) {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(row);
  }
  return map;
}
function index(b: Book) {
  return {
    recipes: new Map(b.recipes.map((r) => [r.id, r])),
    favourites: new Set(b.favourites),
    meals: groups(b.meals, (m) => m.id),
  };
}

// Merge relative to the last accepted snapshot. Missing optional fields and
// recipe deletions are edits too. Unresolved values never leave this preview.
export function mergeBooks(
  base: Book,
  local: Book,
  cloud: Book,
  started: Book,
  choices: Choices = {},
) {
  const conflicts: Conflict[] = [];
  const ask = (c: Conflict) => {
    conflicts.push(c);
    return choices[c.key] === "local";
  };
  const [old, a, b, first] = [base, local, cloud, started].map(index);
  const recipes: Recipe[] = [];
  const deleted = new Set<string>();
  const linked = new Map<string, typeof a>();
  const ids = new Set([
    ...a.recipes.keys(),
    ...b.recipes.keys(),
    ...old.recipes.keys(),
  ]);
  function linkedChange(id: string, side: typeof a) {
    return (
      side.favourites.has(id) !== old.favourites.has(id) ||
      !same(side.meals.get(id), old.meals.get(id))
    );
  }
  for (const id of ids) {
    const prior = old.recipes.get(id),
      left = a.recipes.get(id),
      right = b.recipes.get(id),
      initial = first.recipes.get(id);
    const review = (fields: Field[]) =>
      ask({
        key: id,
        title: (prior ?? left ?? right)!.title,
        fields,
        local: left,
        cloud: right,
      });
    let result: Recipe | undefined;
    if (same(left, right)) result = left;
    else if (!prior) {
      // Independent additions can share a title. Only an ID collision needs review.
      result =
        left && right ? (review(["created"]) ? left : right) : (left ?? right);
    } else if (!left || !right) {
      const survivor = left ?? right;
      if (
        !same(survivor, prior) ||
        linkedChange(id, left ? a : b) ||
        (!left && !initial)
      ) {
        const useLocal = review(["deleted"]);
        result = useLocal ? left : right;
        linked.set(id, useLocal ? a : b);
      }
    } else {
      const fields: Field[] = [];
      // A cached older editor may have stripped fields before startup.
      for (const k of ["english", "photo", "author"] as const) {
        if (prior[k] && right[k] && !left[k] && !initial?.[k]) fields.push(k);
      }
      const useLocal = choices[id] === "local";
      const draft = { ...left };
      if (!useLocal) {
        for (const k of ["english", "photo", "author"] as const) {
          if (!prior[k] || !right[k] || left[k] || initial?.[k]) continue;
          if (k === "english")
            Object.assign(draft, {
              title: right.title,
              ingredients: right.ingredients,
              steps: right.steps,
              english: right.english,
            });
          else Object.assign(draft, { [k]: right[k] });
        }
      }
      result = mergeEdit(prior, draft, right, (k) => {
        fields.push(k);
        return useLocal;
      });
      if (fields.length) review([...new Set(fields)]);
    }
    if (result) recipes.push(result);
    else deleted.add(id);
  }
  // A favourite is one independent boolean per recipe. For delete versus edit,
  // keep the chosen side's plan and favourite along with the surviving recipe.
  const favourites = [...new Set([...a.favourites, ...b.favourites])].filter(
    (id) => {
      if (deleted.has(id)) return false;
      const side =
        linked.get(id) ??
        (old.favourites.has(id) === a.favourites.has(id) ? b : a);
      return side.favourites.has(id);
    },
  );
  function mergeRows<T>(
    original: T[],
    device: T[],
    remote: T[],
    key: (row: T) => string,
    describe: (rows: T[]) => string[],
    label: (row: T) => string,
    prefix: string,
  ) {
    const [before, l, r] = [original, device, remote].map((list) =>
      groups(list, key),
    );
    const result: T[] = [];
    for (const id of new Set([...l.keys(), ...r.keys()])) {
      const x = l.get(id) ?? [],
        y = r.get(id) ?? [],
        was = before.get(id) ?? [];
      if (same(x, y) || same(was, y)) result.push(...x);
      else if (same(was, x)) result.push(...y);
      else {
        const useLocal = ask({
          key: prefix + id,
          title: label(x[0] ?? y[0]),
          fields: [],
          local: describe(x),
          cloud: describe(y),
        });
        result.push(...(useLocal ? x : y));
      }
    }
    return result;
  }
  const unlinked = (m: Book["meals"][number]) =>
    !deleted.has(m.id) && !linked.has(m.id);
  const meals = mergeRows(
    base.meals.filter(unlinked),
    local.meals.filter(unlinked),
    cloud.meals.filter(unlinked),
    (m) => m.id + "@" + m.day,
    (rows) => rows.map((m) => m.portions + " servings"),
    (m) => (a.recipes.get(m.id)?.title ?? m.id) + " · " + m.day,
    "meal:",
  );
  for (const [id, side] of linked)
    if (!deleted.has(id)) meals.push(...(side.meals.get(id) ?? []));
  meals.sort((x, y) => x.day.localeCompare(y.day));
  // Match measured ingredients without the quantity, so two edits to a
  // quantity cannot accidentally turn into two shopping-list entries.
  const groceries = mergeRows(
    base.groceries,
    local.groceries,
    cloud.groceries,
    (g) => split(g.text).name.trim().toLowerCase(),
    (rows) => rows.map((g) => g.text + (g.done ? " · bought" : " · to buy")),
    (g) => "Shopping · " + split(g.text).name,
    "item:",
  );
  return {
    book: { ...cloud, recipes, favourites, meals, groceries },
    conflicts,
  };
}
