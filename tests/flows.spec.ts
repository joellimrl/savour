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
