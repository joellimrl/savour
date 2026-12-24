import { readFileSync } from "node:fs";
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
async function expectReloadBlocked(page: Page, reason: string) {
  await page.route("**/version.json?*", (route) =>
    route.fulfill({ json: { version: "1.0.0", build: "999999" } }),
  );
  await page.getByRole("button", { name: "Check for updates" }).click();
  await expect(page.getByRole("region", { name: "App updates" })).toContainText(
    reason,
  );
  await expect(
    page.getByRole("button", { name: "Reload to update" }),
  ).toBeDisabled();
}
async function paired(
  page: Page,
  context: BrowserContext,
  { quota = false, legacy = false } = {},
) {
  const id = randomBytes(8).toString("hex");
  const key = "sb_" + id + "_" + randomBytes(32).toString("base64url");
  const version = "00000000-0000-4000-8000-000000000001";
  let device: KeyObject | undefined,
    translation = !legacy,
    past: any,
    actor: string | undefined,
    removed: string[] = [],
    revision = 0,
    data: any = null,
    translateCalls = 0,
    importCalls = 0,
    race = false,
    lastRequestBytes = 0,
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
      url = new URL(req.url()),
      path = url.pathname.replace("/mock", "") + url.search,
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
      device ??= createPublicKey({ format: "jwk", key: body.publicKey });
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
    if (path.endsWith("/translate")) {
      if (!translation) return reply({}, 403);
      expect(Object.keys(body).sort()).toEqual(["rows", "script"]);
      if (body.rows[0] === "水嫩鸡排") {
        expect(body.rows).toEqual([
          "水嫩鸡排",
          "1200 g 鸡胸肉",
          "盖上锅盖焖熟。",
        ]);
        translateCalls++;
        return reply({
          rows: [
            "Tender chicken cutlet",
            "1200 g chicken breast",
            "Cover and simmer until cooked.",
          ],
        });
      }
      if (body.script === "zh-Hant") {
        expect(body.rows).toEqual([
          "蒸蛋",
          "雞蛋2顆",
          "牛奶100毫升",
          "將⟦2⟧顆雞蛋放進⟦1⟧個碗",
          "蒸10分鐘",
        ]);
        translateCalls++;
        return reply({
          rows: [
            "Steamed eggs",
            "2 eggs",
            "100 ml milk",
            "Put ⟦2⟧ eggs in ⟦1⟧ bowls.",
            "Steam for 10 minutes.",
          ],
        });
      }
      expect(body.script).toBe("zh-Hans");
      expect(body.rows).toEqual(["迷你面包", "260 克水", "冷藏30分钟"]);
      translateCalls++;
      if (quota) return reply({ code: "free_quota" }, 429);
      return reply({
        rows: ["Mini bread", "260 g water", "Chill for 30 minutes."],
      });
    }
    if (path.endsWith("/import")) {
      importCalls++;
      if (method !== "POST") return reply({}, 405);
      if (body.url.endsWith("/cutlets"))
        return reply({
          title: "水嫩鸡排",
          ingredients: ["1200 g 鸡胸肉"],
          steps: ["盖上锅盖焖熟。"],
          caption: "",
          videoText: false,
          structured: true,
          minutes: 30,
          servings: 8,
          source: body.url,
        });
      if (body.url.endsWith("/Cutlets/"))
        return reply({
          title: "Chicken cutlets",
          ingredients: ["1.2 kg chicken breast", "Salt"],
          steps: ["Marinate overnight.", "Pan-fry the chicken."],
          caption: "Marinate overnight.",
          videoText: false,
          overnight: true,
          source: body.url,
        });
      if (body.url.endsWith("/Choice")) {
        expect(body.url).toBe("https://xhslink.com/o/Choice");
        const choice = {
          title: "迷你面包",
          ingredients: ["260 克水"],
          steps: ["冷藏30分钟"],
          caption: "水260克",
          videoText: false,
          structured: true,
          overnight: true,
          alternatives: true,
          yieldPieces: 6,
        };
        return reply({
          ...choice,
          source: body.url,
          choices: [
            { ...choice, title: "鸡汤", ingredients: ["鸡肉"] },
            choice,
          ],
          thumbnail:
            "data:image/webp;base64," +
            readFileSync("public/food/ramen.webp").toString("base64"),
        });
      }
      if (body.url.endsWith("/Expired"))
        return reply({ code: "unavailable" }, 422);
      if (body.url.endsWith("/Private"))
        return reply({ code: "no_caption" }, 422);
      if (body.url.endsWith("/Teaser"))
        return reply({ code: "no_recipe" }, 422);
      if (body.url.includes("blocked")) return reply({}, 422);
      const chinese = body.url.includes("xhslink");
      if (body.url.endsWith("/Eggs/"))
        return reply({
          source: body.url,
          title: "",
          thumbnail:
            "data:image/webp;base64," +
            readFileSync("public/food/ramen.webp").toString("base64"),
          ingredients: ["今天的早餐（料理影片）"],
          steps: [],
          caption:
            "料理影片：早餐\n📝蒸蛋\n💟食材\n雞蛋2顆\n牛奶100毫升\n💟作法\n一、將2顆雞蛋放進1個碗。\n二、蒸10分鐘。",
          videoText: false,
        });
      return reply({
        thumbnail:
          "data:image/webp;base64," +
          readFileSync("public/food/ramen.webp").toString("base64"),
        source: chinese
          ? "https://xhslink.com/o/Example"
          : "https://www.instagram.com/reel/Example/",
        title: chinese ? "迷你面包" : "Cheese rolls",
        ingredients: chinese ? ["260 克水"] : ["150 g mozzarella"],
        steps: chinese ? ["冷藏30分钟"] : ["Lay out the pastry."],
        caption: chinese ? "水260克" : "Original caption",
        videoText: chinese,
        ...(chinese
          ? {
              minutes: 55,
              servings: 6,
              estimatedMinutes: true,
              portionYield: true,
            }
          : {}),
      });
    }
    if (path.endsWith("/book?view=history"))
      return reply({
        revision,
        events: past
          ? [
              {
                id: version,
                recipeId: past.id,
                title: past.title,
                revision,
                action: data.recipes.some((r: any) => r.id === past.id)
                  ? "edited"
                  : "deleted",
                at: Date.now(),
                actor: "Mei",
                device: "Phone",
                fields: [],
                available: true,
              },
            ]
          : [],
      });
    if (path.endsWith("/book?view=version&id=" + version))
      return reply({ recipe: past, revision });
    if (method === "GET") {
      if (revision && url.searchParams.get("since") === String(revision))
        return reply({ unchanged: true, revision, translation });
      return reply({ data, revision, translation });
    }
    if (race) {
      race = false;
      data.groceries.push({ text: "From other device", done: false });
      revision++;
    }
    if (body.revision !== revision) return reply({}, 409);
    actor = body.actor;
    if (body.restore) {
      expect(body).toEqual({
        restore: version,
        revision,
        ...(actor ? { actor } : {}),
      });
      data = {
        ...data,
        recipes: [past, ...data.recipes.filter((r: any) => r.id !== past.id)],
      };
      return reply({ revision: ++revision });
    }
    expect(body.format).toBe(4);
    lastRequestBytes = Buffer.byteLength(req.postData()!);
    removed = body.removed;
    if (data?.recipes[0]) past = structuredClone(data.recipes[0]);
    data = {
      ...body.data,
      recipes: body.data.recipes.map((r: any) =>
        typeof r === "string"
          ? data.recipes.find((old: any) => old.id === r)
          : r,
      ),
    };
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
    setTranslation: (ready: boolean) => {
      translation = ready;
    },
    book: () => data,
    lastBytes: () => lastRequestBytes,
    raceNextWrite: () => {
      race = true;
    },
    editor: () => actor,
    removals: () => removed,
    translations: () => translateCalls,
    imports: () => importCalls,
    offline: (state: boolean) => {
      offline = state;
    },
    otherDevice: (change: (data: any) => void) => {
      change(data);
      revision++;
    },
    conflict: () => {
      data = { ...data, favourites: ["cake"] };
      revision++;
    },
  };
}
test("history previews a deleted bilingual recipe and refuses to overwrite a newer sync", async ({
  page,
  context,
}) => {
  const { click, book, translations, otherDevice } = await paired(
    page,
    context,
  );
  await click("Add recipe");
  await click("Link");
  await page.getByLabel("Post link").fill("https://xhslink.com/o/Example");
  await click("Import recipe");
  await expect(page.getByLabel("English title")).toHaveValue("Mini bread");
  await click("Save recipe");
  await expect.poll(() => book().recipes.length).toBe(1);
  const recipe = structuredClone(book().recipes[0]);
  await page.locator("article .card").first().click();
  await click("Delete recipe");
  await click("Confirm delete");
  await expect.poll(() => book().recipes.length).toBe(0);
  await click("Cookbook sync");
  await click("Recipe history");
  await click("Deleted");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Search history").fill("Phone");
  await dialog.locator(".history-event").filter({ hasText: "Mei" }).click();
  await expect(dialog.getByText("迷你面包")).toBeVisible();
  await expect(dialog.getByRole("img")).toHaveAttribute("src", recipe.photo);
  await dialog.getByRole("button", { name: "English", exact: true }).click();
  await expect(dialog.getByText("260 g water")).toBeVisible();
  await click("Restore this version");
  otherDevice((data) => {
    data.favourites = ["salad"];
  });
  await click("Confirm restore");
  await expect(dialog.getByRole("alert")).toContainText(
    "Another device made a change",
  );
  expect(book().recipes).toHaveLength(0);
  await click("Sync now");
  await click("Restore this version");
  await click("Confirm restore");
  await expect.poll(() => book().recipes).toEqual([recipe]);
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("article").first()).toContainText("Mini bread");
  expect(book().favourites).toEqual(["salad"]);
  expect(translations()).toBe(1);
});

