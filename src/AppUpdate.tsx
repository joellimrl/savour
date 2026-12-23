import { useState } from "react";

type Release = { version: string; build: string };
declare const __SAVOUR_RELEASE__: Release;
const installed = __SAVOUR_RELEASE__;

function matches(a: Release, b: Release) {
  return a.version === b.version && a.build === b.build;
}

async function releaseAt(path: string, signal: AbortSignal): Promise<Release> {
  const response = await fetch(path, { cache: "no-store", signal });
  if (!response.ok) throw Error();
  const info = await response.json();
  if (
    typeof info?.version !== "string" ||
    !/^\d+\.\d+\.\d+$/.test(info.version) ||
    typeof info?.build !== "string" ||
    !/^\d+(?:\.\d+)?$/.test(info.build)
  )
    throw Error();
  return info;
}

async function checkRelease() {
  const signal = AbortSignal.timeout(15000);
  // Only the URL without a query is precached. Always check Pages directly.
  const latest = await releaseAt("./version.json?check=" + Date.now(), signal);
  if (matches(installed, latest)) return null;
  const registration = await navigator.serviceWorker?.getRegistration();
  if (
    registration &&
    registration.scope === new URL("./", location.href).href
  ) {
    await registration.update();
    // The worker activates automatically. A reload before it claims the page
    // could return the old offline shell, so verify its own release marker.
    while (navigator.serviceWorker.controller) {
      const cached = await releaseAt("./version.json", signal);
      if (matches(cached, latest)) break;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  return latest;
}

export function AppUpdate({ blocked }: { blocked: string }) {
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<Release | null>(null);
  const [message, setMessage] = useState("");

  async function check() {
    setChecking(true);
    setMessage("");
    try {
      const next = await checkRelease();
      setAvailable(next);
      setMessage(
        next ? "Build " + next.build + " is ready." : "You’re up to date.",
      );
    } catch {
      setMessage(
        "Couldn’t check for updates. Check your connection and try again.",
      );
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className="app-update" aria-label="App updates">
      <div className="row">
        <div>
          <strong>Savour {installed.version}</strong>
          <small>
            {installed.build === "0"
              ? "Local build"
              : "Build " + installed.build}
          </small>
        </div>
        {available ? (
          <button
            type="button"
            className="primary"
            disabled={!!blocked}
            onClick={() => window.location.reload()}
          >
            Reload to update
          </button>
        ) : (
          <button
            type="button"
            className="secondary"
            disabled={checking}
            onClick={check}
          >
            {checking ? "Checking…" : "Check for updates"}
          </button>
        )}
      </div>
      <div role="status">
        {message}
        {available && blocked ? " " + blocked : ""}
      </div>
    </section>
  );
}
