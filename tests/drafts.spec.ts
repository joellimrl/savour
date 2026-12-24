import { test, expect, type Page } from "@playwright/test";
test.use({ serviceWorkers: "block" });

const click = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const shelf = (page: Page) =>
  page.getByRole("region", { name: "Recipe drafts" });
const saved = (page: Page) =>
  expect(page.getByText("Draft saved on this device")).toBeVisible();
const recipe = async (page: Page, name = "Tea") => {
  await page.getByLabel("Recipe name").fill(name);
  await page.getByLabel("Ingredients", { exact: true }).fill("1 teabag");
  await page.getByLabel("Steps", { exact: true }).fill("Steep.");
};
const book = (page: Page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("savour.book.v1") || '{"recipes":[]}'),
  );

test("recover pasted text, corrected English, photo and numeric fields after closing the tab", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await click(page, "Add recipe");
  await click(page, "Paste text");
  const paste =
    "麵包\n材料：麵粉250克，鹽2克\n步驟：攪拌均勻。冷藏30分鐘。取出後揉麵";
  await page.getByLabel("Recipe text").fill(paste);
  await saved(page);
  await page.reload();
  await shelf(page).getByRole("button").click();
  await expect(page.getByLabel("Recipe text")).toHaveValue(paste);
  await click(page, "Review recipe");
  await page.getByLabel("English step 3").fill("Remove and knead.");
  await page.getByLabel("Author", { exact: true }).fill("Mei");
  await page.getByLabel("Servings").fill("4");
  await page.getByLabel("Minutes").fill("60");
  await page.getByLabel("Category").selectOption("Breakfast");
  await page.getByLabel("Add photo").setInputFiles("public/food/pizza.webp");
  const preview = page.getByAltText("Recipe preview");
  await expect(preview).toBeVisible();
  const photo = await preview.getAttribute("src");
  await saved(page);
  expect((await book(page)).recipes).toHaveLength(0);
  await page.close();
  const fresh = await context.newPage();
  await fresh.goto("/");
  await shelf(fresh)
    .getByRole("button", { name: /麵包.*Resume/ })
    .click();
  await expect(fresh.getByLabel("English step 3")).toHaveValue(
    "Remove and knead.",
  );
  await expect(
    fresh.getByRole("textbox", { name: "Ingredients", exact: true }),
  ).toHaveValue("麵粉250克\n鹽2克");
  await expect(fresh.getByLabel("Category")).toHaveValue("Breakfast");
  await expect(fresh.getByAltText("Recipe preview")).toHaveAttribute(
    "src",
    photo!,
  );
  await click(fresh, "Save recipe");
  await fresh.reload();
  await expect(
    fresh.getByRole("heading", { name: "My recipes" }),
  ).toBeVisible();
  await expect(shelf(fresh)).toHaveCount(0);
  expect((await book(fresh)).recipes[0]).toMatchObject({
    author: "Mei",
    servings: 4,
    minutes: 60,
    photo,
    english: { title: "Bread" },
  });
});

test("untouched editors stay clean, changed fields survive reload and discard requires confirmation", async ({
  page,
}) => {
  await page.goto("/");
  await click(page, "Add recipe");
  await click(page, "Link");
  await click(page, "Close");
  await expect(shelf(page)).toHaveCount(0);
  await click(page, "Add recipe");
  await page.getByLabel("Minutes").fill("");
  await saved(page);
  await page.reload();
  await click(page, "Add recipe");
  await expect(page.getByLabel("Minutes")).toHaveValue("");
  await click(page, "Discard draft");
  await click(page, "Keep editing");
  await expect(page.getByLabel("Minutes")).toHaveValue("");
  await click(page, "Discard draft");
  await click(page, "Discard");
  await expect(shelf(page)).toHaveCount(0);
  await page.reload();
  await click(page, "Add recipe");
  await expect(page.getByLabel("Minutes")).toHaveValue("20");
  await expect(shelf(page)).toHaveCount(0);
});

