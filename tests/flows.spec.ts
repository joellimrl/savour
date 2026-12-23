import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { test, expect } from "@playwright/test";
test("find, favourite, scale, plan, shop and reload", async ({ page }) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(page.locator("article")).toHaveCount(12);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("searchbox").fill("farfalle");
  await expect(page.locator("article")).toHaveCount(1);
  await button("Favourite Basil Pesto Farfalle").click();
  await button("Favourites").click();
  await page.getByText("Basil Pesto Farfalle").first().click();
  await button("Increase servings").click();
  await expect(page.getByText("270 g farfalle")).toBeVisible();
  await button("Add to meal plan").click();
  await button("Save meal").click();
  await button("Meal plan").click();
  await expect(page.getByText("Basil Pesto Farfalle")).toBeVisible();
  await button("Add to shopping list").click();
  await button("Shopping list").click();
  await page.getByText("270 g farfalle").click();
  await page.reload();
  await button("Shopping list").click();
  await expect(
    page.getByRole("checkbox", { name: "270 g farfalle" }),
  ).toBeChecked();
  await button("Recipes").click();
  await button("Favourites").click();
  await expect(page.getByText("Basil Pesto Farfalle")).toBeVisible();
});
test("clear all confirms mixed shopping items and preserves the meal plan", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.getByText("Basil Pesto Farfalle").first().click();
  await button("Add to meal plan").click();
  await button("Save meal").click();
  await button("Shopping list").click();
  await expect(button("Clear all")).toHaveCount(0);
  for (const item of ["Milk", "Eggs"]) {
    await page.getByLabel("New item").fill(item);
    await button("Add").click();
  }
  await button("Clear all").click();
  await button("Cancel").click();
  await page.getByRole("checkbox", { name: "Milk" }).check();
  await expect(button("Clear bought")).toBeVisible();
  await button("Clear all").click();
  const dialog = page.getByRole("dialog", { name: "Clear shopping list?" });
  await expect(dialog).toContainText("all 2 items");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Milk" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Eggs" })).not.toBeChecked();
  await button("Clear all").click();
  await dialog.getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByText("Your list is empty")).toBeVisible();
  await page.reload();
  await button("Shopping list").click();
  await expect(page.getByText("Your list is empty")).toBeVisible();
  await button("Meal plan").click();
  await expect(page.getByText("Basil Pesto Farfalle")).toBeVisible();
});
test("paste, save, cook and delete a recipe", async ({ page }) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Add recipe").click();
  await button("Paste text").click();
  await page
    .getByRole("textbox", { name: "Recipe text" })
    .fill(
      "Kaya Toast\nIngredients\n2 slices bread\n1 tbsp kaya\nSteps\nToast the bread.\nSpread kaya.",
    );
  await button("Review recipe").click();
  await button("Save recipe").click();
  await page.reload();
  await page.getByText("Kaya Toast").first().click();
  await button("Start cooking").click();
  await button("Next step").click();
  await expect(page.getByText("Spread kaya.")).toBeVisible();
  await button("Finish cooking").click();
  await button("Delete recipe").click();
  await button("Confirm delete").click();
  await expect(page.getByText("Kaya Toast")).toHaveCount(0);
});
test("cached cookbook opens offline", async ({ page }) => {
  // Stop a private copy of the origin. WebKit's emulated offline mode can
  // fail the navigation before dispatching a service worker fetch.
  const types: Record<string, string> = {
    ".js": "text/javascript",
    ".css": "text/css",
    ".html": "text/html",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".webmanifest": "application/manifest+json",
  };
  const server = createServer(async (req, res) => {
    const path = new URL(req.url!, "http://localhost").pathname;
    const file = path === "/" ? "/index.html" : path;
    try {
      const data = await readFile("dist" + file);
      res
        .writeHead(200, {
          "Content-Type": types[extname(file)] || "application/octet-stream",
          "Cache-Control": "no-store",
        })
        .end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("No server port");
  try {
    await page.goto("http://127.0.0.1:" + address.port + "/");
    await page.waitForFunction(
      () => navigator.serviceWorker.controller?.state === "activated",
    );
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  const response = await page.reload();
  expect(response?.fromServiceWorker()).toBe(true);
  await expect(page.locator("article")).toHaveCount(12);
  await expect
    .poll(() =>
      page
        .locator("article img")
        .first()
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
});
test("filter and sort the cookbook", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Lunch", exact: true }).click();
  await expect(page.locator("article")).toHaveCount(4);
  await page.getByLabel("Sort recipes").selectOption("Quickest first");
  await expect(page.locator("article").first()).toContainText(
    "Rainbow Chickpea Salad",
  );
});

test("compact list keeps the layout choice and recipe controls", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await button("List view").click({ timeout: 1800 });
  await expect(page.locator("article img, article .placeholder")).toHaveCount(
    0,
  );
  await expect(page.locator("article")).toHaveCount(12);
  expect(
    (await page.locator("article").first().boundingBox())!.height,
  ).toBeLessThan(105);
  await button("Favourite Basil Pesto Farfalle").click();
  await page.reload();
  await expect(button("Grid view")).toBeVisible();
  await expect(page.locator("article .photo")).toHaveCount(0);
  await page.getByRole("searchbox").fill("farfalle");
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByText("Basil Pesto Farfalle").first().click();
  await button("Close").click();
  await button("Grid view").click();
  await expect(page.locator("article img")).toHaveCount(1);
});
test("save English by hand without pairing, validate alignment and keep the original", async ({
  page,
}) => {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 2500 });
  await page.goto("/");
  await click("Add recipe");
  await click("Paste text");
  await page
    .getByLabel("Recipe text")
    .fill("面包\nIngredients\n250 克面粉\nSteps\n搅拌均匀");
  await page.getByLabel("Translate Chinese during import").uncheck();
  await click("Review recipe");
  await click("Save recipe");
  await page.getByText("面包").first().click();
  await click("Add English");
  await page.getByLabel("English title").fill("Bread");
  await page.getByLabel("English ingredient 1").fill("250 g flour\nwater");
  await page.getByLabel("English step 1").fill("Stir well.");
  await click("Save English");
  await expect(page.getByRole("alert")).toContainText("line");
  await page.getByLabel("English ingredient 1").fill("250 g flour");
  await click("Save English");
  await click("Close");
  await page.reload();
  await page.getByText("Bread", { exact: true }).first().click();
  await click("Original");
  await expect(page.getByText("搅拌均匀")).toBeVisible();
});
test("on-device translation during paste keeps good lines and retries only missing rows", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let attempt = 0;
    Object.defineProperty(window, "Translator", {
      configurable: true,
      value: {
        availability: async () => "downloadable",
        create: async () => {
          attempt++;
          return {
            destroy() {},
            translate: async (line: string) =>
              line === "面包"
                ? "Bread"
                : line === "搅拌均匀"
                  ? "Stir well."
                  : attempt === 1
                    ? "50 g flour"
                    : "250 g flour",
          };
        },
      },
    });
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 2500 });
  await page.goto("/");
  await click("Add recipe");
  await click("Paste text");
  await page
    .getByLabel("Recipe text")
    .fill("面包\nIngredients\n250 克面粉\nSteps\n搅拌均匀");
  await click("Review recipe");
  await expect(page.getByLabel("English title")).toHaveValue("Bread");
  await expect(page.getByRole("alert")).toContainText("numbers");
  await page.getByLabel("English title").fill("My loaf");
  await click("Translate on device");
  await expect(page.getByLabel("English ingredient 1")).toHaveValue(
    "250 g flour",
  );
  await click("Save recipe");
  await expect(page.getByText("My loaf", { exact: true })).toBeVisible();
});

