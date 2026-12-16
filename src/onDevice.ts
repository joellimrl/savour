import type { RecipeText } from "./model";
import { SyncError } from "./device";

const pair = { sourceLanguage: "zh", targetLanguage: "en" };
type TranslatorAPI = {
  availability: (pair: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<string>;
  create: (
    options: typeof pair & {
      signal: AbortSignal;
      monitor: (m: EventTarget) => void;
    },
  ) => Promise<{
    translate: (
      line: string,
      options: { signal: AbortSignal },
    ) => Promise<string>;
    destroy: () => void;
  }>;
};
const api = (window as Window & { Translator?: TranslatorAPI }).Translator;
export async function canTranslateHere() {
  if (!api) return false;
  try {
    return ["available", "downloadable", "downloading"].includes(
      await api.availability(pair),
    );
  } catch {
    return false;
  }
}
const numbers = (s: string) =>
  (s.normalize("NFKC").match(/\d+(?:\.\d+)?/g) ?? []).join("|");
export async function translateHere(
  recipe: RecipeText,
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  if (!api) throw new Error("Unavailable");
  const translator = await api.create({
    ...pair,
    signal,
    monitor(m) {
      m.addEventListener("downloadprogress", (event) => {
        if (!signal.aborted)
          progress(
            "Downloading language pack · " +
              Math.round((event as ProgressEvent).loaded * 100) +
              "%",
          );
      });
    },
  });
  try {
    const result: string[] = [];
    const input = [recipe.title, ...recipe.ingredients, ...recipe.steps];
    for (const line of input) {
      signal.throwIfAborted();
      progress(
        "Translating line " + (result.length + 1) + " of " + input.length,
      );
      const en = /\p{Script=Han}/u.test(line)
        ? (await translator.translate(line, { signal })).trim()
        : line;
      if (
        !en ||
        /[\r\n\p{Script=Han}]/u.test(en) ||
        numbers(en) !== numbers(line) ||
        en.length > (result.length ? 4000 : 100)
      )
        throw new SyncError(
          422,
          "The translated lines or numbers did not match. Enter English manually or try another method.",
        );
      result.push(en);
    }
    const [title, ...lines] = result;
    return {
      title,
      ingredients: lines.slice(0, recipe.ingredients.length),
      steps: lines.slice(recipe.ingredients.length),
    };
  } finally {
    translator.destroy();
  }
}