test("matching text prompts before import and manual save, keeping both creates independent recipes", async ({
  page,
}) => {
  await page.goto("/");
  await click(page, "Add recipe");
  await recipe(page);
  await click(page, "Save recipe");
  await click(page, "Add recipe");
  await click(page, "Paste text");
  await page
    .getByLabel("Recipe text")
    .fill("Tea\nIngredients\n1 teabag\nSteps\nSteep.");
  await expect(page.getByLabel("Possible duplicate")).toContainText("Tea");
  await click(page, "Open saved recipe");
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "Tea" }),
  ).toBeVisible();
  await click(page, "Close");
  await click(page, "Add recipe");
  await click(page, "Review anyway");
  await click(page, "Discard draft");
  await click(page, "Discard");
  await click(page, "Add recipe");
  await recipe(page);
  await expect(page.getByLabel("Possible duplicate")).toContainText("Tea");
  await page.getByLabel("Recipe name").press("Enter");
  expect((await book(page)).recipes).toHaveLength(1);
  await page
    .getByRole("textbox", { name: "Ingredients", exact: true })
    .fill("2 teabags");
  await expect(page.getByLabel("Possible duplicate")).toHaveCount(0);
  await page
    .getByRole("textbox", { name: "Ingredients", exact: true })
    .fill("1 teabag");
  await click(page, "Keep both");
  await page.getByLabel("Minutes").fill("10");
  await click(page, "Save recipe");
  const { recipes } = await book(page);
  expect(recipes).toHaveLength(2);
  expect(recipes[0].id).not.toBe(recipes[1].id);
  expect(recipes.map((r: any) => r.minutes)).toEqual([10, 20]);
});

test("a failed cookbook write leaves a recoverable draft", async ({ page }) => {
  await page.goto("/");
  await click(page, "Add recipe");
  await recipe(page);
  await saved(page);
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "savour.book.v1")
        throw new DOMException("Full", "QuotaExceededError");
      write.call(this, key, value);
    };
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "books")
        throw new DOMException("Full", "QuotaExceededError");
      return put.call(this, value, key);
    };
  });
  await click(page, "Save recipe");
  await expect(page.getByText(/Device storage unavailable/)).toBeVisible();
  await page.reload();
  await shelf(page).getByRole("button").click();
  await expect(page.getByLabel("Recipe name")).toHaveValue("Tea");
  expect((await book(page)).recipes).toHaveLength(0);
  await click(page, "Save recipe");
  await expect(shelf(page)).toHaveCount(0);
  expect((await book(page)).recipes).toHaveLength(1);
});

test("two tabs cannot silently erase each other's drafts", async ({
  page,
  context,
}) => {
  const second = await context.newPage();
  for (const p of [page, second]) {
    await p.goto("/");
    await click(p, "Add recipe");
  }
  await page.getByLabel("Recipe name").pressSequentially("First tea");
  await saved(page);
  await second.getByLabel("Recipe name").fill("Second tea");
  await expect(second.getByRole("dialog").getByRole("alert")).toContainText(
    "only in this tab",
  );
  await click(second, "Discard draft");
  await click(second, "Discard");
  await page.reload();
  await click(page, "Add recipe");
  await expect(page.getByLabel("Recipe name")).toHaveValue("First tea");
});

test("a second import needs confirmation before replacing an unfinished recipe", async ({
  page,
}) => {
  await page.goto("/");
  await click(page, "Add recipe");
  await recipe(page);
  await click(page, "Paste text");
  await page
    .getByLabel("Recipe text")
    .fill("Cocoa\nIngredients\nMilk\nSteps\nHeat.");
  await click(page, "Review recipe");
  await click(page, "Keep editing");
  await expect(page.getByLabel("Recipe name")).toHaveValue("Tea");
  await click(page, "Paste text");
  await click(page, "Review recipe");
  await click(page, "Replace draft");
  await expect(page.getByLabel("Recipe name")).toHaveValue("Cocoa");
  await saved(page);
  await page.reload();
  await shelf(page).getByRole("button").click();
  await expect(page.getByLabel("Recipe name")).toHaveValue("Cocoa");
});

