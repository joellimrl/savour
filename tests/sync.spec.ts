import { test, expect } from "@playwright/test";
import {
  randomBytes,
  createPublicKey,
  verify,
  createHash,
  type KeyObject,
} from "node:crypto";
test.use({ serviceWorkers: "block" });
import type { BrowserContext, Page } from "@playwright/test";
async function paired(page: Page, context: BrowserContext) {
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
    if (path.endsWith("/import")) {
      if (method !== "POST") return reply({}, 405);
      if (body.url.includes("blocked")) return reply({}, 422);
      const chinese = body.url.includes("xhslink");
      return reply({
        source: chinese
          ? "https://xhslink.com/o/Example"
          : "https://www.instagram.com/reel/Example/",
        title: chinese ? "迷你面包" : "Cheese rolls",
        ingredients: chinese ? ["260 克水"] : ["150 g mozzarella"],
        steps: chinese ? ["冷藏30分钟"] : ["Lay out the pastry."],
        caption: chinese ? "水260克" : "Original caption",
        videoText: chinese,
      });
    }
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
  return {
    click,
    book: () => data,
    offline: (state: boolean) => {
      offline = state;
    },
    conflict: () => {
      data = { ...data, favourites: ["cake"] };
      revision++;
    },
  };
}
test("pair, save, reload, resolve a conflict and disconnect", async ({
  page,
  context,
}) => {
  const { click, book, offline, conflict } = await paired(page, context);
  await click("Favourite Basil Pesto Farfalle");
  await expect.poll(() => book().favourites.includes("pesto")).toBe(true);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Unfavourite Basil Pesto Farfalle" }),
  ).toBeVisible();
  await expect(page.getByLabel("Cookbook sync")).toHaveAttribute(
    "title",
    "Synced",
  );
  offline(true);
  await click("Favourite Honey Soy Salmon");
  await expect(page.getByLabel("Cookbook sync")).toHaveAttribute(
    "title",
    "Sync paused",
  );
  conflict();
  offline(false);
  await click("Cookbook sync");
  await click("Sync now");
  await expect(page.getByText("Two versions of your cookbook")).toBeVisible();
  expect(book().favourites).toEqual(["cake"]);
  await click("Use cloud version");
  await click("Disconnect device");
  await expect(page.getByLabel("Setup key")).toBeVisible();
  await click("Close");
  await expect(
    page.getByRole("button", { name: "Favourite Basil Pesto Farfalle" }),
  ).toBeVisible();
});
test("import a post into review, edit, save and reopen the original source", async ({
  page,
  context,
}) => {
  const { click, book } = await paired(page, context);
  await click("Add recipe");
  await click("Link");
  const url = page.getByRole("textbox", { name: "Post link" });
  await url.fill("https://www.instagram.com/reel/blocked/");
  await click("Import recipe");
  await expect(page.getByRole("alert")).toContainText("public");
  await url.fill("https://www.instagram.com/reel/Example/?igsh=tracking");
  await click("Import recipe");
  await expect(page.getByLabel("Recipe name")).toHaveValue("Cheese rolls");
  await expect(page.getByLabel("Minutes")).toHaveValue("");
  await expect(page.getByLabel("Servings")).toHaveValue("");
  expect(book().recipes).toHaveLength(0);
  await page.getByLabel("Recipe name").fill("My cheese rolls");
  await page.getByLabel("Minutes").fill("40");
  await page.getByLabel("Servings").fill("4");
  await click("Save recipe");
  await expect
    .poll(() => book().recipes[0]?.source)
    .toBe("https://www.instagram.com/reel/Example/");
  await page.reload();
  await page.getByText("My cheese rolls").first().click();
  await expect(
    page.getByRole("link", { name: "View original post" }),
  ).toHaveAttribute("href", "https://www.instagram.com/reel/Example/");
  await click("Close");
  await click("Add recipe");
  await click("Link");
  await url.fill("面包 https://xhslink.com/o/Example 打开小红书");
  await click("Import recipe");
  await expect(page.getByLabel("Recipe name")).toHaveValue("迷你面包");
  await expect(
    page.getByRole("textbox", { name: "Steps", exact: true }),
  ).toHaveValue("冷藏30分钟");
  await expect(page.getByText(/video text/i).first()).toBeVisible();
  await click("Close");
  expect(book().recipes).toHaveLength(1);
});
test("unpaired link import explains pairing and keeps paste available", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add recipe" }).click();
  await page.getByRole("button", { name: "Link", exact: true }).click();
  await expect(page.getByText(/pair this browser/i)).toBeVisible();
  await page.getByRole("button", { name: "Paste text" }).click();
  await expect(page.getByLabel("Recipe text")).toBeVisible();
});
