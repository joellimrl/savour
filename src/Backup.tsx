import { useState } from "react";
import { bookKey, readBackup, sizeOf, snapshot } from "./cookbook";
import type { Book } from "./model";

export function Backup({
  book,
  restore,
  busy = false,
}: {
  book: Book | null;
  restore: (b: Book) => void;
  busy?: boolean;
}) {
  const [candidate, setCandidate] = useState<Book>();
  const [message, setMessage] = useState("");
  function preview(raw: string) {
    setCandidate(undefined);
    try {
      setCandidate(readBackup(raw));
      setMessage("");
    } catch {
      setMessage("Choose a valid Savour backup up to 800 kB.");
    }
  }
  function download() {
    const blob = new Blob([JSON.stringify({ version: 1, book })], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "savour-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  function recover() {
    if (!candidate) return;
    try {
      if (book) snapshot(book);
      else {
        const damaged = localStorage.getItem(bookKey);
        if (damaged !== null)
          localStorage.setItem("savour.damaged.v1", damaged);
      }
      localStorage.setItem(bookKey, JSON.stringify(candidate));
      restore(candidate);
      setCandidate(undefined);
      setMessage("Cookbook restored.");
    } catch {
      setMessage(
        "Could not store a recovery copy. Free up space and try again.",
      );
    }
  }
  return (
    <details open={!book} className="backup">
      <summary>Backup and restore</summary>
      {book && (
        <>
          <p>
            {Math.ceil(sizeOf(book) / 1000)} of 800 kB used for sync. Includes
            photos and both languages.
          </p>
          <button className="secondary full" onClick={download}>
            Export cookbook
          </button>
        </>
      )}
      <label>
        Choose backup
        <input
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file)
              preview(
                file.size > 810000 ? "" : await file.text().catch(() => ""),
              );
          }}
        />
      </label>
      <button
        className="secondary full"
        onClick={() => {
          try {
            const raw = localStorage.getItem("savour.recovery.v1");
            if (!raw) throw Error();
            preview(raw);
          } catch {
            setCandidate(undefined);
            setMessage("No recovery copy is available.");
          }
        }}
      >
        Preview previous cookbook
      </button>
      {candidate && (
        <>
          <p>
            {candidate.recipes.length}{" "}
            {candidate.recipes.length === 1 ? "recipe" : "recipes"} ·{" "}
            {candidate.meals.length}{" "}
            {candidate.meals.length === 1 ? "meal" : "meals"}·{" "}
            {candidate.groceries.length} shopping items. Restoring replaces this
            cookbook and syncs to paired devices.
          </p>
          <div className="actions">
            <button
              className="secondary"
              onClick={() => setCandidate(undefined)}
            >
              Cancel
            </button>
            <button disabled={busy} className="primary" onClick={recover}>
              Restore cookbook
            </button>
          </div>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </details>
  );
}