test("a quota error warns before a reload and the draft remains editable", async ({
  page,
}) => {
  await page.route("**/version.json?*", (route) =>
    route.fulfill({ json: { version: "1.0.0", build: "999999" } }),
  );
  await page.goto("/");
  await click(page, "Add recipe");
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "drafts") {
        IDBObjectStore.prototype.put = put;
        throw new DOMException("Full", "QuotaExceededError");
      }
      return put.call(this, value, key);
    };
  });
  await page.getByLabel("Recipe name").fill("Crumpets");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "only in this tab",
  );
  await click(page, "Close");
  await click(page, "Cookbook sync");
  await click(page, "Check for updates");
  await expect(
    page.getByRole("button", { name: "Reload to update" }),
  ).toBeDisabled();
  await click(page, "Close");
  await click(page, "Add recipe");
  await expect(page.getByLabel("Recipe name")).toHaveValue("Crumpets");
  await page.getByLabel("Servings").fill("3");
  await expect(page.getByText("Draft resumed on this device")).toBeVisible();
  await page.reload();
  await click(page, "Add recipe");
  await expect(page.getByLabel("Servings")).toHaveValue("3");
});

test("independent edits survive reload without recreating a deleted recipe", async ({
  page,
}) => {
  await page.goto("/");
  await click(page, "Add recipe");
  await recipe(page, "Tea");
  await click(page, "Save recipe");
  const card = page.locator("article").first().locator(".card");
  await card.click();
  await click(page, "Edit recipe");
  await page.getByLabel("Minutes").fill("45");
  await saved(page);
  await click(page, "Close");
  await click(page, "Add recipe");
  await page.getByLabel("Recipe name").fill("Unfinished cake");
  await saved(page);
  await click(page, "Close");
  await expect(shelf(page).getByRole("button")).toHaveCount(2);
  await page.evaluate(() => {
    const key = "savour.book.v1";
    localStorage.setItem(
      key,
      JSON.stringify({
        ...JSON.parse(localStorage.getItem(key)!),
        recipes: [],
      }),
    );
  });
  await page.reload();
  await shelf(page)
    .getByRole("button", { name: /Recipe edit.*Tea/ })
    .click();
  await expect(page.getByLabel("Minutes")).toHaveValue("45");
  await click(page, "Save recipe");
  await expect(page.getByRole("alert")).toContainText("deleted");
  expect((await book(page)).recipes).toHaveLength(0);
  await click(page, "Save a separate copy");
  await expect(shelf(page).getByRole("button")).toHaveCount(1);
  await expect(shelf(page)).toContainText("Unfinished cake");
  expect((await book(page)).recipes[0].minutes).toBe(45);
});

test("a committed recipe stays saved even when draft cleanup is interrupted", async ({
  page,
}) => {
  await page.goto("/");
  await click(page, "Add recipe");
  await recipe(page);
  await saved(page);
  await page.evaluate(() => {
    const remove = IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.delete = function (key) {
      if (this.name === "drafts")
        throw new DOMException("Interrupted", "AbortError");
      return remove.call(this, key);
    };
  });
  await click(page, "Save recipe");
  await expect(shelf(page).getByRole("alert")).toBeVisible();
  await page.reload();
  await expect(page.locator("article").first()).toContainText("Tea");
  await expect(shelf(page)).toHaveCount(0);
  await click(page, "Add recipe");
  await page.getByLabel("Recipe name").fill("Tea for two");
  await saved(page);
  await page.reload();
  await expect(shelf(page)).toContainText("Tea for two");
  expect((await book(page)).recipes).toHaveLength(1);
});
