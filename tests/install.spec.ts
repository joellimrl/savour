import { test, expect, type Page } from "@playwright/test";

const install = (page: Page) =>
  page.getByRole("button", { name: "Install Savour", exact: true });
async function offer(page: Page, outcome: "accepted" | "dismissed" | "error") {
  return page.evaluate((result) => {
    const event = Object.assign(
      new Event("beforeinstallprompt", { cancelable: true }),
      {
        prompt: async () => {
          document.body.dataset.prompts = String(
            Number(document.body.dataset.prompts ?? 0) + 1,
          );
          if (result === "error") throw new Error("Unavailable");
          return { outcome: result };
        },
        userChoice: Promise.resolve({ outcome: result }),
      },
    );
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }, outcome);
}
test("shows device instructions when the browser has no install prompt", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(install(page)).toBeVisible({ timeout: 1800 });
  await install(page).click();
  const help = page.getByRole("dialog");
  await expect(help).toHaveAccessibleName("Install Savour");
  if (info.project.name === "iphone") {
    await expect(help).toContainText("Share");
    await expect(help).toContainText("Open as Web App");
    await expect(help).toContainText("Add to Home Screen");
  } else if (info.project.name === "android") {
    await expect(help).toContainText("Chrome");
    await expect(help).toContainText("Add to Home screen");
  } else await expect(help).toContainText("address bar");
  await help.getByRole("button", { name: "Close" }).click();
  await expect(help).toHaveCount(0);
});
test("waits for a tap, uses each offer once and hides after acceptance", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Meal plan", exact: true }).click();
  expect(await offer(page, "dismissed")).toBe(true);
  await page.getByRole("button", { name: "Recipes", exact: true }).click();
  await expect(page.locator("body")).not.toHaveAttribute("data-prompts", "1");
  await install(page).click();
  await expect(page.locator("body")).toHaveAttribute("data-prompts", "1");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await install(page).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-prompts", "1");
  await page.getByRole("button", { name: "Close" }).click();
  await offer(page, "accepted");
  await install(page).click();
  await expect(page.locator("body")).toHaveAttribute("data-prompts", "2");
  await expect(install(page)).toHaveCount(0);
});
test("a failed prompt offers help and an external install closes it", async ({
  page,
}) => {
  await page.goto("/");
  await expect(install(page)).toBeVisible({ timeout: 1800 });
  await offer(page, "error");
  await install(page).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(install(page)).toHaveCount(0);
});
test("standalone app has no install control", async ({ page }, info) => {
  await page.addInitScript((ios) => {
    if (ios) Object.defineProperty(navigator, "standalone", { value: true });
    else {
      const match = window.matchMedia.bind(window);
      window.matchMedia = (query) =>
        match(query.includes("display-mode: standalone") ? "all" : query);
    }
  }, info.project.name === "iphone");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "My recipes" })).toBeVisible();
  await expect(install(page)).toHaveCount(0);
});

test("an offer arriving while help is open still needs a tap", async ({
  page,
}) => {
  await page.goto("/");
  await install(page).click();
  const help = page.getByRole("dialog");
  await expect(help).toBeVisible();
  await offer(page, "accepted");
  const confirm = help.getByRole("button", { name: "Install now" });
  await expect(confirm).toBeVisible();
  await expect(page.locator("body")).not.toHaveAttribute("data-prompts", "1");
  await confirm.click();
  await expect(help).toHaveCount(0);
  await expect(page.locator("body")).toHaveAttribute("data-prompts", "1");
  await expect(install(page)).toHaveCount(0);
});
