import type { RecipeText } from "./model.ts";
import { issue, relink, skeleton } from "./quantities.js";
import type { Script } from "./device";

export const han = (s: string) => /\p{Script=Han}/u.test(s);
export const flatten = ({ title, ingredients, steps }: RecipeText) => [
  title,
  ...ingredients,
  ...steps,
];
export function unpack(r: RecipeText, values: string[]): RecipeText {
  return {
    title: values[0],
    ingredients: values.slice(1, 1 + r.ingredients.length),
    steps: values.slice(1 + r.ingredients.length),
  };
}
export function guessScript(text: string): Script {
  return /[雞鹽顆個麵攪勻蔥醬鐘時湯將豬飯驟鮮薑塊鍋條熱餅涼燒煉]/u.test(text)
    ? "zh-Hant"
    : "zh-Hans";
}
export function checkEnglish(source: RecipeText, en: RecipeText) {
  if (
    source.ingredients.length !== en.ingredients.length ||
    source.steps.length !== en.steps.length
  )
    return false;
  const english = flatten(en);
  return flatten(source).every(
    (s, i) =>
      english[i]?.length <= (i === 0 ? 100 : 4000) && !issue(s, english[i]),
  );
}
export type Draft = { source: RecipeText; english: RecipeText };
function alignRows(previous: string[], next: string[], values: string[]) {
  if (
    previous.length === next.length &&
    next.every((s, i) => s === previous[i])
  )
    return values;
  const used = new Set<number>();
  const matches = next.map((line) => {
    const i = previous.findIndex((p, j) => !used.has(j) && p === line);
    if (i !== -1) used.add(i);
    return i;
  });
  const patterns = previous.map(skeleton);
  return next.map((line, index) => {
    let i = matches[index];
    if (i === -1) {
      const signature = skeleton(line);
      const candidates = patterns.flatMap((x, j) =>
        x === signature && !used.has(j) ? [j] : [],
      );
      if (candidates.length === 1) {
        i = candidates[0];
        used.add(i);
      }
    }
    if (i !== -1) return relink(previous[i], line, values[i] ?? "");
    return han(line) ? "" : line;
  });
}
export function align(next: RecipeText, old?: Draft): RecipeText {
  const prev = old?.source,
    en = old?.english;
  return {
    title: alignRows(
      prev ? [prev.title] : [],
      [next.title],
      en ? [en.title] : [],
    )[0],
    ingredients: alignRows(
      prev?.ingredients ?? [],
      next.ingredients,
      en?.ingredients ?? [],
    ),
    steps: alignRows(prev?.steps ?? [], next.steps, en?.steps ?? []),
  };
}
export function batches(rows: string[]) {
  const result: string[][] = [];
  let batch: string[] = [];
  for (const line of new Set(rows)) {
    if (line.length > 4000 || JSON.stringify([line]).length > 8000) continue;
    if (
      batch.length === 201 ||
      JSON.stringify([...batch, line]).length > 8000
    ) {
      result.push(batch);
      batch = [];
    }
    batch.push(line);
  }
  if (batch.length) result.push(batch);
  return result;
}