test("author names sync across devices, preferences stay local and clearing a credit is explicit", async ({
  page,
  context,
}) => {
  const { click, book, otherDevice, removals, translations, editor } =
    await paired(page, context);
  const author = page.getByLabel("Author", { exact: true });
  await click("Cookbook sync");
  await page.getByText("Default author", { exact: true }).click();
  await page.getByLabel("Your name").fill("林 Mei");
  await click("Save name");
  await expect(page.getByText("Name saved.")).toBeVisible();
  await click("Close");
  await click("Add recipe");
  await click("Link");
  await page.getByLabel("Post link").fill("https://xhslink.com/o/Example");
  await click("Import recipe");
  await expect(author).toHaveValue("林 Mei");
  await expect(page.getByLabel("English title")).toHaveValue("Mini bread");
  await click("Save recipe");
  await expect.poll(() => book().recipes[0]?.author).toBe("林 Mei");
  const original = book().recipes[0];
  const card = page
    .locator("article")
    .filter({ hasText: "Mini bread" })
    .locator(".card");
  await page.reload();
  await page.getByRole("searchbox").fill("林 mei");
  await expect(page.locator("article")).toHaveCount(1);
  await expect(card).toContainText("By 林 Mei");
  await card.click();
  await click("Original");
  await expect(page.getByRole("dialog").getByText("By 林 Mei")).toBeVisible();
  await click("Edit recipe");
  await author.fill("  Ada  ");
  await click("Save recipe");
  await expect.poll(() => book().recipes[0].author).toBe("Ada");
  expect(editor()).toBe("林 Mei");
  expect(book().recipes[0]).toEqual({ ...original, author: "Ada" });
  expect(translations()).toBe(1);
  otherDevice((data) => {
    data.recipes[0].author = "Kai";
  });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(card).toContainText("By Kai");
  await card.click();
  await click("Edit recipe");
  await author.clear();
  await click("Save recipe");
  await expect.poll(() => book().recipes[0].author).toBeUndefined();
  expect(removals()).toEqual([original.id]);
  await click("Add recipe");
  await expect(author).toHaveValue("林 Mei");
});

