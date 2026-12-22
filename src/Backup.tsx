import { useState } from "react";
import { maxBytes, readBackup, sizeOf } from "./cookbook";
import { previousBook, preserveDamaged, saveBook, snapshot } from "./storage";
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
  const [saving, setSaving] = useState(false);
  function preview(raw: string) {
    setCandidate(undefined);
    try {
      setCandidate(readBackup(raw));
      setMessage("");
    } catch {
      setMessage("Choose a valid Savour backup up to 5 MB.");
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
  async function recover() {
    if (!candidate) return;
    setSaving(true);
    try {
      if (book) await snapshot(book);
      else await preserveDamaged();
      await saveBook(candidate);
      restore(candidate);
      setCandidate(undefined);
      setMessage("Cookbook restored.");
    } catch {
      setMessage(
        "Could not store a recovery copy. Free up space and try again.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <details open={!book} className="backup">
      <summary>Backup and restore</summary>
      {book && (
        <>
          <p>
            {Math.ceil(sizeOf(book) / 1000).toLocaleString()} of 5,000 kB used
            for sync. Includes photos and both languages.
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
                file.size > maxBytes + 10000
                  ? ""
                  : await file.text().catch(() => ""),
              );
          }}
        />
      </label>
      <button
        className="secondary full"
        disabled={saving}
        onClick={async () => {
          try {
            const raw = await previousBook();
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
            <button
              disabled={busy || saving}
              className="primary"
              onClick={recover}
            >
              Restore cookbook
            </button>
          </div>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </details>
  );
}
