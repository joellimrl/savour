import { test, expect } from "@playwright/test";
test("manual photos survive reload, stay editable, and are included in backups", async ({
  page,
}) => {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/");
  await click("Add recipe");
  await page.getByLabel("Add photo").setInputFiles("public/food/pizza.webp");
  await expect(page.getByAltText("Recipe preview")).toBeVisible();
  await page.getByLabel("Recipe name").fill("Pizza rolls");
  await page.getByLabel("Author", { exact: true }).fill("Jo");
  await page
    .getByRole("textbox", { name: "Ingredients", exact: true })
    .fill("2 rolls");
  await page.getByRole("textbox", { name: "Steps", exact: true }).fill("Bake.");
  await click("Save recipe");
  await page.reload();
  const recipe = page.locator("article").filter({ hasText: "Pizza rolls" });
  await expect(recipe.locator("img")).toHaveAttribute(
    "src",
    /^data:image\/jpeg;base64,/,
  );
  const original = await recipe.locator("img").getAttribute("src");
  await click("Cookbook sync");
  await page.getByText("Backup and restore").click();
  const downloading = page.waitForEvent("download");
  await click("Export cookbook");
  const stream = await (await downloading).createReadStream();
  let json = "";
  stream.setEncoding("utf8");
  for await (const chunk of stream) json += chunk;
  const backup = JSON.parse(json);
  expect(backup.book.recipes[0].photo).toBe(original);
  expect(backup.book.recipes[0].author).toBe("Jo");
  expect(Object.keys(backup).sort()).toEqual(["book", "version"]);
  await click("Close");
  await recipe.locator(".card").click();
  await click("Edit recipe");
  await click("Remove photo");
  await click("Save recipe");
  await expect(recipe.locator("img")).toHaveCount(0);
  await click("Cookbook sync");
  await page.getByText("Backup and restore").click();
  await page.getByLabel("Choose backup").setInputFiles({
    name: "savour.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        book: { recipes: [], meals: [], groceries: [], favourites: [] },
      }),
    ),
  });
  await expect(page.getByText(/Restoring replaces/)).toBeVisible();
  await click("Restore cookbook");
  await click("Preview previous cookbook");
  await expect(page.getByText(/1 recipe ·/)).toBeVisible();
  await click("Restore cookbook");
  await click("Close");
  await expect(recipe).toBeVisible();
  await expect(recipe).toContainText("By Jo");
  await click("Add recipe");
  await expect(page.getByLabel("Author", { exact: true })).toHaveValue("Jo");
});
test("invalid local data is preserved instead of being overwritten with samples", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "My recipes" })).toBeVisible();
  await page.evaluate(() => localStorage.setItem("savour.book.v1", "{broken"));
  await page.reload();
  await expect(page.getByText("Cookbook unavailable")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("savour.book.v1")),
  ).toBe("{broken");
});
test("offline import uses the glossary and resumes corrected lines when the editor closes", async ({
  page,
}) => {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.addInitScript(() =>
    Object.defineProperty(window, "Translator", {
      value: undefined,
      configurable: true,
    }),
  );
  await page.goto("/");
  await click("Add recipe");
  await click("Paste text");
  await page
    .getByLabel("Recipe text")
    .fill(
      "麵包\n材料：麵粉250克，鹽2克\n步驟：攪拌均勻。冷藏30分鐘。取出後揉麵",
    );
  await click("Review recipe");
  await expect(page.getByLabel("English ingredient 1")).toHaveValue(
    "250 g flour",
  );
  await expect(page.getByLabel("English step 2")).toHaveValue(
    "Chill for 30 minutes.",
  );
  await click("Review 1 line");
  await expect(page.getByLabel("English step 3")).toBeFocused();
  await page.getByLabel("English step 3").fill("Remove and knead.");
  await page.getByLabel("Servings").fill("4");
  await page.getByLabel("Author", { exact: true }).fill("Mel");
  await page.getByLabel("Use for new recipes on this device").uncheck();
  await click("Close");
  await click("Add recipe");
  await expect(page.getByLabel("English step 3")).toHaveValue(
    "Remove and knead.",
  );
  await expect(page.getByLabel("Servings")).toHaveValue("4");
  await expect(page.getByLabel("Author", { exact: true })).toHaveValue("Mel");
  await click("Save recipe");
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("savour.book.v1")!).recipes[0],
  );
  expect(saved.title).toBe("麵包");
  expect(saved.author).toBe("Mel");
  expect(saved.english.title).toBe("Bread");
  expect(saved.ingredients[0]).toBe("麵粉250克");
  expect(saved.english.ingredients[0]).toBe("250 g flour");
  await click("Add recipe");
  await expect(page.getByLabel("Recipe name")).toHaveValue("");
  await expect(page.getByLabel("Author", { exact: true })).toHaveValue("");
});
