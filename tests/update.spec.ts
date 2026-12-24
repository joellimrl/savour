import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const release = JSON.parse(readFileSync("dist/version.json", "utf8"));
const next = { ...release, build: String(parseInt(release.build, 10) + 1) };
const click = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const open = async (page: Page) => {
  await click(page, "Cookbook sync");
  const panel = page.getByRole("region", { name: "App updates" });
  await expect(panel).toContainText("Savour " + release.version);
  await expect(panel).toContainText(
    release.build === "0" ? "Local build" : "Build " + release.build,
  );
  return panel;
};

test("the installed app checks the network, reports offline and can retry", async ({
  page,
  context,
}) => {
  await page.goto("/");
  const panel = await open(page);
  await click(page, "Check for updates");
  await expect(panel).toContainText("You’re up to date.");
  await context.setOffline(true);
  try {
    await click(page, "Check for updates");
    await expect(panel).toContainText("Couldn’t check");
  } finally {
    await context.setOffline(false);
  }
  await click(page, "Check for updates");
  await expect(panel).toContainText("You’re up to date.");
});

test.describe("manual reload", () => {
  test.use({ serviceWorkers: "block" });
  test("bad version metadata doesn't claim success", async ({ page }) => {
    await page.route("**/version.json?*", (r) =>
      r.fulfill({ json: { build: "unexpected" } }),
    );
    await page.goto("/");
    const panel = await open(page);
    await click(page, "Check for updates");
    await expect(panel).toContainText("Couldn’t check");
    await expect(
      page.getByRole("button", { name: "Reload to update" }),
    ).toHaveCount(0);
  });
  test("a new build cannot erase a recipe draft", async ({ page }) => {
    await page.route("**/version.json?*", (r) => r.fulfill({ json: next }));
    await page.goto("/");
    await click(page, "Add recipe");
    await page.getByLabel("Recipe name").fill("Unfinished cake");
    await expect(page.getByText("Draft saved on this device")).toBeVisible();
    await click(page, "Close");
    await open(page);
    await click(page, "Check for updates");
    await Promise.all([
      page.waitForEvent("load"),
      click(page, "Reload to update"),
    ]);
    await page.getByRole("button", { name: /Unfinished cake.*Resume/ }).click();
    await expect(page.getByLabel("Recipe name")).toHaveValue("Unfinished cake");
  });
  test("reload is explicit and preserves the saved cookbook", async ({
    page,
  }) => {
    await page.route("**/version.json?*", (r) => r.fulfill({ json: next }));
    await page.goto("/");
    await click(page, "Add recipe");
    await page.getByLabel("Recipe name").fill("Test cake");
    await page.getByLabel("Ingredients", { exact: true }).fill("1 egg");
    await page.getByLabel("Steps", { exact: true }).fill("Mix.");
    await click(page, "Save recipe");
    await expect(
      page.getByText("Test cake", { exact: true }).first(),
    ).toBeVisible();
    const panel = await open(page);
    await click(page, "Check for updates");
    await expect(panel).toContainText("Build " + next.build + " is ready.");
    await Promise.all([
      page.waitForEvent("load"),
      click(page, "Reload to update"),
    ]);
    await expect(
      page.getByText("Test cake", { exact: true }).first(),
    ).toBeVisible();
    await expect(panel).toHaveCount(0);
  });
});
