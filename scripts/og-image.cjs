// Renders scripts/og-card.html to site/og.png (1200×630), the image shown when the site is shared.
//
// Playwright is not a project dependency (only this script needs it). Install it anywhere, then point NODE_PATH at it:
//   mkdir -p /tmp/pw && (cd /tmp/pw && npm i playwright && npx playwright install --only-shell chromium)
//   NODE_PATH=/tmp/pw/node_modules node scripts/og-image.cjs
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { chromium } = require("playwright");

const root = join(__dirname, "..");
// The font is inlined, so the card renders without a server.
const font = readFileSync(join(root, "site/fonts/JetBrainsMono.woff2")).toString("base64");
const html = readFileSync(join(__dirname, "og-card.html"), "utf8").replace("{{FONT}}", `data:font/woff2;base64,${font}`);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  // Fail loudly if anything spills out of the card (e.g. a longer headline).
  const spill = await page.evaluate(() =>
    [...document.querySelectorAll(".win *")].some((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== "visible") ||
    [...document.querySelectorAll(".win *")].some((el) => el.getBoundingClientRect().right > document.querySelector(".win").getBoundingClientRect().right),
  );
  if (spill) throw new Error("og-card.html: content overflows the card");
  await page.screenshot({ path: join(root, "site/og.png") });
  await browser.close();
  console.log("wrote site/og.png");
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
