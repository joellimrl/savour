export const categories = ["Breakfast", "Lunch", "Dinner", "Dessert"] as const;
export type Category = (typeof categories)[number];
export type RecipeText = {
  title: string;
  ingredients: string[];
  steps: string[];
};
export type Recipe = RecipeText & {
  id: string;
  english?: RecipeText;
  category: Category;
  minutes: number;
  servings: number;
  image?: string;
  source?: string;
};
export type Grocery = { text: string; done: boolean };
export type Meal = { day: string; id: string; portions: number };
export type Book = {
  recipes: Recipe[];
  favourites: string[];
  meals: Meal[];
  groceries: Grocery[];
};

const glyphs: Record<string, number> = {
  "¼": 0.25,
  "½": 0.5,
  "¾": 0.75,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 0.125,
  "⅜": 0.375,
  "⅝": 0.625,
  "⅞": 0.875,
};
function split(line: string) {
  const m = line.match(
    /^(?:(?:(\d+)\s+)?(\d+)\/([1-9]\d*)|(\d*)\s*([¼½¾⅓⅔⅛⅜⅝⅞])|(\d+(?:\.\d+)?))\s+(.+)$/,
  );
  if (!m) return { amount: null, name: line };
  const amount = m[6]
    ? Number(m[6])
    : m[5]
      ? Number(m[4]) + glyphs[m[5]]
      : Number(m[1] || 0) + Number(m[2]) / Number(m[3]);
  return { amount, name: m[7] };
}
function format(value: number) {
  const digit = Object.keys(glyphs).find(
    (g) => Math.abs(glyphs[g] - (value % 1)) < 0.00001,
  );
  return digit ? (Math.floor(value) || "") + digit : String(+value.toFixed(3));
}
export function scale(line: string, factor: number) {
  const { amount, name } = split(line);
  if (amount === null || factor === 1) return line;
  return format(amount * factor) + " " + name;
}
export function combine(items: Grocery[], lines: string[]) {
  const next = items.map((i) => ({ ...i }));
  for (const text of lines) {
    const part = split(text);
    const existing = next.find((i) => {
      const p = split(i.text);
      return (
        p.name.toLowerCase() === part.name.toLowerCase() &&
        (p.amount === null) === (part.amount === null)
      );
    });
    if (!existing) next.push({ text, done: false });
    else {
      existing.done = false;
      if (part.amount !== null)
        existing.text =
          format(split(existing.text).amount! + part.amount) + " " + part.name;
    }
  }
  return next;
}
export const lines = (s: string) =>
  s
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean);
export function parseRecipe(text: string) {
  const [title = "", ...body] = lines(text);
  const ingredients: string[] = [],
    steps: string[] = [];
  let target = ingredients;
  for (const line of body) {
    if (
      /^(steps|method|instructions|directions|preparation)\s*:?$/i.test(line)
    ) {
      target = steps;
      continue;
    }
    if (/^ingredients\s*:?$/i.test(line)) continue;
    target.push(line.replace(/^(?:[-•*]|\d+[.)])\s+/, ""));
  }
  return { title, ingredients, steps };
}
export function localDay(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