test("an open editor preserves a newer translation and never revives a deleted recipe", async ({
  page,
  context,
}) => {
  const { click, book, otherDevice } = await paired(page, context);
  await click("Add recipe");
  await click("Link");
  await page.getByLabel("Translate Chinese during import").uncheck();
  await page.getByLabel("Post link").fill("https://xhslink.com/o/Example");
  await click("Import recipe");
  await click("Save recipe");
  await expect.poll(() => book().recipes.length).toBe(1);
  await page.locator("article .card").first().click();
  await click("Edit recipe");
  await page.getByLabel("Minutes").fill("66");
  otherDevice((b) =>
    Object.assign(b.recipes[0], {
      ingredients: ["500 克水"],
      english: {
        title: "Bread",
        ingredients: ["500 g water"],
        steps: ["Chill for 30 minutes."],
      },
    }),
  );
  const resume = async () =>
    page.evaluate(() => window.dispatchEvent(new Event("online")));
  const local = async () =>
    page.evaluate(
      () => JSON.parse(localStorage.getItem("savour.book.v1")!).recipes,
    );
  await resume();
  await expect
    .poll(async () => (await local())[0].ingredients[0])
    .toBe("500 克水");
  await click("Save recipe");
  await expect.poll(() => book().recipes[0].minutes).toBe(66);
  expect(book().recipes[0].ingredients).toEqual(["500 克水"]);
  expect(book().recipes[0].english.ingredients).toEqual(["500 g water"]);
  await page.locator("article .card").first().click();
  await click("Edit recipe");
  otherDevice((b) => (b.recipes = []));
  await resume();
  await expect.poll(async () => (await local()).length).toBe(0);
  await click("Save recipe");
  await expect(page.getByRole("alert")).toContainText("deleted");
  expect(book().recipes).toHaveLength(0);
  await click("Save a separate copy");
  await expect.poll(() => book().recipes.length).toBe(1);
});
test("a cached older client dropping English before startup requires a choice", async ({
  page,
  context,
}) => {
  const { click, book } = await paired(page, context);
  await click("Add recipe");
  await click("Link");
  await page.getByLabel("Post link").fill("https://xhslink.com/o/Example");
  await click("Import recipe");
  await click("Save recipe");
  await expect.poll(() => book().recipes[0]?.english?.title).toBe("Mini bread");
  await expect(
    page.getByRole("button", { name: "Cookbook sync" }),
  ).toHaveAttribute("title", "Synced");
  await page.evaluate(() => {
    const key = "savour.book.v1",
      data = JSON.parse(localStorage.getItem(key)!);
    delete data.recipes[0].english;
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await click("Cookbook sync");
  await expect(page.getByRole("group", { name: "迷你面包" })).toBeVisible();
  expect(book().recipes[0].english.title).toBe("Mini bread");
  await click("Cloud");
  await click("Apply choices");
  await expect(page.getByText("Sync now")).toBeVisible();
  await click("Close");
  await expect(page.getByText("Mini bread", { exact: true })).toBeVisible();
});
test("pair, reload and automatically merge independent favourite changes across devices", async ({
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
  await expect(page.locator("button.sync-button")).toHaveAttribute(
    "title",
    "Synced",
  );
  offline(true);
  await click("Favourite Honey Soy Salmon");
  await expect(page.locator("button.sync-button")).toHaveAttribute(
    "title",
    "Sync paused",
  );
  conflict();
  offline(false);
  await click("Cookbook sync");
  await click("Sync now");
  await expect.poll(() => book().favourites).toEqual(["cake", "salmon"]);
  await click("Disconnect device");
  await expect(page.getByLabel("Setup key")).toBeVisible();
  await click("Close");
  await expect(
    page.getByRole("button", { name: "Favourite Basil Pesto Farfalle" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Unfavourite Honey Soy Salmon" }),
  ).toBeVisible();
});
test("two conflicting edits require a fresh choice if the cloud changes again", async ({
  page,
  context,
}) => {
  const { click, book, otherDevice, offline } = await paired(page, context);
  await click("Add recipe");
  await click("Link");
  await page.getByLabel("Post link").fill("https://xhslink.com/o/Example");
  await click("Import recipe");
  await click("Save recipe");
  await expect.poll(() => book().recipes.length).toBe(1);
  await expect(page.locator("button.sync-button")).toHaveAttribute(
    "title",
    "Synced",
  );
  offline(true);
  await page.locator("article .card").first().click();
  await click("Edit recipe");
  await page.getByLabel("Minutes").fill("77");
  await page.getByLabel("Author", { exact: true }).fill("Mei");
  await click("Save recipe");
  await expect(page.locator("button.sync-button")).toHaveAttribute(
    "title",
    "Sync paused",
  );
  otherDevice((b) => Object.assign(b.recipes[0], { minutes: 66, servings: 9 }));
  offline(false);
  await click("Cookbook sync");
  await click("Sync now");
  await expect(
    page.getByRole("heading", { name: "Review changes" }),
  ).toBeVisible();
  await expect(page.getByText(/66 min/)).toBeVisible();
  await expectReloadBlocked(page, "Resolve cookbook changes");
  const apply = page.getByRole("button", { name: "Apply choices" });
  await expect(apply).toBeDisabled();
  await click("This device");
  await expect(apply).toBeEnabled();
  if (process.env.SAVOUR_REVIEW_SHOTS)
    await page.screenshot({
      path:
        process.env.TEMP +
        "/savour-review-" +
        test.info().project.name +
        ".png",
      scale: "css",
    });
  otherDevice((b) => {
    b.recipes[0].minutes = 88;
  });
  await apply.click();
  await expect(page.getByText(/88 min/)).toBeVisible();
  await expect(apply).toBeDisabled();
  await click("Cloud");
  await apply.click();
  await expect.poll(() => book().recipes[0].author).toBe("Mei");
  expect(book().recipes[0]).toMatchObject({
    minutes: 88,
    servings: 9,
    english: { title: "Mini bread" },
  });
  await expect(page.getByText("Sync now")).toBeVisible();
});

test("a local quota failure cannot advance the sync baseline or replace the saved copy", async ({
  page,
  context,
}) => {
  const { book, click } = await paired(page, context);
  await expect(page.locator("button.sync-button")).toHaveAttribute(
    "title",
    "Synced",
  );
  const before = structuredClone(book());
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "savour.book.v1")
        throw new DOMException("Full", "QuotaExceededError");
      write.call(this, key, value);
    };
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "books" && key === "current")
        throw new DOMException("Full", "QuotaExceededError");
      return put.call(this, value, key);
    };
  });
  await click("Favourite Basil Pesto Farfalle");
  await expect(page.locator("button.sync-button")).toHaveAttribute(
    "title",
    "Sync paused",
  );
  await click("Cookbook sync");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Unable to save on this device",
  );
  await expectReloadBlocked(page, "fix the save error");
  expect(book()).toEqual(before);
  await page.reload();
  await expect(page.locator("button.sync-button")).toHaveAttribute(
    "title",
    "Synced",
  );
  await expect(
    page.getByRole("button", { name: "Favourite Basil Pesto Farfalle" }),
  ).toBeVisible();
  expect(book()).toEqual(before);
});