test("FairPrice opens only by choice, remembers product picks and leaves purchased items out", async ({
  page,
}) => {
  const calls: string[] = [];
  await page.route("https://www.fairprice.com.sg/**", (route) => {
    calls.push(route.request().url());
    return route.abort();
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 3000 });
  await page.goto("/");
  await click("Shopping list");
  for (const value of ["300 克高筋粉", "2 eggs", "1 mystery item"]) {
    await page.getByLabel("New item").fill(value);
    await click("Add");
  }
  await page.getByText("2 eggs", { exact: true }).click();
  await click("Shop at FairPrice");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("2 eggs", { exact: true })).toHaveCount(0);
  await expect(
    dialog.getByRole("link", { name: /bread flour/i }),
  ).toHaveAttribute(
    "href",
    "https://www.fairprice.com.sg/search?query=bread+flour",
  );
  await expect(dialog.locator('[data-ingredient="basket"]')).toHaveCount(1);
  await click("Edit match for 300 克高筋粉");
  const product = dialog.getByLabel("FairPrice product link");
  await product.fill("https://example.com/product/flour");
  await click("Save match");
  await expect(dialog.getByRole("alert")).toContainText("FairPrice");
  const url =
    "https://www.fairprice.com.sg/product/fairprice-bread-flour-1kg-13185111";
  await product.fill(url + "?sample=1");
  await click("Save match");
  await expect(
    dialog.getByRole("link", { name: /bread flour/i }),
  ).toHaveAttribute("href", url);
  await click("Edit match for 1 mystery item");
  await dialog.getByLabel("Search term").fill("star anise");
  await click("Save match");
  await click("Close");
  await page.reload();
  await click("Shopping list");
  await page.getByLabel("New item").fill("200 克高筋粉");
  await click("Add");
  await click("Shop at FairPrice");
  await expect(
    dialog.getByRole("link", { name: /bread flour/i }),
  ).toHaveAttribute("href", url);
  await expect(
    dialog.getByRole("link", { name: /star anise/i }),
  ).toHaveAttribute(
    "href",
    "https://www.fairprice.com.sg/search?query=star+anise",
  );
  await click("Edit match for 500 克高筋粉");
  await click("Reset match");
  await expect(
    dialog.getByRole("link", { name: /bread flour/i }),
  ).toHaveAttribute(
    "href",
    "https://www.fairprice.com.sg/search?query=bread+flour",
  );
  expect(calls).toHaveLength(0);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
test("ingredient artwork is available across recipe, cooking and shopping views", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Basil Pesto Farfalle").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator('[data-ingredient="tomato"]')).toHaveCount(1, {
    timeout: 1600,
  });
  await page.getByRole("button", { name: "Start cooking" }).click();
  await dialog.locator("summary").click();
  await expect(dialog.locator('[data-ingredient="tomato"]')).toBeVisible();
  await page.getByRole("button", { name: "Recipe", exact: true }).click();
  await page.getByRole("button", { name: "Add to shopping list" }).click();
  await page
    .getByRole("button", { name: "Shopping list", exact: true })
    .click();
  await expect(page.locator('.item [data-ingredient="tomato"]')).toBeVisible();
});
test("copy list falls back to selectable text if the browser blocks clipboard access", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("denied")) },
      configurable: true,
    });
  });
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Shopping list");
  for (const value of ["250 g flour", "Salt", "2 eggs"]) {
    await page.getByLabel("New item").fill(value);
    await click("Add");
  }
  await page.getByRole("checkbox", { name: "Salt", exact: true }).check();
  await click("Shop at FairPrice");
  await click("Copy list");
  await expect(page.getByLabel("Copy these items")).toHaveValue(
    "250 g flour\n2 eggs",
  );
});
