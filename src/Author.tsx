import { useState } from "react";
import { validAuthor } from "./cookbook";

// The preference stays local. Each synced edit includes the current display name.
const key = "savour.defaultAuthor.v1";
export function defaultAuthor() {
  try {
    const name = localStorage.getItem(key);
    return validAuthor(name) ? name : "";
  } catch {
    return "";
  }
}

export function rememberAuthor(name: string) {
  try {
    if (name) localStorage.setItem(key, name);
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function AuthorSettings() {
  const [name, setName] = useState(defaultAuthor);
  const [message, setMessage] = useState("");
  return (
    <details className="author-settings">
      <summary>Default author</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const value = name.trim();
          if (value && !validAuthor(value)) {
            setMessage("Use a single line of up to 60 characters.");
            return;
          }
          setName(value);
          setMessage(
            rememberAuthor(value)
              ? value
                ? "Name saved."
                : "Default cleared."
              : "Unable to save your name. Check browser storage.",
          );
        }}
      >
        <label>
          Your name
          <input
            maxLength={60}
            placeholder="Optional"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setMessage("");
            }}
          />
        </label>
        <p>
          Used for new recipes and shown with this device in recipe history.
          Leave blank to show just the device in history.
        </p>
        <button className="secondary full">Save name</button>
        {message && <p role="status">{message}</p>}
      </form>
    </details>
  );
}
