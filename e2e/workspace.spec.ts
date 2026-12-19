import { expect, test } from "@playwright/test";

async function waitForSheet(page: import("@playwright/test").Page) {
  await expect(page.locator(".desk")).toBeVisible({ timeout: 45_000 });
  await expect(page.locator(".lot-card:not(.lot-card--skeleton)").first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(250);
}

test.describe("BidCeiling desk", () => {
  test("landing page and navigation render", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("The auction estimate is not a");
    await expect(page.getByRole("link", { name: /Build a bid sheet/i }).first()).toBeVisible();
    await page.getByRole("link", { name: /^Docs$/ }).first().click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("How BidCeiling works");
  });

  test("sample run builds a bid sheet and holds the flood lot", async ({ page }) => {
    await page.goto("/desk?sample=1");
    await waitForSheet(page);
    const health = (await (await page.request.get("/api/health")).json()) as { llmConfigured: boolean };
    const status = await page.locator(".topbar-status").innerText();
    expect(status).toContain(health.llmConfigured ? "Audit clean" : "Standard layout");
    const cards = page.locator(".lot-card:not(.lot-card--skeleton)");
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0)).toContainText("2021 Toyota Camry SE");
    await expect(cards.nth(0)).toContainText("$7,525");
    await expect(cards.nth(1)).toContainText("$6,100");
    await expect(cards.nth(2)).toContainText("NO CEILING");
    await expect(cards.nth(2)).toContainText("WATER");
    // Run sheet totals: 7,525 + 6,100 = 13,625.
    await expect(page.locator(".stat-card").nth(1)).toContainText("$13,625");
    // The flood lot cannot lock.
    await cards.nth(2).getByRole("button", { name: /Underwrite/i }).click();
    await expect(page.locator(".board")).toBeVisible();
    await expect(page.locator(".btn--lock")).toHaveCount(0);
    await expect(page.locator(".actions-note")).toContainText("No ceiling can be locked");
  });

  test("comp exclusion flips the verdict; what-if blocks lock; lock matches server", async ({ page }) => {
    await page.goto("/desk?sample=1");
    await waitForSheet(page);
    await page.locator(".lot-card:not(.lot-card--skeleton)").nth(1).getByRole("button", { name: /Underwrite/i }).click();
    await expect(page.locator(".board")).toBeVisible();
    await expect(page.locator(".board__ceiling")).toContainText("$6,100");
    await expect(page.locator(".stamp--bid").first()).toBeVisible();

    // Exclude the highest in-band ask (21,800) -> ceiling 5,975, verdict PASS.
    const row = page.locator(".comp-section").first().locator("tr", { hasText: "21,800" });
    await row.getByRole("button", { name: /Exclude/i }).click();
    await expect(page.locator(".board__ceiling")).toContainText("$5,975");
    await expect(page.locator(".board__verdict .stamp")).toHaveText("PASS");

    // What-if: move margin up -> lock disabled and watermark visible.
    const margin = page.locator(".assumption-panel input[type=range]").first();
    await margin.focus();
    for (let i = 0; i < 3; i += 1) await margin.press("ArrowRight");
    await expect(page.locator(".whatif-banner")).toBeVisible();
    await expect(page.locator(".btn--lock")).toBeDisabled();
    await expect(page.locator(".whatif-watermark")).toBeVisible();

    // Reset to policy -> lock enabled, ceiling restored.
    await page.getByRole("button", { name: /Reset to policy/i }).click();
    await expect(page.locator(".whatif-banner")).toHaveCount(0);
    await expect(page.locator(".btn--lock")).toBeEnabled();
    await expect(page.locator(".board__ceiling")).toContainText("$5,975");

    // Lock -> server parity -> yard card.
    await page.locator(".btn--lock").click();
    await expect(page.locator(".auction-card-wrap")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(".lock-proof")).toContainText("client = server");
    await expect(page.locator(".phone-card__ceiling")).toContainText("$5,975");
    await expect(page.locator(".phone-card__stop")).toContainText("Next bid over $5,975 is a PASS");

    // Yard board shows the locked ceiling while the run is open.
    await page.getByRole("button", { name: /Yard board/i }).click();
    await expect(page.locator(".yard-board")).toBeVisible();
    await expect(page.locator(".yard-tile")).toContainText("$5,975");
    await page.getByRole("button", { name: /Close board/i }).click();
    await expect(page.locator(".yard-board")).toHaveCount(0);
  });

  test("saved run survives reload and re-locks from the sealed snapshot", async ({ page }) => {
    await page.goto("/desk?sample=1");
    await waitForSheet(page);
    await expect(page.locator(".rail-run")).toHaveCount(1);
    await page.reload();
    await expect(page.locator(".rail-run")).toHaveCount(1);
    await page.locator(".rail-run").first().click();
    await waitForSheet(page);
    await page.locator(".lot-card:not(.lot-card--skeleton)").first().getByRole("button", { name: /Underwrite/i }).click();
    await expect(page.locator(".board__ceiling")).toContainText("$7,525");
    await page.locator(".btn--lock").click();
    await expect(page.locator(".auction-card-wrap")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(".lock-proof")).toContainText("client = server");
  });

  test("mobile desk has no horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/desk?sample=1");
    await waitForSheet(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.locator(".rail.is-open")).toBeVisible();
  });
});
