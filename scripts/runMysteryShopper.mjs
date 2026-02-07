import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { runJsonPath, screenshotsDir } from "../lib/paths.mjs";
import { readJson, writeJson } from "../lib/io.mjs";
import { computeFriction } from "./friction.mjs";

function nowIso() { return new Date().toISOString(); }

function safeRunId() {
  const runId = process.env.RUN_ID;
  if (!runId) throw new Error("RUN_ID env not set");
  return runId;
}

function targetUrl() {
  return process.env.TARGET_URL || "http://localhost:3000/mock-signup";
}

async function getVisibleTexts(page) {
  // Extract headers/buttons/errors from DOM (no OCR)
  const headers = await page.locator("[data-testid='page-title']").allTextContents().catch(() => []);
  const buttons = await page.locator("button").allTextContents().catch(() => []);
  const errors = await page.locator("[data-testid='error-text']").allTextContents().catch(() => []);
  return {
    headers: headers.map(s => s.trim()).filter(Boolean),
    buttons: buttons.map(s => s.trim()).filter(Boolean),
    errors: errors.map(s => s.trim()).filter(Boolean),
  };
}

async function logStep({ run, runId, page, action, startedAtMs }) {
  const stepNumber = run.steps.length + 1;
  const screenshotFile = `screenshots/step-${String(stepNumber).padStart(3, "0")}.png`;
  const shotAbs = path.join(process.cwd(), "artifacts", "runs", runId, screenshotFile);
  fs.mkdirSync(path.dirname(shotAbs), { recursive: true });

  const durationMs = Date.now() - startedAtMs;
  await page.screenshot({ path: shotAbs, fullPage: true });

  const visibleTexts = await getVisibleTexts(page);

  const step = {
    stepNumber,
    timestamp: nowIso(),
    pageUrl: page.url(),
    action,
    durationMs,
    screenshot: screenshotFile,
    visibleTexts,
    signals: {
      retries: action?.retries || 0,
      stallDetected: !!action?.stallDetected,
      inputChurn: !!action?.inputChurn,
    }
  };
  run.steps.push(step);
  writeJson(runJsonPath(runId), run);
}

async function waitForProgress(page, { timeoutMs = 6000 } = {}) {
  // crude "stall" detector: wait for network idle OR URL change OR title text change
  const startUrl = page.url();
  const startTitle = await page.locator("[data-testid='page-title']").textContent().catch(() => "");
  let stalled = false;

  try {
    await Promise.race([
      page.waitForLoadState("networkidle", { timeout: timeoutMs }),
      new Promise(async (resolve) => {
        const t0 = Date.now();
        while (Date.now() - t0 < timeoutMs) {
          const u = page.url();
          const t = await page.locator("[data-testid='page-title']").textContent().catch(() => "");
          if (u !== startUrl || t !== startTitle) return resolve(true);
          await new Promise(r => setTimeout(r, 200));
        }
        resolve(false);
      }),
    ]);
  } catch (_) {
    // ignore
  }

  const endUrl = page.url();
  const endTitle = await page.locator("[data-testid='page-title']").textContent().catch(() => "");
  if (endUrl === startUrl && endTitle === startTitle) stalled = true;
  return { stalled, startUrl, endUrl, startTitle, endTitle };
}

