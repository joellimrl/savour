import { test, expect } from "@playwright/test";
import {
  randomBytes,
  createPublicKey,
  verify,
  createHash,
  type KeyObject,
} from "node:crypto";
test.use({ serviceWorkers: "block" });
test("pair, save, reload, resolve a conflict and disconnect", async ({
  page,
  context,
}) => {
  const id = randomBytes(8).toString("hex");
  const key = "sb_" + id + "_" + randomBytes(32).toString("base64url");
  let device: KeyObject | undefined,
    revision = 0,
    data: any = null,
    offline = false;
  // Isolate the test double from the production host, even if routing is disabled.
  await context.addInitScript(() => {
    const nativeFetch = window.fetch.bind(window);
    window.fetch = async (url, options) => {
      if (url === "/data/savour.json") {
        return Response.json({ syncUrl: "https://sync.invalid/savour" });
      }
      return nativeFetch(
        typeof url === "string"
          ? url.replace(/^https:\/\/[^/]+\/savour\//, "/mock/savour/")
          : url,
        options,
      );
    };
  });
  await context.route("**/mock/savour/**", async (route) => {
    if (offline) return route.abort();
    const req = route.request(),
      path = new URL(req.url()).pathname.replace("/mock", ""),
      method = req.method(),
      body = req.postDataJSON();
    const reply = (json: object, status = 200) =>
      route.fulfill({
        status,
        json,
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    if (req.headers()["x-auth"] !== key) return reply({}, 401);
    if (path.endsWith("/device"))
      device = createPublicKey({ format: "jwk", key: body.publicKey });
    const auth = req.headers().authorization;
    const [stamp, nonce, sig] = auth.slice("SavourDevice ".length).split(".");
    const hash = createHash("sha256")
      .update(JSON.stringify(body ?? null))
      .digest("hex");
    const payload = JSON.stringify([
      "savour-device-v1",
      id,
      method,
      path,
      Number(stamp),
      nonce,
      hash,
    ]);
    if (
      !auth.startsWith("SavourDevice ") ||
      !device ||
      !verify(
        "sha256",
        Buffer.from(payload),
        { key: device, dsaEncoding: "ieee-p1363" },
        Buffer.from(sig, "base64url"),
      )
    )
      return reply({}, 403);
    if (path.endsWith("/device")) return reply({ keyId: id, name: body.name });
    if (method === "GET") return reply({ data, revision });
    if (body.revision !== revision) return reply({}, 409);
    data = body.data;
    return reply({ revision: ++revision });
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/");
  await click("Cookbook sync");
  await page.getByLabel("Setup key").fill(key);
  await click("Pair device");
  await expect.poll(() => revision).toBe(1);
  await click("Close");
  await click("Favourite Basil Pesto Farfalle");
  await expect.poll(() => data.favourites.includes("pesto")).toBe(true);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Unfavourite Basil Pesto Farfalle" }),
  ).toBeVisible();
  await expect(page.getByLabel("Cookbook sync")).toHaveAttribute(
    "title",
    "Synced",
  );
  offline = true;
  await click("Favourite Honey Soy Salmon");
  await expect(page.getByLabel("Cookbook sync")).toHaveAttribute(
    "title",
    "Sync paused",
  );
  data = { ...data, favourites: ["cake"] };
  revision++;
  offline = false;
  await click("Cookbook sync");
  await click("Sync now");
  await expect(page.getByText("Two versions of your cookbook")).toBeVisible();
  expect(data.favourites).toEqual(["cake"]);
  await click("Use cloud version");
  await click("Disconnect device");
  await expect(page.getByLabel("Setup key")).toBeVisible();
  await click("Close");
  await expect(
    page.getByRole("button", { name: "Favourite Basil Pesto Farfalle" }),
  ).toBeVisible();
});
