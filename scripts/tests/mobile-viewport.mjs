import { chromium } from "playwright";

const baseUrl = process.env.MOBILE_QA_BASE_URL || "http://127.0.0.1:3000";
const email = process.env.MOBILE_QA_EMAIL;
const password = process.env.MOBILE_QA_PASSWORD;
if (!email || !password) throw new Error("Set MOBILE_QA_EMAIL and MOBILE_QA_PASSWORD for the isolated test account.");

const routes = [
  "/dashboard", "/sales", "/sales/new", "/purchases", "/purchases/new",
  "/customers", "/customers/new", "/suppliers", "/suppliers/new", "/inventory", "/inventory/new",
  "/invoices", "/invoices/new", "/payments", "/payments/new", "/proforma", "/proforma/new",
  "/quotations", "/quotations/new", "/returns", "/returns/new", "/challans", "/challans/new",
  "/attendance", "/employees", "/employees/new", "/finance", "/reports", "/ai", "/imports",
  "/integrations/ledger", "/manufacturing", "/manufacturing/bom", "/manufacturing/bom/new",
  "/manufacturing/production-orders", "/manufacturing/production-orders/new", "/golden-grain",
  "/golden-grain/purchase", "/golden-grain/sale", "/leads", "/leads/new", "/leads/pipeline",
  "/settings", "/profile", "/search",
];
const widths = [320, 360, 390, 768, 1024];
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 320, height: 800 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(`${page.url()}: ${error.message}`));