async function dynamicCapture({ run, runId, page }) {
  // Guarantees screenshots + a step log; tries to navigate to signup + login surfaces.
  const startUrl = targetUrl();

  // Step 0: pre-capture (always produces a screenshot)
  await logStep({ run, runId, page, startedAtMs: Date.now(), action: { type: "capture", selector: "PRE_NAV_CAPTURE" } });

  // Navigate
  const navErr = await page.goto(startUrl, { waitUntil: "domcontentloaded" }).then(() => null).catch((e) => e);
  if (navErr) {
    run.dynamicNavError = String(navErr?.message || navErr);
    // capture what we have and stop
    await logStep({ run, runId, page, startedAtMs: Date.now(), action: { type: "capture", selector: "NAV_ERROR_CAPTURE" } });
    return;
  }

  await page.waitForTimeout(1200).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
  await logStep({ run, runId, page, startedAtMs: Date.now(), action: { type: "goto", selector: "TARGET_URL", href: startUrl } });

  const signupRegex = /sign\s*up|register|create\s*account|join/i;
  const loginRegex = /log\s*in|sign\s*in|already\s*(have|got)\s*an?\s*account/i;

  const candidates = [
    { label: "LINK_SIGNUP", loc: page.getByRole("link", { name: signupRegex }) },
    { label: "BTN_SIGNUP",  loc: page.getByRole("button", { name: signupRegex }) },
    { label: "LINK_LOGIN",  loc: page.getByRole("link", { name: loginRegex }) },
    { label: "BTN_LOGIN",   loc: page.getByRole("button", { name: loginRegex }) },
  ];

  for (const c of candidates) {
    const count = await c.loc.count().catch(() => 0);
    if (!count) continue;
    const t0 = Date.now();
    // If it's a link, prefer href nav
    const href = await c.loc.first().evaluate((n) => n?.href || n?.getAttribute?.("href") || null).catch(() => null);
    if (href && typeof href === "string" && href.startsWith("http")) {
      await page.goto(href, { waitUntil: "domcontentloaded" }).catch(() => {});
      await page.waitForTimeout(1000).catch(() => {});
      await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
      await logStep({ run, runId, page, startedAtMs: t0, action: { type: "goto", selector: c.label, href } });
    } else {
      await c.loc.first().click({ timeout: 2500 }).catch(() => {});
      await page.waitForTimeout(1000).catch(() => {});
      await logStep({ run, runId, page, startedAtMs: t0, action: { type: "click", selector: c.label } });
    }
  }

  // Try a couple of "Continue/Next" clicks if present (best-effort)
  const nextRegex = /continue|next|proceed|verify/i;
  for (let i = 0; i < 2; i++) {
    const btn = page.getByRole("button", { name: nextRegex });
    const has = await btn.count().catch(() => 0);
    if (!has) break;
    const t0 = Date.now();
    await btn.first().click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(1200).catch(() => {});
    await logStep({ run, runId, page, startedAtMs: t0, action: { type: "click", selector: "BTN_NEXT_DYNAMIC" } });
  }
}