test("large backup migrates safely, survives offline reload, retries a race and reuses photos", async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  const { click, book, offline, lastBytes, raceNextWrite } = await paired(
    page,
    context,
  );
  await click("Add recipe");
  await click("Link");
  await page.getByLabel("Post link").fill("https://xhslink.com/o/Example");
  await click("Import recipe");
  await click("Save recipe");
  await expect.poll(() => book().recipes.length).toBe(1);
  const saved = book().recipes[0];
  const photo = saved.photo.split(",")[1];
  const padded = Buffer.alloc(35000);
  Buffer.from(photo, "base64").copy(padded);
  const data = {
    ...book(),
    recipes: Array.from({ length: 104 }, (_, i) => ({
      ...saved,
      id: "local-photo-" + i,
      title: "面包 " + i,
      photo: "data:image/jpeg;base64," + padded.toString("base64"),
    })),
  };
  const buffer = Buffer.from(JSON.stringify({ version: 1, book: data }));
  expect(buffer.length).toBeGreaterThan(4_800_000);
  expect(buffer.length).toBeLessThan(5_000_000);
  await click("Cookbook sync");
  await page.getByText("Backup and restore").click();
  await page
    .getByLabel("Choose backup")
    .setInputFiles({ name: "full.json", mimeType: "application/json", buffer });
  await click("Restore cookbook");
  await expect(page.getByText("Cookbook restored.")).toBeVisible();
  await expect.poll(() => book().recipes.length, { timeout: 20000 }).toBe(104);
  await expect(page.locator("button.sync-button")).toHaveAttribute(
    "title",
    "Synced",
    { timeout: 15000 },
  );
  expect(book().recipes[103]).toEqual(data.recipes[103]);
  await click("Preview previous cookbook");
  await expect(page.getByText(/1 recipe ·/)).toBeVisible();
  await click("Close");
  offline(true);
  await page.reload();
  await expect(page.locator("article")).toHaveCount(116);
  await expect(page.locator("article img").first()).toHaveJSProperty(
    "complete",
    true,
  );
  await click("Favourite Basil Pesto Farfalle");
  await expect(page.locator("button.sync-button")).toHaveAttribute(
    "title",
    "Sync paused",
  );
  await page.reload();
  await expect(
    page.getByLabel("Unfavourite Basil Pesto Farfalle"),
  ).toBeVisible();
  await expect(page.locator("button.sync-button")).toHaveAttribute(
    "title",
    "Sync paused",
  );
  offline(false);
  raceNextWrite();
  await click("Cookbook sync");
  await click("Sync now");
  await expect
    .poll(() => book().favourites.includes("pesto"), { timeout: 20000 })
    .toBe(true);
  expect(lastBytes()).toBeLessThan(4000);
  expect(book().groceries[0].text).toBe("From other device");
  await expect(page.locator("button.sync-button")).toHaveAttribute(
    "title",
    "Synced",
    { timeout: 15000 },
  );
  await page.getByText("Backup and restore").click();
  const downloading = page.waitForEvent("download");
  await click("Export cookbook");
  const stream = await (await downloading).createReadStream();
  stream.setEncoding("utf8");
  let json = "";
  for await (const chunk of stream) json += chunk;
  expect(JSON.parse(json).book).toEqual(book());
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
  await expect(page.getByLabel("Servings")).toHaveValue("1");
  await expect(page.getByText(/Default of 1 serving/)).toBeVisible();
  expect(book().recipes).toHaveLength(0);
  await page.getByLabel("Recipe name").fill("My cheese rolls");
  await page.getByLabel("Minutes").fill("40");
  await page.getByLabel("Servings").fill("4");
  await expect(page.getByText(/Default of 1 serving/)).toHaveCount(0);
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
  await expect(page.getByLabel("Minutes", { exact: true })).toHaveValue("55");
  await expect(page.getByLabel("Servings", { exact: true })).toHaveValue("6");
  await expect(page.getByText(/timed steps/i)).toBeVisible();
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

test("clear all respects newer shopping items on a paired device", async ({
  page,
  context,
}) => {
  const { click, book, otherDevice, raceNextWrite } = await paired(
    page,
    context,
  );
  await click("Shopping list");
  await page.getByLabel("New item").fill("Milk");
  await click("Add");
  await expect.poll(() => book().groceries.length).toBe(1);
  await click("Clear all");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("1 item from all paired devices");
  otherDevice((data) => data.groceries.push({ text: "Eggs", done: true }));
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(dialog).toContainText("The list changed.");
  await expect(dialog.getByRole("button", { name: "Clear all" })).toHaveCount(
    0,
  );
  await click("Close");
  await expect(page.getByText("1 of 2 bought")).toBeVisible();
  await click("Clear all");
  raceNextWrite();
  await dialog.getByRole("button", { name: "Clear all" }).click();
  await expect
    .poll(() => book().groceries)
    .toEqual([{ text: "From other device", done: false }]);
  await expect(page.getByText("From other device")).toBeVisible();
});

test("sync enables translation for an existing pairing without a new key or cookbook revision", async ({
  page,
  context,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "Translator", {
      value: undefined,
      configurable: true,
    }),
  );
  const { click, book, setTranslation, translations } = await paired(
    page,
    context,
    { legacy: true },
  );
  await click("Shopping list");
  await page.getByLabel("New item").fill("Rice");
  await click("Add");
  await expect.poll(() => book().groceries.length).toBe(1);
  await click("Add recipe");
  await click("Link");
  await expect(page.locator(".translation-choice")).toContainText(
    "Cookbook sync → Sync now",
  );
  await page.getByLabel("Post link").fill("https://xhslink.com/o/cutlets");
  await click("Import recipe");
  await expect(page.locator(".translation-options")).toContainText(
    "Online translation is unavailable",
  );
  await expect(page.getByLabel("English title")).toHaveValue("");
  expect(translations()).toBe(0);
  await click("Close");
  await click("Cookbook sync");
  await expect(page.getByLabel("Setup key")).toHaveCount(0);
  setTranslation(true);
  await click("Sync now");
  await expect(page.locator(".sync-button")).toHaveAttribute("title", "Synced");
  await expect(page.getByText(/Online translation enabled/)).toBeVisible();
  await click("Close");
  await expect(page.getByText("0 of 1 bought")).toBeVisible();
  await click("Add recipe");
  await expect(page.getByText(/Draft resumed/)).toBeVisible();
  await click("Translate with Azure");
  await expect(page.getByLabel("English title")).toHaveValue(
    "Tender chicken cutlet",
  );
  await expect(page.getByLabel("English ingredient 1")).toHaveValue(
    "1200 g chicken breast",
  );
  await click("Save recipe");
  await expect
    .poll(() => book().recipes[0]?.english?.title)
    .toBe("Tender chicken cutlet");
  expect(book().groceries).toEqual([{ text: "Rice", done: false }]);
  await page.reload();
  await click("Add recipe");
  await click("Link");
  await page.getByLabel("Post link").fill("https://xhslink.com/o/cutlets");
  await expect(page.getByLabel("Possible duplicate")).toContainText("水嫩鸡排");
  await click("Import anyway");
  await expect(page.getByLabel("English title")).toHaveValue(
    "Tender chicken cutlet",
  );
  expect(translations()).toBe(2);
});

