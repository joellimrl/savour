import { createStore, get, del, update } from "idb-keyval";
import type { Book, Recipe } from "./model";
import { defaultAuthor } from "./Author";

let syncUrl: string | undefined = import.meta.env.VITE_SYNC_URL;
async function endpoint() {
  if (syncUrl) return syncUrl.replace(/\/+$/, "");
  const response = await fetch("/data/savour.json", {
    credentials: "omit",
    redirect: "error",
    integrity: "sha256-gaGB6pDkN85HCvBqz1E/kUtjazL+d+pEU4V6drwSJEs=",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error("Sync is unavailable on this site.");
  const config = await response.json();
  if (!/^https:\/\/[a-z0-9.-]+\/savour$/.test(config.syncUrl))
    throw Error("Invalid sync configuration.");
  syncUrl = config.syncUrl as string;
  return syncUrl;
}
const store = createStore("savour-devices-v1", "connections");
type Identity = { privateKey: CryptoKey; publicKey: JsonWebKey };
export type Connection = Identity & {
  translation?: boolean;
  name: string;
  key: string;
  id: string;
  revision: number;
  base: string;
};
export type Snapshot = {
  revision: number;
  data: Book | null;
  translation?: boolean;
};
export type RecipeEvent = {
  id: string;
  recipeId: string;
  title: string;
  at: number;
  revision: number;
  action: "created" | "edited" | "deleted" | "restored" | "prior";
  actor?: string;
  device?: string;
  fields: string[];
  fromRevision?: number;
  expires?: number;
  available: boolean;
};
export const loadConnection = () => get<Connection>("current", store);
// A sync finishing in another tab must not bring back an older pairing.
function saveConnection(c: Connection, expectedId?: string) {
  return update<Connection>(
    "current",
    (saved) => {
      if (saved?.id !== expectedId || (saved && saved.revision > c.revision))
        throw Error("The connection changed in another tab. Reopen Savour.");
      return c;
    },
    store,
  );
}
export const remember = (c: Connection) => saveConnection(c, c.id);
export const forget = () => del("current", store);
export class SyncError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const encode = (s: string) => new TextEncoder().encode(s);
async function request<T>(
  c: Connection,
  method: string,
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const stamp = Date.now(),
    nonce = crypto.randomUUID();
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    encode(JSON.stringify(body ?? null)),
  );
  const digest = Array.from(new Uint8Array(bytes), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
  const payload = JSON.stringify([
    "savour-device-v1",
    c.id,
    method,
    "/savour/" + path,
    stamp,
    nonce,
    digest,
  ]);
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    c.privateKey,
    encode(payload),
  );
  const sig = btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  const headers: Record<string, string> = {
    "X-Auth": c.key,
    Authorization: "SavourDevice " + stamp + "." + nonce + "." + sig,
  };
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch((await endpoint()) + "/" + path, {
    method,
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: signal ?? AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    if (path === "translate") {
      if (
        res.status === 429 &&
        (await res.json().catch(() => null))?.code === "free_quota"
      ) {
        throw new SyncError(
          429,
          "Azure’s free quota is used up. Enter English manually or try on-device translation if available.",
        );
      }
      const messages: Record<number, string> = {
        400: "Check that the recipe contains Chinese text and fits within 8,000 characters and 200 lines.",
        401: "Pair this browser with a new key to translate online.",
        403: "Check translation access in Cookbook sync. Sync now, then update pairing if needed.",
        404: "Online translation is unavailable. You can enter English below.",
        422: "The translation did not match the original lines or numbers. Check the original or enter English below.",
        429: "Please wait a minute before translating again.",
        503: "Azure’s free tier could not be verified. Enter English manually or try on-device translation if available.",
      };
      throw new SyncError(
        res.status,
        messages[res.status] ??
          "Translation failed. Try again or enter English below.",
      );
    }
    if (path === "import") {
      if (res.status === 422) {
        const problem = (await res.json().catch(() => null))?.code;
        if (problem === "unavailable")
          throw new SyncError(
            422,
            "This link may have expired or the post is private. Try a fresh share link or Paste text.",
          );
        if (problem === "no_caption")
          throw new SyncError(
            422,
            "The post has no readable public caption. Try Paste text.",
          );
        if (problem === "no_recipe")
          throw new SyncError(
            422,
            "The caption has no usable recipe. Paste the ingredients and steps instead.",
          );
      }
      const messages: Record<number, string> = {
        400: "Unsupported link. Paste one public Instagram or Xiaohongshu post URL.",
        401: "Pair this browser again with a new setup key.",
        403: "This connection needs import access. Disconnect and pair again with a new setup key.",
        404: "Link imports are not available on this server yet.",
        409: "Please try importing this link again.",
        422: "No recipe found. Check that the post is public, or use Paste text.",
        429: "An import is running or the limit was reached. Try again in a minute.",
      };
      throw new SyncError(
        res.status,
        messages[res.status] ??
          "Couldn’t reach the post. Try again or use Paste text.",
      );
    }
    const errors: Record<number, string> = {
      400: "Check the size and format of the cookbook and your device clock.",
      401: "The setup key expired or was revoked. Request a new setup key.",
      403: "This key cannot connect this browser. Request a new setup key.",
      404: "This recipe version is no longer available.",
      409: "Another device made a change. Sync again to review it.",
      412: "Update Savour and review this cookbook before removing translations or photos.",
      413: "The cookbook is too large to sync.",
      429: "Too many requests. Try again in a minute.",
    };
    throw new SyncError(
      res.status,
      errors[res.status] || "Sync is unavailable. Try again later.",
    );
  }
  return res.json();
}
export async function pair(
  key: string,
  name: string,
  start: Pick<Connection, "base" | "revision"> & { id?: string },
) {
  if (!window.isSecureContext || !crypto.subtle)
    throw Error("Open Savour over HTTPS to pair a browser.");
  const id = /^sb_([a-f0-9]{16})_[A-Za-z0-9_-]{43}$/.exec(key)?.[1];
  if (!id) throw Error("Paste the complete setup key.");
  if (id === start.id) throw Error("Use a new setup key from /savour.");
  const keys = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"],
  );
  const { kty, crv, x, y } = await crypto.subtle.exportKey(
    "jwk",
    keys.publicKey,
  );
  const candidate = {
    privateKey: keys.privateKey,
    publicKey: { kty, crv, x, y },
  };
  // Retain this identity if a pairing response gets lost after binding.
  await update<Identity>(id, (old) => old ?? candidate, store);
  const identity = await get<Identity>(id, store);
  if (!identity) throw Error("Device storage is unavailable.");
  const c: Connection = {
    ...identity,
    key,
    id,
    name,
    revision: start.revision,
    base: start.base,
  };
  const result = await request<{ keyId: string }>(c, "POST", "device", {
    name,
    publicKey: c.publicKey,
  });
  if (result.keyId !== id) throw Error("Device identity mismatch.");
  if (start.id) {
    // Verify the replacement before switching. Keep the last common cookbook
    // revision so updating access cannot replay old edits as new additions.
    const remote = await readRemote(c);
    if (remote.revision < start.revision || remote.translation !== true)
      throw Error(
        "Couldn’t verify translation access. Your previous pairing is unchanged.",
      );
    c.translation = true;
  }
  await saveConnection(c, start.id);
  await del(id, store).catch(() => {});
  return c;
}
export async function readRemote(c: Connection): Promise<Snapshot> {
  const response = await request<Snapshot & { unchanged?: boolean }>(
    c,
    "GET",
    "book?since=" + c.revision,
    undefined,
    AbortSignal.timeout(60000),
  );
  if (!response.unchanged) return response;
  if (!c.revision || c.revision !== response.revision)
    throw Error("Sync version mismatch.");
  return { ...response, data: JSON.parse(c.base) };
}
export const readHistory = (c: Connection, signal: AbortSignal) =>
  request<{ revision: number; events: RecipeEvent[] }>(
    c,
    "GET",
    "book?view=history",
    undefined,
    AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  );
export const readVersion = (c: Connection, id: string, signal: AbortSignal) =>
  request<{ revision: number; recipe: Recipe }>(
    c,
    "GET",
    "book?view=version&id=" + encodeURIComponent(id),
    undefined,
    AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  );
export const restoreVersion = (c: Connection, id: string) =>
  request<{ revision: number }>(c, "PUT", "book", {
    revision: c.revision,
    restore: id,
    actor: defaultAuthor() || undefined,
  });
export function saveRemote(
  c: Connection,
  data: Book,
  revision: number,
  previous: Book,
) {
  const next = new Map(data.recipes.map((r) => [r.id, r]));
  const existing = new Map(previous.recipes.map((r) => [r.id, r]));
  const recipes = data.recipes.map((r) =>
    revision && JSON.stringify(existing.get(r.id)) === JSON.stringify(r)
      ? r.id
      : r,
  );
  const removed = previous.recipes
    .filter((r) => {
      const after = next.get(r.id);
      return (
        (r.english && !after?.english) ||
        (r.photo && !after?.photo) ||
        (r.author && !after?.author)
      );
    })
    .map((r) => r.id);
  return request<{ revision: number }>(
    c,
    "PUT",
    "book",
    {
      data: { ...data, recipes },
      revision,
      format: 4,
      removed,
      actor: defaultAuthor() || undefined,
    },
    AbortSignal.timeout(60000),
  );
}

export type ImportedRecipe = {
  title: string;
  ingredients: string[];
  steps: string[];
  source: string;
  caption: string;
  videoText: boolean;
  minutes?: number;
  servings?: number;
  estimatedMinutes?: boolean;
  portionYield?: boolean;
  yieldPieces?: number;
  frameText?: string;
  thumbnail?: string;
  unplaced?: string[];
  structured?: boolean;
  overnight?: boolean;
  checkTiming?: boolean;
  alternatives?: boolean;
  choices?: Omit<ImportedRecipe, "choices" | "source" | "thumbnail">[];
};
export async function importRecipe(url: string, signal: AbortSignal) {
  const device = await loadConnection();
  if (!device)
    throw new SyncError(401, "Pair this browser before importing a link.");
  return request<ImportedRecipe>(
    device,
    "POST",
    "import",
    { url },
    AbortSignal.any([signal, AbortSignal.timeout(65000)]),
  );
}

export type Script = "zh-Hans" | "zh-Hant";
export async function translateRows(
  rows: string[],
  script: Script,
  signal: AbortSignal,
) {
  const device = await loadConnection();
  if (!device?.translation)
    throw new SyncError(
      403,
      "Pair with translation access or enter English here.",
    );
  const response = await request<{ rows: string[] }>(
    device,
    "POST",
    "translate",
    { rows, script },
    AbortSignal.any([signal, AbortSignal.timeout(33000)]),
  );
  if (
    !Array.isArray(response.rows) ||
    response.rows.length !== rows.length ||
    response.rows.some((s) => typeof s !== "string")
  )
    throw new SyncError(422, "Check the translated lines.");
  return response.rows;
}