try {
  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20_000 });

  const failures = [];
  const details = new Map();
  for (const width of widths) {
    await page.setViewportSize({ width, height: width <= 390 ? 800 : 900 });
    for (const route of routes) {
      const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 20_000 });
      await page.locator("main").waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
      await page.waitForTimeout(80);
      const result = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        title: document.querySelector("main h1")?.textContent?.trim() || document.title,
      }));
      if (!response || response.status() >= 400) failures.push({ width, route, type: "http", status: response?.status() });
      if (result.documentWidth > width + 1 || result.bodyWidth > width + 1) failures.push({ width, route, type: "horizontal-overflow", ...result });
      details.set(route, { ...(details.get(route) || {}), [width]: result.title });

      if (route === "/sales" && width === 390) {
        const href = await page.locator('a[href^="/sales/"]').evaluateAll((links) => links.map((link) => link.getAttribute("href")).find((value) => value && value !== "/sales/new"));
        if (href) details.set("__sale_detail", { href });
      }
      if (route === "/purchases" && width === 390) {
        const href = await page.locator('a[href^="/purchases/"]').evaluateAll((links) => links.map((link) => link.getAttribute("href")).find((value) => value && value !== "/purchases/new"));
        if (href) details.set("__purchase_detail", { href });
      }
      const detailPatterns = {
        "/invoices": "^/invoices/(?!new$)[^/]+$",
        "/customers": "^/customers/[^/]+/edit$",
        "/suppliers": "^/suppliers/[^/]+/edit$",
        "/employees": "^/employees/[^/]+/edit$",
        "/leads": "^/leads/(?!new$|pipeline$)[^/]+$",
      };
      if (width === 390 && detailPatterns[route]) {
        const href = await page.locator("main a[href]").evaluateAll((links, pattern) => links.map((link) => link.getAttribute("href")).find((value) => value && new RegExp(pattern).test(value)), detailPatterns[route]);
        if (href) details.set(`__${route.slice(1)}_detail`, { href });
      }
    }
  }

  const interactions = [];
  const orderItemChecks = [];
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${baseUrl}/sales/new`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Add First Item" }).click();
    const orderRegion = page.locator('[aria-label^="Editable order items"]');
    const orderEditor = await orderRegion.evaluate((element) => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth }));
    const mobileOrderFieldsVisible = await Promise.all([
      page.getByLabel("Product", { exact: true }).isVisible(),
      page.getByLabel("Quantity", { exact: true }).isVisible(),
      page.getByLabel("Price / unit", { exact: true }).isVisible(),
      page.getByText("Line amount", { exact: true }).isVisible(),
      page.getByRole("button", { name: "Remove item 1" }).isVisible(),
    ]).then((states) => states.every(Boolean));
    const screenWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
    if (!(await page.getByRole("button", { name: "Add Item" }).isVisible()) || orderEditor.scrollWidth > orderEditor.clientWidth + 1 || !mobileOrderFieldsVisible || screenWidth.scroll > width + 1) failures.push({ width, route: "/sales/new", type: "order-editor-interaction", orderEditor, mobileOrderFieldsVisible, screenWidth });
    orderItemChecks.push({ width, allDetailsVisible: mobileOrderFieldsVisible, editor: orderEditor, screenWidth });
  }
  interactions.push({ route: "/sales/new", itemAdded: true, phoneWidthChecks: orderItemChecks });

  await page.goto(`${baseUrl}/purchases/new`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Quantity *").fill("2");
  await page.getByLabel("Price / unit *").fill("500");
  await page.getByLabel("GST rate *").selectOption({ label: "GST@5%" });
  await page.getByText("Tax + cess", { exact: true }).waitFor({ state: "visible" });
  const calculated = await page.locator("main").innerText();
  if (!calculated.includes("₹1,000") || !calculated.includes("₹50")) failures.push({ width: 390, route: "/purchases/new", type: "mobile-bill-calculation" });
  await page.getByRole("button", { name: "Add line" }).click();
  if (!(await page.getByLabel("Item 2 *").isVisible())) failures.push({ width: 390, route: "/purchases/new", type: "mobile-bill-add-line" });
  interactions.push({ route: "/purchases/new", quantity: 2, price: 500, gst: "GST@5%", calculatedCorrectly: calculated.includes("₹1,000") && calculated.includes("₹50"), addedSecondLine: true });

  await page.goto(`${baseUrl}/leads/pipeline`, { waitUntil: "domcontentloaded" });
  const stageSelect = page.getByLabel("Move Mobile QA Lead to stage");
  if (await stageSelect.count()) {
    const initialStage = await stageSelect.inputValue();
    const targetStage = initialStage === "Won" ? "New" : "Won";
    await stageSelect.selectOption(targetStage);
    await page.waitForFunction((target) => {
      const control = document.querySelector('select[aria-label="Move Mobile QA Lead to stage"]');
      return control?.value === target && !control.disabled;
    }, targetStage, { timeout: 5_000 }).catch(() => {});
    const stage = await page.getByLabel("Move Mobile QA Lead to stage").inputValue();
    await page.goto(`${baseUrl}/leads/pipeline`, { waitUntil: "domcontentloaded" });
    const persistedStage = await page.getByLabel("Move Mobile QA Lead to stage").inputValue();
    if (stage !== targetStage || persistedStage !== targetStage) failures.push({ width: 390, route: "/leads/pipeline", type: "touch-stage-change", stage, persistedStage, targetStage });
    interactions.push({ route: "/leads/pipeline", touchStageChange: stage, persistedStage });
  } else {
    failures.push({ width: 390, route: "/leads/pipeline", type: "touch-stage-control-missing" });
  }

  await page.goto(`${baseUrl}/sales`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Import Excel \/ PDF/ }).click();
  const importDialog = page.getByRole("dialog");
  const importOpened = await importDialog.isVisible().catch(() => false);
  const importFullScreen = importOpened && await importDialog.evaluate((element) => element.getBoundingClientRect().width >= innerWidth - 1);
  await page.keyboard.press("Escape");
  const importClosed = !(await importDialog.isVisible().catch(() => false));
  if (!importOpened || !importFullScreen || !importClosed) failures.push({ width: 390, route: "/imports", type: "mobile-import-dialog", importOpened, importFullScreen, importClosed });
  interactions.push({ route: "/imports", importOpened, importFullScreen, importClosed });

  await page.getByRole("button", { name: "Account menu" }).click();
  const installAction = page.getByRole("button", { name: /Add SuperGate to home screen|Install SuperGate app/ });
  const installVisible = await installAction.isVisible().catch(() => false);
  if (installVisible) await installAction.click();
  const installHelp = await page.getByRole("status").isVisible().catch(() => false);
  if (!installVisible || !installHelp) failures.push({ width: 390, route: "/dashboard", type: "pwa-install-guidance", installVisible, installHelp });
  interactions.push({ route: "/dashboard", installVisible, installHelp });

  const menuChecks = [];
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${baseUrl}/dashboard`, { waitUntil: "domcontentloaded" });
    const menuButton = page.getByRole("button", { name: "Open menu" });
    if (await menuButton.isVisible().catch(() => false)) {
      await menuButton.click();
      const drawer = page.locator('aside[role="dialog"][aria-modal="true"]');
      const opened = await drawer.isVisible().catch(() => false);
      const focusInside = await drawer.evaluate((node) => node.contains(document.activeElement)).catch(() => false);
      const locked = await page.evaluate(() => document.body.style.overflow === "hidden");
      await page.keyboard.press("Escape");
      const closed = (await drawer.count()) === 0;
      menuChecks.push({ width, opened, focusInside, locked, closed });
      if (!opened || !focusInside || !locked || !closed) failures.push({ width, route: "/dashboard", type: "mobile-menu", opened, focusInside, locked, closed });
    }
  }

  for (const [key, value] of details) {
    if (!key.startsWith("__")) continue;
    const href = value.href;
    for (const width of [320, 390, 768, 1024]) {
      await page.setViewportSize({ width, height: 850 });
      const response = await page.goto(`${baseUrl}${href}`, { waitUntil: "domcontentloaded", timeout: 20_000 });
      const result = await page.evaluate(() => ({ documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth }));
      if (!response || response.status() >= 400) failures.push({ width, route: href, type: "detail-http", status: response?.status() });
      if (result.documentWidth > width + 1 || result.bodyWidth > width + 1) failures.push({ width, route: href, type: "detail-overflow", ...result });
    }
  }

  const manifest = await page.request.get(`${baseUrl}/manifest.webmanifest`);
  const manifestBody = await manifest.json();
  const icons = await Promise.all((manifestBody.icons || []).map(async (icon) => (await page.request.get(`${baseUrl}${icon.src}`)).status()));
  if (!manifest.ok() || manifestBody.display !== "standalone" || icons.some((status) => status !== 200)) failures.push({ type: "pwa-manifest", status: manifest.status(), display: manifestBody.display, icons });

  console.log(JSON.stringify({ routesChecked: routes.length, widths, interactions, menuChecks, detailRoutes: Object.fromEntries([...details].filter(([k]) => k.startsWith("__"))), manifest: { status: manifest.status(), display: manifestBody.display, icons }, pageErrors, failures }, null, 2));
  if (failures.length || pageErrors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