async function main() {
  const runId = safeRunId();
  const runPath = runJsonPath(runId);
  let run = readJson(runPath);
  if (!run) {
    run = { runId, status: "running", startedAt: nowIso(), steps: [], friction: { frictionScore: null, events: [] } };
  }

  const isMock = (targetUrl().includes("/mock-signup") && targetUrl().includes("localhost"));
  run.mode = isMock ? "mock-scripted" : "dynamic-capture";

  const browser = await chromium.launch();
  const telemetry = { consoleErrors: [], failedRequests: [], slowRequests: [] };
  const context = await browser.newContext({
    viewport: { width: 1100, height: 720 },
    locale: "en-US",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      telemetry.consoleErrors.push({ ts: nowIso(), text: msg.text() });
    }
  });

  page.on("requestfailed", (req) => {
    telemetry.failedRequests.push({ ts: nowIso(), url: req.url(), failure: req.failure()?.errorText || "requestfailed" });
  });

  page.on("response", async (res) => {
    try {
      const url = res.url();
      const status = res.status();
      const req = res.request();
      const timing = req.timing?.();
      if (timing && typeof timing.startTime === "number" && typeof timing.responseEnd === "number") {
        const dur = Math.max(0, timing.responseEnd - timing.startTime);
        if (dur > 2000) telemetry.slowRequests.push({ ts: nowIso(), url, status, durationMs: Math.round(dur) });
      }
      if (status >= 500) {
        telemetry.failedRequests.push({ ts: nowIso(), url, failure: `HTTP ${status}` });
      }
    } catch {}
  });

  const tAll = Date.now();
  try {
    await page.goto(targetUrl(), { waitUntil: "domcontentloaded" });

    if (run.mode === "dynamic-capture") {
      await dynamicCapture({ run, runId, page });
    } else {

    // Step 1: attempt proceed (intentionally fails due to weak password)
    {
      const t0 = Date.now();
      await page.getByTestId("email").fill("test@example.com");
      await page.getByTestId("password").fill("pass"); // triggers password error
      await page.getByTestId("btn-proceed").click();
      await page.waitForTimeout(400);
      await logStep({ run, runId, page, startedAtMs: t0, action: { type: "submit", selector: "[data-testid=btn-proceed]" } });
    }

    // Fix password and proceed
    {
      const t0 = Date.now();
      await page.getByTestId("password").fill("pass12345"); // valid
      await page.getByTestId("btn-proceed").click();
      const prog = await waitForProgress(page, { timeoutMs: 6500 });
      await logStep({
        run, runId, page, startedAtMs: t0,
        action: { type: "click", selector: "[data-testid=btn-proceed]", stallDetected: prog.stalled, retries: 0 }
      });
    }

    // Step 2: attempt send OTP with missing country code -> error
    {
      const t0 = Date.now();
      await page.getByTestId("phone").fill("03001234567");
      await page.getByTestId("btn-send-otp").click();
      await page.waitForTimeout(300);
      await logStep({ run, runId, page, startedAtMs: t0, action: { type: "click", selector: "[data-testid=btn-send-otp]" } });
    }

    // Fix phone and send OTP (intentional spinner delay might cause "stall")
    {
      const t0 = Date.now();
      await page.getByTestId("phone").fill("+92 300 1234567");
      await page.getByTestId("btn-send-otp").click();
      const prog = await waitForProgress(page, { timeoutMs: 6500 });
      // if stalled, click once more (retry)
      let retries = 0;
      if (prog.stalled) {
        retries = 1;
        await page.getByTestId("btn-send-otp").click().catch(() => {});
        await page.waitForTimeout(500);
      }
      await logStep({
        run, runId, page, startedAtMs: t0,
        action: { type: "click", selector: "[data-testid=btn-send-otp]", stallDetected: prog.stalled, retries }
      });
    }

    // Step 2: enter wrong OTP then correct OTP
    {
      const t0 = Date.now();
      await page.getByTestId("otp").fill("111");
      await page.getByTestId("btn-continue").click();
      await page.waitForTimeout(300);
      await logStep({ run, runId, page, startedAtMs: t0, action: { type: "click", selector: "[data-testid=btn-continue]" } });
    }

    {
      const t0 = Date.now();
      await page.getByTestId("otp").fill("123456");
      await page.getByTestId("btn-continue").click();
      const prog = await waitForProgress(page, { timeoutMs: 6500 });
      await logStep({
        run, runId, page, startedAtMs: t0,
        action: { type: "click", selector: "[data-testid=btn-continue]", stallDetected: prog.stalled, retries: 0 }
      });
    }

    // Step 3: leave ID empty -> error, then fill it
    {
      const t0 = Date.now();
      await page.getByTestId("first").fill("Sam");
      await page.getByTestId("last").fill("Khan");
      await page.getByTestId("country").selectOption("PK");
      await page.getByTestId("btn-finish").click();
      await page.waitForTimeout(300);
      await logStep({ run, runId, page, startedAtMs: t0, action: { type: "click", selector: "[data-testid=btn-finish]" } });
    }

    {
      const t0 = Date.now();
      // input churn demo: fill then clear then fill
      await page.getByTestId("idNumber").fill("12345");
      await page.getByTestId("idNumber").fill("");
      await page.getByTestId("idNumber").fill("35202-1234567-1");
      await page.getByTestId("btn-finish").click();
      const prog = await waitForProgress(page, { timeoutMs: 6500 });
      await logStep({
        run, runId, page, startedAtMs: t0,
        action: { type: "click", selector: "[data-testid=btn-finish]", inputChurn: true, stallDetected: prog.stalled, retries: 0 }
      });
    }

    }

    // confirm success
    if (run.mode === "mock-scripted") {
      const doneText = await page.locator("text=Signup Complete").first().isVisible().catch(() => false);
      run.success = !!doneText;
    } else {
      run.success = true;
    }
  } catch (e) {
    run.success = false;
    run.error = String(e?.message || e);
  } finally {
    run.endedAt = nowIso();
    run.totalDurationMs = Date.now() - tAll;
    run.status = "complete";

    run.telemetry = telemetry;

    // friction analysis
    const friction = computeFriction(run.steps || [], telemetry);
    run.friction = friction;
    run.topBottleneckStep = friction?.topBottleneckStep || null;

    writeJson(runPath, run);
    await browser.close();
  }
}

main().catch((e) => {
  // CRASH-SAFE: mark run as complete even if an unexpected error occurs
  try {
    const runId = process.env.RUN_ID;
    if (runId) {
      const run = readJson(runJsonPath(runId)) || { runId, startedAt: nowIso(), steps: [] };
      run.status = "complete";
      run.success = false;
      run.error = String(e?.message || e);
      run.endedAt = nowIso();
      writeJson(runJsonPath(runId), run);
    }
  } catch {}

  console.error(e);
  process.exit(1);
});
