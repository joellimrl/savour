import { checkEnglish } from "./bilingual";
import { useState, useRef, useEffect, useMemo } from "react";
import { ExternalLink, Pencil, Search, Link2, Copy, Check } from "lucide-react";
import type { Grocery, Recipe } from "./model";
import { ingredient, productUrl, remainingText, searchUrl } from "./shopping";
import { IngredientIcon } from "./IngredientIcon";

type Match = { term: string; url?: string };
const storageKey = "savour.fairprice.v1";
function readMatches() {
  const result = new Map<string, Match>();
  try {
    const values = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    for (const [key, value] of values) {
      if (
        typeof key !== "string" ||
        typeof value?.term !== "string" ||
        !value.term.trim()
      )
        continue;
      result.set(key, {
        term: value.term.slice(0, 160),
        url: typeof value.url === "string" ? productUrl(value.url) : undefined,
      });
    }
  } catch {
    /* storage can be restricted */
  }
  return result;
}
function EditMatch({
  item,
  match,
  save,
  cancel,
}: {
  item: string;
  match: Match;
  save: (m?: Match) => void;
  cancel: () => void;
}) {
  const editor = useRef<HTMLFormElement>(null);
  useEffect(() => {
    editor.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const [term, setTerm] = useState(match.term);
  const [product, setProduct] = useState(match.url ?? "");
  const [error, setError] = useState("");
  return (
    <form
      ref={editor}
      className="match-form"
      onSubmit={(event) => {
        event.preventDefault();
        const url = productUrl(product);
        if (!term.trim()) return setError("Enter a search term.");
        if (product.trim() && !url)
          return setError(
            "Paste a FairPrice product page link, or leave the link blank to use search.",
          );
        save({ term: term.trim(), url });
      }}
    >
      <h3>{item}</h3>
      <label>
        Search term
        <input
          required
          maxLength={160}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </label>
      {term.trim() && (
        <a
          className="store-link"
          href={searchUrl(term)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Search />
          Find on FairPrice
          <ExternalLink />
        </a>
      )}
      <label>
        FairPrice product link
        <input
          type="url"
          maxLength={2048}
          inputMode="url"
          placeholder="Optional · paste a product link"
          value={product}
          onChange={(e) => {
            setError("");
            setProduct(e.target.value);
          }}
        />
      </label>
      <p>
        Save a product to open it directly next time, or keep just the search
        term. Matches stay on this device.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button className="secondary" type="button" onClick={cancel}>
          Cancel
        </button>
        <button className="primary">Save match</button>
      </div>
      <button type="button" className="reset-match" onClick={() => save()}>
        Reset match
      </button>
    </form>
  );
}
export function FairPrice({
  items,
  recipes,
}: {
  items: Grocery[];
  recipes: Recipe[];
}) {
  const [matches, setMatches] = useState(readMatches);
  const [edit, setEdit] = useState<string>();
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState("");
  const [manual, setManual] = useState(false);
  const remaining = items.filter((item) => !item.done);
  const text = remainingText(items);
  // Look up user-saved English lines without contacting a translation service.
  const translations = useMemo(() => {
    const translations = new Map<string, string>();
    for (const r of recipes) {
      if (!r.english || !checkEnglish(r, r.english)) continue;
      r.ingredients.forEach((line, i) => {
        const { term } = ingredient(line);
        if (/\p{Script=Han}/u.test(term) && r.english?.ingredients[i])
          translations.set(term, ingredient(r.english.ingredients[i]).term);
      });
    }
    return translations;
  }, [recipes]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setManual(false);
    } catch {
      setManual(true);
    }
  }
  return (
    <div className="pad fairprice">
      <h2 id="panel-title">Shop at FairPrice</h2>
      <p>
        Open a search or a saved product, then add it to your cart on FairPrice.
        Use the pencil to change a match.
      </p>
      {remaining.length > 0 ? (
        <div className="row market-top">
          <b>
            {remaining.length} {remaining.length === 1 ? "item" : "items"} to
            buy
          </b>
          <button type="button" className="secondary" onClick={copy}>
            {copied === text ? (
              <>
                <Check />
                Copied
              </>
            ) : (
              <>
                <Copy />
                Copy list
              </>
            )}
          </button>
        </div>
      ) : (
        <p>All items are checked off.</p>
      )}
      {manual && (
        <label>
          Copy these items
          <textarea
            readOnly
            rows={5}
            value={text}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      )}
      {message && <p role="status">{message}</p>}
      {remaining.map(({ text }, i) => {
        const key = ingredient(text).term;
        const match = matches.get(key) ?? {
          term: translations.get(key) ?? key,
        };
        const url = match.url ?? searchUrl(match.term);
        if (edit === text)
          return (
            <EditMatch
              key={i + text}
              item={text}
              match={match}
              cancel={() => setEdit(undefined)}
              save={(value) => {
                const next = new Map(matches);
                if (value) next.set(key, value);
                else next.delete(key);
                setMatches(next);
                setEdit(undefined);
                try {
                  localStorage.setItem(storageKey, JSON.stringify([...next]));
                  setMessage("");
                } catch {
                  setMessage(
                    "Storage is unavailable. This change lasts until you close the list.",
                  );
                }
              }}
            />
          );
        return (
          <div className="row market-item" key={i + text}>
            <IngredientIcon text={text} alternate={match.term} />
            <div>
              <strong>{text}</strong>
              <a
                className="store-link"
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={
                  (match.url
                    ? "Open saved product for "
                    : "Search FairPrice for ") + match.term
                }
              >
                {match.url ? <Link2 /> : <Search />}
                <span>
                  {match.url ? "Saved product · " : ""}
                  {match.term}
                </span>
                <ExternalLink />
              </a>
            </div>
            <button
              type="button"
              aria-label={"Edit match for " + text}
              onClick={() => {
                setEdit(text);
                setMessage("");
              }}
            >
              <Pencil />
            </button>
          </div>
        );
      })}
    </div>
  );
}
