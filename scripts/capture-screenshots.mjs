import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const base = process.env.CAPTURE_BASE_URL || "http://127.0.0.1:3000";
const exe = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/root/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";
const out = "docs/screenshots";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });

// OG image (1200x630) from the landing hero
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.screenshot({ path: "src/app/opengraph-image.png", fullPage: false });
  await page.close();
}

// Desktop landing & desk
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.screenshot({ path: `${out}/landing.png`, fullPage: false });
  await page.goto(base + "/desk?sample=1", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".lot-card:not(.lot-card--skeleton)", { timeout: 30000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/desk.png`, fullPage: false });

  await page.getByRole("button", { name: /Program/ }).first().click();
  await page.waitForSelector(".drawer");
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${out}/program.png`, fullPage: false });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);

  await page.getByRole("button", { name: /Provenance/ }).first().click();
  await page.waitForSelector(".drawer");
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${out}/provenance.png`, fullPage: false });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);

  // Board: Camry
  await page.getByRole("button", { name: /Underwrite/ }).nth(0).click();
  await page.waitForSelector(".board");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/board.png`, fullPage: false });
  await page.getByRole("button", { name: /Run sheet/ }).first().click();
  await page.waitForSelector(".desk");
  await page.waitForTimeout(350);

  // Yard card: Civic, exclude the highest ask, lock
  await page.getByRole("button", { name: /Underwrite/ }).nth(1).click();
  await page.waitForSelector(".board");
  await page.waitForTimeout(350);
  const row = page.locator(".comp-section").first().locator("tr", { hasText: "21,800" });
  await row.getByRole("button", { name: /Exclude/ }).click();
  await page.waitForTimeout(700);
  await page.locator(".btn--lock").click();
  await page.waitForSelector(".auction-card-wrap", { timeout: 10000 });
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${out}/yard-card.png`, fullPage: false });
  await page.getByRole("button", { name: /Yard board/i }).click();
  await page.waitForSelector(".yard-board");
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${out}/yard-board.png`, fullPage: false });
  await page.close();
}

// Mobile
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(base + "/desk?sample=1", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".lot-card:not(.lot-card--skeleton)", { timeout: 30000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/mobile-desk.png`, fullPage: false });
  await ctx.close();
}

await browser.close();
console.log("screenshots captured");
