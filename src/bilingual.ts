import { captionRecipe, type RecipeText } from "./model.ts";
import { issue, relink, skeleton, tokens } from "./quantities.js";
import type { ImportedRecipe, Script } from "./device";

export const han = (s: string) => /\p{Script=Han}/u.test(s);

export function reviewPost(post: ImportedRecipe): ImportedRecipe {
  // The caption alone cannot reconstruct lines discovered in video frames.
  if (post.structured || post.videoText || !post.caption || !han(post.caption))
    return post;
  const metadataTitle = /^[\w.]+ on [A-Za-z]+ \d{1,2}/.test(post.title);
  const inMethod = (s: string) => /（(?:作法|料理影片)）$/.test(s);
  const brokenSection = post.ingredients.some(inMethod);
  const decorated =
    /(?:^|\n)[^\p{L}\p{N}\n]+(?:食材|材料|作法|做法|步驟|步骤)\s*[:：]?\s*(?:\n|$)/u.test(
      post.caption,
    );
  if (
    post.title &&
    post.ingredients.length &&
    post.steps.length &&
    !metadataTitle &&
    !brokenSection &&
    !decorated
  )
    return post;
  const parsed = captionRecipe(post.caption);
  if (parsed) {
    // The old parser's unplaced fragments no longer correspond to this draft.
    // Review still includes the entire original caption.
    return {
      ...post,
      ...parsed,
      title: parsed.title || (metadataTitle ? "" : post.title),
      unplaced: undefined,
    };
  }
  // A method heading sometimes gets treated as an ingredient group. Keep the
  // text in review instead of translating a post's commentary as food.
  if (brokenSection) {
    const ingredients = post.ingredients.filter((s) => !inMethod(s));
    const notes = post.ingredients.filter(inMethod);
    return {
      ...post,
      title: metadataTitle ? "" : post.title,
      ingredients,
      unplaced: [...(post.unplaced ?? []), ...notes],
    };
  }
  return post;
}

// Azure can turn counts in long instructions into "each" or "an extra".
// Mark only repeated, whole item counts in the outgoing copy. Units, times,
// temperatures and the original text used for validation stay untouched.
export function markCounts(line: string) {
  if (/[⟦⟧℃℉]/u.test(line)) return line;
  const counts = tokens(line).filter(
    (n) =>
      !n.unit &&
      !n.range &&
      Number.isSafeInteger(n.value) &&
      n.value > 0 &&
      /^(?:个|個|颗|顆|片|根|瓣|块|塊|碗|份|只|條|条)/u.test(line.slice(n.end)),
  );
  if (counts.length < 2) return line;
  let marked = line;
  for (const { start, end, value } of counts.reverse()) {
    const single = /^[單单]一[顆颗個个]$/u.test(line.slice(start - 1, end + 1));
    marked =
      marked.slice(0, single ? start - 1 : start) +
      "⟦" +
      value +
      "⟧" +
      marked.slice(end);
  }
  return marked.length <= 4000 ? marked : line;
}
export function restoreCounts(candidate: string) {
  // Markers can hide the singular from the translator.
  const restored = candidate
    .replace(
      /⟦\s*1\s*⟧\s+(egg|bowl|piece|slice|clove|portion|serving|strip)s\b/giu,
      "1 $1",
    )
    .replace(/⟦\s*(\d+)\s*⟧/gu, "$1");
  return /[⟦⟧]/u.test(restored) ? "" : restored;
}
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
