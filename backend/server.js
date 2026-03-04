import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { chromium } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenerativeAI } from '@google/generative-ai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import { runUITests } from './tests/ui-testcases.js';
import { runFunctionalTests } from './tests/functional-testcases.js';
import { runLoadTests } from './tests/load-testcases.js';
import { runPerformanceTests } from './tests/performance-testcases.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Shared test-runner: one path for all auth types and all suites
const runTestSuites = async (browser, context, page, url, auth, selectedTypes) => {
  const shouldRunUI = selectedTypes.includes('ui');
  const shouldRunFunc = selectedTypes.includes('functional');
  const shouldRunLoad = selectedTypes.includes('load');
  const shouldRunPerf = selectedTypes.includes('performance');

  const results = {
    summary: { passed: 0, failed: 0, skipped: 0, total: 0, success: true },
    tests: [],
    url,
    timestamp: new Date().toISOString(),
  };

  const mergeResults = (res) => {
    results.tests = [...results.tests, ...(res?.tests || [])];
    results.summary.passed += res?.summary?.passed ?? 0;
    results.summary.failed += res?.summary?.failed ?? 0;
    results.summary.skipped += res?.summary?.skipped ?? 0;
    results.summary.total += res?.summary?.total ?? 0;
  };

  const failResult = () => ({ tests: [], summary: { passed: 0, failed: 1, skipped: 0, total: 1, success: false } });

  if (shouldRunUI) {
    const uiRes = await runUITests(page, url, auth).catch(() => failResult());
    mergeResults(uiRes);
  }
  if (shouldRunFunc) {
    const funcRes = await runFunctionalTests(page, url, auth).catch(() => failResult());
    mergeResults(funcRes);
  }
  if (shouldRunLoad) {
    const loadRes = await runLoadTests(url, auth).catch(() => failResult());
    mergeResults(loadRes);
  }
  if (shouldRunPerf) {
    const perfRes = await runPerformanceTests(url, auth).catch(() => failResult());
    mergeResults(perfRes);
  }

  results.summary.success = results.summary.passed > 0 && results.summary.failed === 0;
  return results;
};

// API route to trigger playwright tests — single flow for all auth types
app.post('/api/test', async (req, res) => {
  const { url, auth, selectedTypes = ['ui'] } = req.body;

  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  try {
    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const parsedUrl = new URL(url);

    // 1) Cookie auth: set on context before any page
    if (auth?.type === 'cookie' && auth.data?.cookieName && auth.data?.cookieValue) {
      await context.addCookies([{
        name: auth.data.cookieName,
        value: auth.data.cookieValue,
        domain: parsedUrl.hostname,
        path: '/',
      }]);
    }

    // 2) Token auth: set headers for all requests from this context
    if (auth?.type === 'token' && auth.data?.token) {
      await context.setExtraHTTPHeaders({
        Authorization: `Bearer ${auth.data.token}`,
      });
      await context.addCookies([{
        name: 'auth_token',
        value: auth.data.token,
        domain: parsedUrl.hostname,
        path: '/',
      }]);
    }

    const page = await context.newPage();

    // 3) Token: inject into page and reload so SPA sees it
    if (auth?.type === 'token' && auth.data?.token) {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await page.evaluate((token) => {
        localStorage.setItem('token', token);
        localStorage.setItem('auth_token', token);
        localStorage.setItem('access_token', token);
      }, auth.data.token);
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    }

    // 4) Credentials: one-time login form fill
    if (auth?.type === 'credentials' && auth.data?.username && auth.data?.password) {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      const userField = await page.$('input[type="email"], input[name*="user"], input[name*="email"]');
      const passField = await page.$('input[type="password"]');
      const submitBtn = await page.$('button[type="submit"], input[type="submit"], form button');
      if (userField && passField && submitBtn) {
        await userField.fill(auth.data.username);
        await passField.fill(auth.data.password);
        await Promise.all([
          page.waitForNavigation({ waitUntil: 'networkidle', timeout: 10000 }).catch(() => {}),
          submitBtn.click(),
        ]);
      }
    }

    // 5) Single runner for all selected suites (UI, functional, load, performance)
    const results = await runTestSuites(browser, context, page, url, auth, selectedTypes);

    await browser.close();
    return res.json(results);
  } catch (error) {
    console.error('Playwright Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to execute tests';
    return res.status(500).json({ error: 'Failed to execute tests', details: message });
  }
});

// API route to generate AI insights (Gemini) server-side
app.post('/api/ai-insights', async (req, res) => {
  const { viewType, results } = req.body;

  if (!viewType || !results || !Array.isArray(results.tests)) {
    return res.status(400).json({ error: 'viewType and results.tests are required' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const visibleTests = results.tests.filter(
      (t) => (t.type || 'ui') === viewType
    );
    const passed = visibleTests.filter((t) => t.status === 'passed').length;
    const failed = visibleTests.filter((t) => t.status === 'failed').length;

    const prompt = `
You are an expert QA and Performance Engineer. 
I have run an automated test suite (Type: ${String(viewType).toUpperCase()}) against my web application.
Here is the summary:
Total Tests: ${visibleTests.length}
Passed: ${passed}
Failed: ${failed}

Here are the detailed test results:
${visibleTests
  .map(
    (t) =>
      `- [${String(t.status || '').toUpperCase()}] ${t.name}: ${
        t.details || 'No details'
      }`
  )
  .join('\n')}

Based on these results, please provide a concise, formatted markdown report outlining actionable steps I can take to improve my application's score, performance, or functionality. Focus especially on fixing the failed tests. Be direct and helpful, do not write fluff.
`;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();

    return res.json({ insights: text });
  } catch (error) {
    console.error('Gemini AI Insights Error:', error);
    if (error instanceof Error) {
      return res
        .status(500)
        .json({ error: 'Failed to generate AI insights', details: error.message });
    }
    return res
      .status(500)
      .json({ error: 'Failed to generate AI insights due to an unknown error.' });
  }
});

app.listen(PORT, () => {
  console.log(`Test API Server running on port ${PORT}`);
});
