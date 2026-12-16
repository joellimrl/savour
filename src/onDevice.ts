import type { Script } from "./device";
const languages = (script: Script) => ({
  sourceLanguage: script === "zh-Hant" ? "zh-Hant" : "zh",
  targetLanguage: "en",
});
type TranslatorAPI = {
  availability: (pair: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<string>;
  create: (
    options: ReturnType<typeof languages> & {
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
export async function canTranslateHere(script: Script) {
  if (!api) return false;
  try {
    return ["available", "downloadable", "downloading"].includes(
      await api.availability(languages(script)),
    );
  } catch {
    return false;
  }
}
export async function translateHere(
  rows: string[],
  script: Script,
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  if (!api) throw Error("Unavailable");
  const translator = await api.create({
    ...languages(script),
    signal,
    monitor(m) {
      m.addEventListener("downloadprogress", (e) => {
        if (!signal.aborted)
          progress(
            "Downloading language pack · " +
              Math.round((e as ProgressEvent).loaded * 100) +
              "%",
          );
      });
    },
  });
  try {
    const translated: string[] = [];
    for (const row of rows) {
      signal.throwIfAborted();
      progress("Translating " + (translated.length + 1) + " of " + rows.length);
      try {
        translated.push((await translator.translate(row, { signal })).trim());
      } catch {
        signal.throwIfAborted();
        translated.push("");
      }
    }
    return translated;
  } finally {
    translator.destroy();
  }
}
