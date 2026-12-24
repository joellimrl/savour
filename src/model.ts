import { tokens, countName } from "./quantities.js";
export const categories = ["Breakfast", "Lunch", "Dinner", "Dessert"] as const;
export type Category = (typeof categories)[number];
// Also works in a local HTTP preview, where randomUUID is unavailable.
export const localId = () =>
  "local-" + crypto.getRandomValues(new Uint32Array(4)).join("-");
export type RecipeText = {
  title: string;
  ingredients: string[];
  steps: string[];
};
export type Recipe = RecipeText & {
  id: string;
  author?: string;
  english?: RecipeText;
  category: Category;
  minutes: number;
  servings: number;
  yieldPieces?: number;
  estimatedMinutes?: boolean;
  image?: string;
  photo?: string;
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

export function split(line: string) {
  const [first, next] = tokens(line);
  const unchanged = { amount: null, name: line };
  if (!first || first.value < 0 || !Number.isFinite(first.value) || next)
    return unchanged;
  const norm = line.replace(/[０-９．／]/gu, (c) => c.normalize("NFKC"));
  const tail = norm.slice(first.end);
  if (
    first.start === 0 &&
    /^(?:\s+|(?:kg|mg|g|ml|l|tsp|tbsp|oz|lb)\b|[\p{Script=Han}])/iu.test(
      tail,
    ) &&
    tail.trim()
  ) {
    return { amount: first.value, name: tail.trim() };
  }
  const name = norm.slice(0, first.start).replace(/[（(:：\s]+$/, "");
  const unit = tail.replace(/[）)\s]+$/, "").trim();
  if (
    name &&
    /^(?:千克|公斤|毫升|汤匙|湯匙|茶匙|大勺|小勺|大匙|小匙|克|勺|杯|个|個|根|颗|顆|片|瓣|块|塊|斤|kg|mg|g|ml|l|tsp|tbsp|oz|lb|cups?|grams?|teaspoons?|tablespoons?)$/iu.test(
      unit,
    )
  ) {
    return {
      amount: first.value,
      name: unit + (/^[a-z]/i.test(unit) ? " " : "") + name,
    };
  }
  return unchanged;
}
function format(value: number) {
  const digit = Object.keys(glyphs).find(
    (g) => Math.abs(glyphs[g] - (value % 1)) < 0.00001,
  );
  return digit ? (Math.floor(value) || "") + digit : String(+value.toFixed(3));
}
export function scale(line: string, factor: number, original = line) {
  if (factor === 1) return line;
  const { amount } = split(original);
  const { name, amount: displayed } = split(line);
  if (amount === null || displayed !== amount) return line;
  return format(amount * factor) + " " + countName(name, amount * factor);
}
export function combine(
  items: Grocery[],
  lines: string[],
  recipes: Recipe[] = [],
) {
  const identity = new Map<string, string>();
  for (const r of recipes) {
    if (!r.english) continue;
    r.ingredients.forEach((raw, i) => {
      const a = split(raw),
        b = split(r.english!.ingredients[i]);
      if (a.amount === null || a.amount !== b.amount) return;
      const key = a.name.toLowerCase(),
        alternate = b.name.toLowerCase();
      if (!identity.has(key) || identity.get(key) === alternate)
        identity.set(key, alternate);
      else identity.set(key, key);
    });
  }
  const key = (s: string) => identity.get(s.toLowerCase()) ?? s.toLowerCase();
  const next = items.map((i) => ({ ...i }));
  for (const text of lines) {
    const part = split(text);
    const existing = next.find((i) => {
      const p = split(i.text);
      return (
        key(p.name) === key(part.name) &&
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
// Social posts often put a decorated title and recipe after a long introduction.
// Only replace a link draft when the caption has unambiguous section boundaries.
const plainHeading = (s: string) =>
  s.replace(
    /^[\s\p{Extended_Pictographic}\uFE0F\u200D【‖•▸]+|[\s\p{Extended_Pictographic}\uFE0F\u200D】‖:：]+$/gu,
    "",
  );
const foodHeading = /^(食材|用料|材料|配料)$/u;
const methodHeading = /^(做法|作法|步骤|步驟|制作方法|製作方法)$/u;

export function captionRecipe(text: string) {
  const rows = lines(text);
  const headings = rows.map((s) => (s.length <= 60 ? plainHeading(s) : ""));
  const start = headings.findIndex((row) => foodHeading.test(row));
  const method = headings.findIndex((row) => methodHeading.test(row));
  if (
    start < 0 ||
    method <= start + 1 ||
    headings.some(
      (row, i) =>
        (i !== start && foodHeading.test(row)) ||
        (i !== method && methodHeading.test(row)),
    )
  )
    return;
  const before = rows.slice(0, start);
  const marked = [...before]
    .reverse()
    .find(
      (row) =>
        row.length <= 100 &&
        /^(?:[🗒📝📖🍽🥣]|【|‖|(?:料理影片|食譜|食谱)[:：])/u.test(row),
    );
  const title = plainHeading(
    (marked ?? before[0] ?? "")
      .slice(0, 200)
      .replace(/^[\w.]+ on [A-Za-z]+ \d{1,2}, \d{4}: ["“]/, "")
      .replace(/^(?:料理影片|食譜|食谱)[:：]\s*/, ""),
  );
  const food = rows
    .slice(start + 1, method)
    .filter(
      (s) =>
        s.length > 60 || !/^(?:調味|调味|調味料|调味料)$/.test(plainHeading(s)),
    );
  const draft = parseRows(["食材", ...food, "做法", ...rows.slice(method + 1)]);
  if (!draft.ingredients.length || !draft.steps.length) return;
  return { ...draft, title };
}

export function parseRecipe(text: string) {
  const caption = captionRecipe(text);
  if (caption) return caption;
  return parseRows(
    lines(
      text
        .replace(
          /【(材料|食材|配料|用料|做法|作法|步骤|步驟)】\s*[:：]?/g,
          "\n$1：\n",
        )
        .replace(
          /(食材|材料|用料|配料|做法|作法|步骤|步驟|制作方法|製作方法)\s*[:：]/g,
          "\n$1：\n",
        ),
    ),
  );
}
function parseRows(body: string[]) {
  const food = /^(ingredients?|食材|用料|材料|配料)\s*[:：]?$/i;
  const title = food.test(body[0]) ? "" : (body.shift() ?? "");
  const ingredients: string[] = [],
    steps: string[] = [];
  let target = ingredients;
  for (const row of body) {
    if (
      /^(steps?|method|instructions|directions|preparation|做法|作法|步骤|步驟|制作方法|製作方法)\s*[:：]?$/i.test(
        row,
      )
    ) {
      target = steps;
      continue;
    }
    if (food.test(row)) {
      target = ingredients;
      continue;
    }
    if (
      target === ingredients &&
      ingredients.length &&
      /^(?:[①-⑳]|\d{1,2}[.)、])\s*(?:搅拌|攪拌|加|放|倒|切|煮|洗|预热|預熱|烤|冷藏|拌|腌|醃|蒸|炒|煎|揉)/u.test(
        row,
      )
    )
      target = steps;
    const parts = row
      .replace(/^(?:\d{1,2}|[一二三四五六七八九十]{1,3})、\s*/u, "")
      .replace(
        /(?<=\p{Script=Han})\s+(?=(?:\d+(?:[./]\d+)?|半)\s*(?:克|毫升|个|個|茶匙|汤匙|湯匙|g|ml)\s*\p{Script=Han})/gu,
        (space) =>
          target === ingredients && /^[\d半]/.test(row) ? "，" : space,
      )
      .split(target === steps ? /[。；;]+|(?=[①-⑳])/u : /[，、；;]+/u);
    for (let piece of parts) {
      piece = piece
        .trim()
        .replace(/^(?:[-•*]\s*|\d{1,2}(?:[.)](?!\d)|、)\s*|[①-⑳]\s*)/u, "");
      if (piece) target.push(piece);
    }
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
