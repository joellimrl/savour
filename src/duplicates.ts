import type { Recipe, RecipeText } from "./model.ts";

// Compare identities only. Never rewrite the URL sent to the importer, which
// may need the original share parameters to resolve a public post.
export function postKey(source?: string) {
  if (!source) return;
  try {
    const url = new URL(source);
    const host = url.hostname.replace(/^www\./, "");
    const path = url.pathname.replace(/\/$/, "");
    if (host === "rednote.com" || host === "xiaohongshu.com") {
      const id = path.match(
        /^\/(?:(?:zh|en)\/)?(?:explore|discovery\/item)\/([a-f0-9]{24})$/i,
      )?.[1];
      if (id) return "xhs:" + id.toLowerCase();
    }
    if (host === "xhslink.com" || host === "xhslink.cn") return host + path;
    if (host === "instagram.com") {
      const id = path.match(/^\/(?:p|reels?|tv)\/([\w-]+)$/)?.[1];
      if (id) return "instagram:" + id;
      if (path.startsWith("/share/")) return host + path;
    }
  } catch {
    // The import form reports invalid links.
  }
}

export function fromPost(recipes: Recipe[], source?: string) {
  const key = postKey(source);
  return key ? recipes.filter((r) => postKey(r.source) === key) : [];
}

const normal = (value: string) =>
  value.normalize("NFKC").trim().toLowerCase().replace(/\s+/gu, " ");
function sameText(a: RecipeText, b: RecipeText) {
  const sameLines = (x: string[], y: string[]) =>
    x.length === y.length &&
    x.every((line, i) => normal(line) === normal(y[i]));
  return (
    normal(a.title) === normal(b.title) &&
    sameLines(a.ingredients, b.ingredients) &&
    sameLines(a.steps, b.steps)
  );
}

// A shared post can contain more than one dish. A match is a prompt, never
// permission to merge or replace an existing recipe.
export function duplicates(
  recipes: Recipe[],
  input: RecipeText,
  source?: string,
) {
  const key = postKey(source);
  const complete = !!(
    input.title &&
    input.ingredients.length &&
    input.steps.length
  );
  return recipes.filter(
    (r) =>
      (key && postKey(r.source) === key) ||
      (complete &&
        (sameText(input, r) || (r.english && sameText(input, r.english)))),
  );
}
