import { useContext, useEffect, useRef, useState } from "react";
import { ChevronRight, ExternalLink, Link2, LoaderCircle } from "lucide-react";
import { reviewPost } from "./bilingual";
import type { ImportDraft } from "./importEstimates";
import { importRecipe, SyncError, type ImportedRecipe } from "./device";
import { isPaired, PairingContext } from "./Pairing";
import { duplicates, fromPost } from "./duplicates";
import type { Recipe } from "./model";

export function PostLink({ source }: { source?: string }) {
  if (
    !source ||
    !/^https:\/\/(?:www\.)?(?:instagram\.com|xiaohongshu\.com|rednote\.com|xhslink\.(?:com|cn))\//i.test(
      source,
    )
  )
    return null;
  return (
    <a
      className="post-link"
      href={source}
      target="_blank"
      rel="noopener noreferrer"
    >
      View original post <ExternalLink />
    </a>
  );
}

export function DuplicateNotice({
  matches,
  openExisting,
  proceed,
  label,
}: {
  matches: Recipe[];
  openExisting: (recipe: Recipe) => void;
  proceed: () => void;
  label: string;
}) {
  return (
    <section
      className="duplicate-notice"
      id="duplicate-notice"
      tabIndex={-1}
      aria-label="Possible duplicate"
    >
      <strong>Already in your cookbook?</strong>
      {matches.map((item) => (
        <div key={item.id}>
          <span>
            {item.title}
            {item.english && <> · {item.english.title}</>}
          </span>
          <button
            type="button"
            aria-label={
              matches.length > 1
                ? "Open saved recipe “" + item.title + "”"
                : undefined
            }
            onClick={() => openExisting(item)}
          >
            Open saved recipe
          </button>
        </div>
      ))}
      <button type="button" className="secondary full" onClick={proceed}>
        {label}
      </button>
    </section>
  );
}

