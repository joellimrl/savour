import { useEffect, useRef, useState } from "react";
import { ChevronRight, ExternalLink, Link2, LoaderCircle } from "lucide-react";
import { reviewPost } from "./bilingual";
import {
  importRecipe,
  loadConnection,
  SyncError,
  type ImportedRecipe,
} from "./device";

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

export function LinkImport({
  review,
}: {
  review: (post: ImportedRecipe) => void;
}) {
  const [paired, setPaired] = useState<boolean>();
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [multiple, setMultiple] = useState<ImportedRecipe>();
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    let active = true;
    loadConnection()
      .then((device) => {
        if (active) setPaired(Boolean(device));
      })
      .catch(() => {
        if (active) setError("Enable browser storage to use link imports.");
      });
    return () => {
      active = false;
      pending.current?.abort();
    };
  }, []);
  async function submit() {
    if (!paired || pending.current) return;
    const urls = link.match(/https?:\/\/[^\s<>"'，。！？【】]+/gi);
    const url = urls?.[0]?.replace(
      /^http:(?=\/\/(?:www\.)?xhslink\.(?:com|cn)\/)/i,
      "https:",
    );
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
      if (post.choices && post.choices.length > 1) setMultiple(post);
      else review(reviewPost(post));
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
              review(
                reviewPost({
                  ...option,
                  source: multiple.source,
                  thumbnail: multiple.thumbnail,
                }),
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
        void submit();
      }}
    >
      <p>
        Import a public Instagram or Xiaohongshu (Rednote) post. Review the
        recipe before saving.
      </p>
      {paired === false && (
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

export function ImportReview({ post }: { post: ImportedRecipe }) {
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
        {post.yieldPieces && !post.servings && (
          <>
            Makes {post.yieldPieces} pieces. Enter how many people this
            serves.{" "}
          </>
        )}
        {post.estimatedMinutes && (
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
        {(!post.minutes || !post.servings) && (
          <>Fill in any missing time or serving count.</>
        )}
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