test("a reconnect updates the open review without sending text until requested", async ({
  page,
  context,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "Translator", {
      value: undefined,
      configurable: true,
    }),
  );
  const { click, setTranslation, translations } = await paired(page, context, {
    legacy: true,
  });
  await click("Add recipe");
  await click("Link");
  await page.getByLabel("Post link").fill("https://xhslink.com/o/cutlets");
  await click("Import recipe");
  await expect(page.getByLabel("English title")).toHaveValue("");
  await page.getByLabel("English step 1").fill("My favourite method");
  setTranslation(true);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(
    page.getByRole("button", { name: "Translate with Azure" }),
  ).toBeVisible();
  expect(translations()).toBe(0);
  await expect(page.getByLabel("English step 1")).toHaveValue(
    "My favourite method",
  );
});

test("translate during import, switch while cooking and keep both texts after sync", async ({
  page,
  context,
}) => {
  const { click, book, offline, translations } = await paired(page, context);
  await click("Add recipe");
  await click("Link");
  await page
    .getByRole("textbox", { name: "Post link" })
    .fill("https://xhslink.com/o/Example");
  await click("Import recipe");
  await expect.poll(translations).toBe(1);
  expect(book().recipes).toHaveLength(0);
  await expect(page.getByLabel("English title")).toHaveValue("Mini bread");
  await page.getByLabel("English title").fill("Mini loaf");
  await click("Save recipe");
  await expect.poll(() => book().recipes[0]?.english?.title).toBe("Mini loaf");
  expect(book().recipes[0].photo).toMatch(/^data:image\/jpeg;base64,/);
  expect(book().recipes[0].thumbnail).toBeUndefined();
  expect(book().recipes[0].estimatedMinutes).toBe(true);
  expect(book().recipes[0].yieldPieces).toBe(6);
  expect(book().recipes[0].title).toBe("迷你面包");
  expect(book().recipes[0].ingredients).toEqual(["260 克水"]);
  expect(book().recipes[0].source).toBe("https://xhslink.com/o/Example");
  await page.reload();
  await page.getByRole("searchbox").fill("迷你");
  await page.getByText("Mini loaf").first().click();
  offline(true);
  await click("Increase servings");
  await expect(page.getByText(/g water$/).first()).toBeVisible();
  await click("Start cooking");
  await expect(page.getByText("Chill for 30 minutes.")).toBeVisible();
  await click("Original");
  await expect(page.getByText("冷藏30分钟")).toBeVisible();
  await click("English");
  await click("Finish cooking");
  await click("Original");
  await expect(page.getByText(/克水$/).first()).toBeVisible();
  expect(translations()).toBe(1);
  await click("Edit recipe");
  await page.getByLabel("Minutes").fill("75");
  await page
    .getByRole("textbox", { name: "Ingredients", exact: true })
    .fill("500 克水");
  await page
    .getByRole("textbox", { name: "Steps", exact: true })
    .fill("冷藏60分钟");
  await click("Save recipe");
  await page.getByText("迷你面包").first().click();
  await click("English");
  await expect(page.getByRole("heading", { name: "Mini loaf" })).toBeVisible();
  await expect(page.getByText("75 min", { exact: true })).toBeVisible();
  await expect(page.getByText("Makes 6 pieces for 6 servings.")).toBeVisible();
  await expect(page.getByText("500 g water", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Chill for 60 minutes.", { exact: true }),
  ).toBeVisible();
  await click("Add to shopping list");
  await click("Shopping list");
  await expect(page.getByText("500 g water", { exact: true })).toBeVisible();
});
test("decorated Chinese caption, shared quantities and photo replacement survive sync", async ({
  page,
  context,
}) => {
  const { click, book, translations } = await paired(page, context);
  await click("Add recipe");
  await click("Link");
  await page
    .getByLabel("Post link")
    .fill("https://www.instagram.com/reel/Eggs/");
  await click("Import recipe");
  await expect(page.getByLabel("English step 1")).toHaveValue(
    "Put 2 eggs in 1 bowl.",
  );
  await expect(page.getByLabel("Recipe name")).toHaveValue("蒸蛋");
  await expect(page.getByAltText("Recipe preview")).toBeVisible();
  const preview = await page.getByAltText("Recipe preview").getAttribute("src");
  await page.getByLabel("Servings").fill("2");
  await page.getByLabel("Minutes").fill("15");
  await click("Save recipe");
  await expect.poll(() => book().recipes[0]?.photo).toBe(preview);
  await page.reload();
  const card = page.locator("article").filter({ hasText: "Steamed eggs" });
  await card.locator(".card").click();
  await click("Increase servings");
  await expect(page.getByText("3 eggs", { exact: true })).toBeVisible();
  await expect(page.getByText("150 ml milk", { exact: true })).toBeVisible();
  await click("Original");
  await expect(page.getByText("3 顆雞蛋", { exact: true })).toBeVisible();
  await expect(page.getByText("150 毫升牛奶", { exact: true })).toBeVisible();
  await click("Edit recipe");
  await page.getByLabel("Change photo").setInputFiles("public/food/pizza.webp");
  await expect(page.getByAltText("Recipe preview")).not.toHaveAttribute(
    "src",
    preview!,
  );
  await page
    .getByRole("textbox", { name: "Ingredients", exact: true })
    .fill("雞蛋4顆\n牛奶200毫升");
  await page
    .getByRole("textbox", { name: "Steps", exact: true })
    .fill("將4顆雞蛋放進1個碗\n蒸15分鐘");
  await click("Save recipe");
  await expect
    .poll(() => book().recipes[0].english.ingredients)
    .toEqual(["4 eggs", "200 ml milk"]);
  const saved = book().recipes[0];
  expect(saved.english.steps).toEqual([
    "Put 4 eggs in 1 bowl.",
    "Steam for 15 minutes.",
  ]);
  expect(saved.photo).not.toBe(preview);
  await page.reload();
  await expect(card.locator("img")).toHaveAttribute("src", saved.photo);
  expect(translations()).toBe(1);
});
test("free quota keeps the original and offers manual entry without retrying", async ({
  page,
  context,
}) => {
  const { click, translations, book } = await paired(page, context, {
    quota: true,
  });
  await click("Add recipe");
  await click("Link");
  await page
    .getByRole("textbox", { name: "Post link" })
    .fill("https://xhslink.com/o/Example");
  await click("Import recipe");
  await expect.poll(translations).toBe(1);
  await expect(page.getByRole("alert")).toContainText("free quota");
  await expect(page.getByLabel("English title")).toBeEditable();
  await page.getByLabel("English title").fill("Bread");
  await page.getByLabel("English ingredient 1").fill("260 g water");
  await page.getByLabel("English step 1").fill("Chill for 30 minutes.");
  await click("Save recipe");
  await expect.poll(() => book().recipes[0]?.english?.title).toBe("Bread");
  expect(book().recipes[0].title).toBe("迷你面包");
  expect(translations()).toBe(1);
});

test("HTTP XHS shares show precise errors and translate only the chosen recipe", async ({
  page,
  context,
}) => {
  const { click, imports, translations } = await paired(page, context);
  await click("Add recipe");
  await click("Link");
  const input = page.getByLabel("Post link");
  for (const [address, message] of [
    ["http://xhslink.com.invalid/o/Bad", "Paste one"],
    ["http://xhslink.com/o/Expired", "expired"],
    ["https://xhslink.com/o/Private", "readable public caption"],
    ["https://xhslink.com/o/Teaser", "usable recipe"],
  ]) {
    await input.fill(address);
    await click("Import recipe");
    await expect(page.getByRole("alert")).toContainText(message);
  }
  await input.fill("复制链接 http://xhslink.com/o/Choice 查看");
  await click("Import recipe");
  await expect(page.getByRole("button", { name: /鸡汤/ })).toBeVisible();
  await click("Change link");
  await click("Import recipe");
  await expect(page.getByRole("button", { name: /鸡汤/ })).toBeVisible();
  await expect(page.getByText("Draft saved on this device")).toBeVisible();
  const fetched = imports();
  await page.reload();
  await page.getByRole("button", { name: /Post link.*Resume/ }).click();
  await page.getByRole("button", { name: /迷你面包/ }).click();
  await expect(page.getByLabel("Recipe name")).toHaveValue("迷你面包");
  await expect(page.getByLabel("Minutes", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Servings", { exact: true })).toHaveValue("1");
  await expect(page.getByText(/Default of 1 serving/)).toBeVisible();
  await expect(page.getByLabel("Pieces per batch")).toHaveValue("6");
  await expect(page.getByText(/overnight preparation/)).toBeVisible();
  await expect(page.getByAltText("Recipe preview")).toBeVisible();
  await expect(page.locator(".translation-line textarea").first()).toHaveValue(
    "Mini bread",
  );
  expect(imports()).toBe(fetched);
  expect(translations()).toBe(1);
});

test("link estimates are editable and overnight prep survives sync", async ({
  page,
  context,
}) => {
  const { click, book } = await paired(page, context);
  const openDraft = async (again = false) => {
    await click("Add recipe");
    await click("Link");
    await page
      .getByLabel("Post link")
      .fill("https://www.instagram.com/reel/Cutlets/");
    await click(again ? "Import anyway" : "Import recipe");
    await expect(page.getByLabel("Minutes", { exact: true })).toHaveValue("30");
    await expect(page.getByLabel("Servings", { exact: true })).toHaveValue("8");
    await expect(page.getByText(/Estimated 8 servings/)).toBeVisible();
    await expect(page.getByText(/plus an overnight marinade/)).toBeVisible();
  };
  await openDraft();
  await click("Save recipe");
  await expect.poll(() => book().recipes[0]?.estimatedMinutes).toBe(true);
  expect(book().recipes[0].servings).toBe(8);
  expect(book().recipes[0]).not.toHaveProperty("servingHint");
  await page.reload();
  await page.getByText("Chicken cutlets", { exact: true }).first().click();
  await expect(
    page.getByText("About 30 min + overnight", { exact: true }),
  ).toBeVisible();
  await click("Close");
  await openDraft(true);
  await page.getByLabel("Minutes", { exact: true }).fill("40");
  await page.getByLabel("Servings", { exact: true }).fill("6");
  await expect(
    page.getByText(/Estimated 8 servings|plus an overnight marinade/),
  ).toHaveCount(0);
  await page.getByLabel("Recipe name").fill("Cutlets for six");
  await click("Save recipe");
  await expect
    .poll(
      () =>
        book().recipes.find((r: any) => r.title === "Cutlets for six")?.minutes,
    )
    .toBe(40);
  const saved = book().recipes.find((r: any) => r.title === "Cutlets for six");
  expect(saved.servings).toBe(6);
  expect(saved.estimatedMinutes).toBeUndefined();
});

test("recovered XHS links and translated drafts skip repeat requests, duplicate links can open the saved recipe", async ({
  page,
  context,
}) => {
  const { click, book, imports, translations } = await paired(page, context);
  const resume = async () => {
    await expect(page.locator(".draft-status")).toContainText(
      /Draft (saved|resumed) on this device/,
    );
    await page.reload();
    await page
      .getByRole("region", { name: "Recipe drafts" })
      .getByRole("button")
      .click();
  };
  await click("Add recipe");
  await click("Link");
  const link = "复制链接 http://xhslink.com/o/Example 查看";
  await page.getByLabel("Post link").fill(link);
  await resume();
  await expect(page.getByLabel("Post link")).toHaveValue(link);
  expect(imports()).toBe(0);
  await click("Import recipe");
  await expect(page.getByLabel("English title")).toHaveValue("Mini bread");
  const photo = await page.getByAltText("Recipe preview").getAttribute("src");
  await page.getByLabel("English title").fill("Mini loaf");
  await page.getByLabel("Pieces per batch").fill("8");
  await resume();
  await expect(page.getByLabel("English title")).toHaveValue("Mini loaf");
  await expect(page.getByAltText("Recipe preview")).toHaveAttribute(
    "src",
    photo!,
  );
  await expect(page.getByLabel("Pieces per batch")).toHaveValue("8");
  expect([imports(), translations(), book().recipes.length]).toEqual([1, 1, 0]);
  await click("Save recipe");
  await expect.poll(() => book().recipes[0]?.yieldPieces).toBe(8);
  await click("Add recipe");
  await click("Link");
  await page
    .getByLabel("Post link")
    .fill("复制链接 https://xhslink.com/o/Example/?share=track 查看");
  await expect(page.getByLabel("Possible duplicate")).toContainText(
    "Mini loaf",
  );
  await click("Open saved recipe");
  await expect(page.getByRole("heading", { name: "Mini loaf" })).toBeVisible();
  await click("Close");
  await expect(page.locator(".draft-shelf")).toHaveCount(0);
  expect([imports(), translations(), book().recipes.length]).toEqual([1, 1, 1]);
  await click("Add recipe");
  await click("Link");
  await page.getByLabel("Post link").fill("https://xhslink.com/o/OtherShare");
  await click("Import recipe");
  await expect(page.getByLabel("Possible duplicate")).toContainText("迷你面包");
  expect([imports(), translations()]).toEqual([2, 1]);
  await click("Review anyway");
  await expect(page.getByLabel("English title")).toHaveValue("Mini bread");
  await click("Save recipe");
  await expect.poll(() => book().recipes.length).toBe(2);
  expect(book().recipes[1].english.title).toBe("Mini loaf");
  expect([imports(), translations()]).toEqual([2, 2]);
});

test("a resumed English draft cannot overwrite a newer translation from another device", async ({
  page,
  context,
}) => {
  const { click, otherDevice, book, translations } = await paired(
    page,
    context,
  );
  await click("Add recipe");
  await click("Link");
  await page.getByLabel("Post link").fill("https://xhslink.com/o/Example");
  await click("Import recipe");
  await expect(page.getByLabel("English title")).toHaveValue("Mini bread");
  await click("Save recipe");
  await expect.poll(() => book().recipes.length).toBe(1);
  await page.locator("article .card").first().click();
  await click("Edit English");
  await page.getByLabel("English title").fill("My little loaf");
  await expect(page.getByText("Draft saved on this device")).toBeVisible();
  await click("Back");
  await click("Close");
  otherDevice((b) => (b.recipes[0].english.title = "Other translation"));
  await page.reload();
  await expect(page.locator("article").first()).toContainText(
    "Other translation",
  );
  await page.getByRole("button", { name: /English draft.*Resume/ }).click();
  await expect(page.getByLabel("English title")).toHaveValue("My little loaf");
  await click("Save English");
  await expect(page.getByRole("alert")).toContainText("changed");
  expect(book().recipes[0].english.title).toBe("Other translation");
  await click("Save a separate copy");
  await expect.poll(() => book().recipes.length).toBe(2);
  expect(book().recipes.map((r: any) => r.english.title)).toEqual([
    "My little loaf",
    "Other translation",
  ]);
  expect(translations()).toBe(1);
  await click("Close");
  await expect(page.locator(".draft-shelf")).toHaveCount(0);
});