export function LinkImport({
  review,
  recipes,
  link,
  setLink,
  multiple,
  setMultiple,
  openExisting,
}: {
  review: (post: ImportedRecipe, approved: string[]) => void;
  recipes: Recipe[];
  link: string;
  setLink: (text: string) => void;
  multiple?: ImportedRecipe;
  setMultiple: (post?: ImportedRecipe) => void;
  openExisting: (r: Recipe) => void;
}) {
  const pairing = useContext(PairingContext);
  const paired = isPaired(pairing);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const urls = link.match(/https?:\/\/[^\s<>"'，。！？【】]+/gi);
  const url = urls?.[0]?.replace(
    /^http:(?=\/\/(?:www\.)?xhslink\.(?:com|cn)\/)/i,
    "https:",
  );
  const known = urls?.length === 1 ? fromPost(recipes, url) : [];
  const [candidate, setCandidate] = useState<ImportedRecipe>();
  function offer(post: ImportedRecipe, allowed: string[]) {
    const parsed = reviewPost(post);
    const matches = duplicates(recipes, parsed, parsed.source);
    if (matches.some((r) => !allowed.includes(r.id))) setCandidate(parsed);
    else review(parsed, allowed);
  }
  async function submit() {
    if (!paired || pending.current) return;
    if (
      !url ||
      urls?.length !== 1 ||
      !/^https:\/\/(?:www\.)?(?:instagram\.com|xiaohongshu\.com|rednote\.com|xhslink\.(?:com|cn))\//i.test(
        url,
      )
    ) {
      setError("Paste one Instagram or Xiaohongshu post link.");
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      const post = await importRecipe(url, controller.signal);
      if (controller.signal.aborted) return;
      const approved = known.map((r) => r.id);
      setAccepted(approved);
      if (post.choices && post.choices.length > 1) setMultiple(post);
      else offer(post, approved);
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof SyncError
            ? e.message
            : "Import interrupted. Check your connection and try again, or use Paste text.",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      pending.current = null;
    }
  }
  if (candidate) {
    const matches = duplicates(recipes, candidate, candidate.source);
    return (
      <>
        <DuplicateNotice
          matches={matches}
          openExisting={openExisting}
          label="Review anyway"
          proceed={() =>
            review(
              candidate,
              matches.map((r) => r.id),
            )
          }
        />
        <button
          type="button"
          className="secondary full"
          onClick={() => setCandidate(undefined)}
        >
          {multiple ? "Back to recipes" : "Change link"}
        </button>
      </>
    );
  }
  if (multiple?.choices) {
    return (
      <section className="recipe-options" aria-label="Choose a recipe">
        <strong>Choose a recipe</strong>
        {multiple.choices.map((option, i) => (
          <button
            key={i}
            type="button"
            autoFocus={i === 0}
            onClick={() =>
              offer(
                {
                  ...option,
                  source: multiple.source,
                  thumbnail: multiple.thumbnail,
                },
                accepted,
              )
            }
          >
            <span>
              <b lang="zh">{option.title}</b>
              <small>
                {option.ingredients.length} ingredients · {option.steps.length}{" "}
                steps
              </small>
            </span>
            <ChevronRight aria-hidden="true" />
          </button>
        ))}
        <button type="button" onClick={() => setMultiple(undefined)}>
          Change link
        </button>
      </section>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!known.length) void submit();
      }}
    >
      <p>
        Import a public Instagram or Xiaohongshu (Rednote) post. Review the
        recipe before saving.
      </p>
      {pairing === "unreadable" && (
        <p role="alert">Enable browser storage to use link imports.</p>
      )}
      {pairing === "unpaired" && (
        <p className="import-note">
          Pair this browser first using the cloud button beside Add recipe. You
          can still use Paste text without pairing.
        </p>
      )}
      {paired && (
        <>
          <label>
            Post link
            <textarea
              rows={3}
              autoCapitalize="none"
              spellCheck={false}
              maxLength={4096}
              value={link}
              placeholder="Paste a link or the full share message"
              readOnly={busy}
              onChange={(e) => {
                setLink(e.target.value);
                setError("");
              }}
            />
          </label>
          {known.length > 0 && !busy ? (
            <DuplicateNotice
              matches={known}
              openExisting={openExisting}
              label="Import anyway"
              proceed={() => void submit()}
            />
          ) : (
            <button
              type="submit"
              disabled={busy || !link.trim()}
              className="primary full"
            >
              {busy ? (
                <>
                  <LoaderCircle className="reading-post" />
                  Reading post…
                </>
              ) : (
                <>
                  <Link2 />
                  Import recipe
                </>
              )}
            </button>
          )}
          {busy && (
            <p role="status">
              Checking the caption and video text. This can take up to a minute.
            </p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

export function ImportReview({ post }: { post: ImportDraft }) {
  return (
    <div className="import-note">
      <strong>Review your draft</strong>
      <p>
        {post.videoText
          ? "Video text can contain errors. Check the wording and quantities."
          : "Check the caption for missing details."}{" "}
        {post.checkTiming && (
          <>Check the original for extra waiting or overnight instructions. </>
        )}
        {post.overnight && <>Allow for overnight preparation. </>}
        {post.alternatives && <>Check which cooking method you’ll use. </>}
        {post.estimatedMinutes && !post.timeHint && (
          <>
            The timed steps add up to about {post.minutes} min. Check for
            missing or overlapping times.{" "}
          </>
        )}
        {post.portionYield && (
          <>
            The recipe makes {post.servings} pieces. Adjust servings if you
            serve several per person.{" "}
          </>
        )}
        {!post.minutes && <>Add the missing time before saving.</>}
      </p>
      {(!post.steps.length || !post.ingredients.length) && (
        <p>
          {!post.steps.length
            ? "Add the missing steps"
            : "Add the missing ingredients"}{" "}
          before saving.
        </p>
      )}
      <PostLink source={post.source} />
      {!!post.unplaced?.length && (
        <details open={!post.structured}>
          <summary>
            {post.structured
              ? "Check ingredient notes and tips"
              : "Unplaced text · check for missing ingredients"}
          </summary>
          <p>{post.unplaced.join("\n")}</p>
        </details>
      )}
      <details>
        <summary>
          Original caption{post.frameText ? " and detected text" : ""}
        </summary>
        <p>{post.caption || "No caption available."}</p>
        {post.frameText && (
          <>
            <strong>Detected video text</strong>
            <p>{post.frameText}</p>
          </>
        )}
      </details>
    </div>
  );
}
