import { useState, useSyncExternalStore } from "react";
import { Download, Share, EllipsisVertical } from "lucide-react";
import { Dialog } from "./panels";
import "./install.css";

type InstallOffer = Event & {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// The browser may offer installation before React mounts or on another tab.
const standalone = window.matchMedia(
  "(display-mode: standalone), (display-mode: window-controls-overlay)",
);
let installed = false;
let offer: InstallOffer | null = null;
const listeners = new Set<() => void>();
function changed() {
  listeners.forEach((listener) => listener());
}
function markInstalled() {
  installed = true;
  offer = null;
  changed();
}
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  offer = event as InstallOffer;
  changed();
});
window.addEventListener("appinstalled", markInstalled);
standalone.addEventListener("change", changed);
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function current() {
  if (
    installed ||
    standalone.matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone
  )
    return "installed" as const;
  return offer;
}

export function InstallButton() {
  const state = useSyncExternalStore(subscribe, current);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  if (state === "installed") return null;
  async function install() {
    if (!offer) {
      setHelp(true);
      return;
    }
    const pending = offer;
    offer = null; // Each browser prompt can only be used once.
    setHelp(false);
    setBusy(true);
    changed();
    try {
      await pending.prompt();
      if ((await pending.userChoice).outcome === "accepted") markInstalled();
    } catch {
      setHelp(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="install-savour"
        aria-label="Install Savour"
        disabled={busy}
        onClick={install}
      >
        <Download aria-hidden="true" />
        <span>
          Install<span className="install-name"> Savour</span>
        </span>
      </button>
      {help && (
        <Dialog close={() => setHelp(false)}>
          <div className="pad install-guide">
            <img
              width="58"
              height="58"
              src={import.meta.env.BASE_URL + "icon-192.png"}
              alt=""
            />
            <h2 id="panel-title">Install Savour</h2>
            {state ? (
              <button className="primary full" onClick={install}>
                Install now
              </button>
            ) : (
              <InstallSteps />
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
function InstallSteps() {
  const ua = navigator.userAgent;
  const ios =
    /iPad|iPhone|iPod/.test(ua) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (ios)
    return (
      <ol>
        <li>
          In Safari, tap <Share aria-hidden="true" /> <b>Share</b>. You may need
          to open the <b>…</b> menu first.
        </li>
        <li>
          Scroll down and tap <b>Add to Home Screen</b>.
        </li>
        <li>
          Turn on <b>Open as Web App</b> if shown, then tap <b>Add</b>.
        </li>
      </ol>
    );
  if (/Android/i.test(ua))
    return (
      <ol>
        <li>
          Open this page in <b>Chrome</b> and tap the{" "}
          <EllipsisVertical aria-hidden="true" /> menu.
        </li>
        <li>
          Choose <b>Install and create shortcut</b> or <b>Add to Home screen</b>
          .
        </li>
        <li>
          Tap <b>Install</b> and confirm.
        </li>
      </ol>
    );
  return (
    <p>
      In Chrome or Edge, look for the install icon in the address bar. In Safari
      on Mac, choose <b>File → Add to Dock</b>.
    </p>
  );
}
