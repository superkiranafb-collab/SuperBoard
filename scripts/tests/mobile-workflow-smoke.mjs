import { chromium } from "playwright";

const baseUrl = process.env.MOBILE_QA_BASE_URL || "http://127.0.0.1:3000";
const email = process.env.MOBILE_QA_EMAIL;
const password = process.env.MOBILE_QA_PASSWORD;
if (!email || !password) throw new Error("Set MOBILE_QA_EMAIL and MOBILE_QA_PASSWORD for the isolated test account.");
if (process.env.MOBILE_QA_ALLOW_MUTATIONS !== "1") throw new Error("This script creates test sales and purchases. Set MOBILE_QA_ALLOW_MUTATIONS=1 only for an isolated database.");
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(new URL(baseUrl).origin)) throw new Error("Refusing to create records outside a local test server.");

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

async function assertNoDocumentOverflow(route) {
  const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
  if (dimensions.page > dimensions.viewport + 1) throw new Error(`${route} overflows horizontally: ${JSON.stringify(dimensions)}`);
  return dimensions;
}

try {
  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });

  await page.goto(`${baseUrl}/sales/new`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Customer *").selectOption({ label: "Shree Traders" });
  await page.getByRole("button", { name: "Add First Item" }).click();
  const orderItems = page.locator('[aria-label^="Editable order items"]');
  const productSelect = orderItems.locator("select").first();
  const productValue = await productSelect.locator("option").evaluateAll((options) => options.find((option) => option.textContent.includes("Wireless Mouse Pro"))?.value);
  if (!productValue) throw new Error("Seeded product not found in mobile order editor.");
  await productSelect.selectOption(productValue);
  const numericFields = orderItems.locator('input[type="number"]');
  await numericFields.nth(0).fill("2");
  await numericFields.nth(1).fill("500");
  await page.getByLabel("Payment Method").selectOption("Cash");
  await page.getByLabel("Received amount (₹)").fill("0");
  await page.getByLabel("Tax % (GST) — confirm product master rate").fill("18");
  await assertNoDocumentOverflow("/sales/new");
  await page.getByRole("button", { name: "Create Order" }).click();
  await page.waitForFunction(() => location.pathname.startsWith("/sales/") && !location.pathname.endsWith("/new"), null, { timeout: 20_000 });
  const salePath = new URL(page.url()).pathname;

  await page.goto(`${baseUrl}/purchases/new`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Supplier *").selectOption({ label: "TechSource Imports" });
  await page.getByLabel("Bill Number").fill(`MOBILE-QA-${Date.now()}`);
  await page.getByLabel("Quantity *").fill("2");
  await page.getByLabel("Price / unit *").fill("500");
  await page.getByLabel("GST rate *").selectOption({ label: "GST@18%" });
  await assertNoDocumentOverflow("/purchases/new");
  await page.getByRole("button", { name: "Save Purchase" }).click();
  await page.waitForFunction(() => location.pathname.startsWith("/purchases/") && !location.pathname.endsWith("/new"), null, { timeout: 20_000 });
  const purchasePath = new URL(page.url()).pathname;

  const details = [];
  for (const width of [320, 360, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 850 });
    for (const path of [salePath, purchasePath]) {
      await page.goto(`${baseUrl}${path}`, { waitUntil: "domcontentloaded", timeout: 20_000 });
      const dimensions = await assertNoDocumentOverflow(path);
      const tableScroll = await page.evaluate(() => {
        const regions = [...document.querySelectorAll('[role="group"][aria-label="Scrollable data table"]')];
        return regions.map((region) => {
          const maxScroll = Math.max(0, region.scrollWidth - region.clientWidth);
          if (maxScroll > 0) region.scrollLeft = maxScroll;
          return { viewport: region.clientWidth, content: region.scrollWidth, canScroll: maxScroll === 0 || region.scrollLeft > 0 };
        });
      });
      if (tableScroll.some((region) => !region.canScroll)) throw new Error(`${path} has an unusable horizontal data table on ${width}px viewport.`);
      details.push({ width, path, ...dimensions, tableScroll });
    }
  }

  if (errors.length) throw new Error(`Browser runtime errors: ${errors.join(" | ")}`);
  console.log(JSON.stringify({ result: "PASS", createdInLocalTestDbOnly: true, salePath, purchasePath, checkedDetails: details, browserErrors: errors }, null, 2));
} finally {
  await browser.close();
}
