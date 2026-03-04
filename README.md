# QA Test Platform

A full-stack QA automation tool to run **UI, Functional, Load, and Performance** tests against any web app URL from a single dashboard.

## Features

- Multi-suite test execution:
  - UI tests (DOM, layout, metadata, interactive checks)
  - Functional tests (routing, form, CRUD/search heuristics, auth checks)
  - Load tests (k6 scenarios: basic, stress, spike, soak, api)
  - Performance tests (Lighthouse: performance, accessibility, best-practices, SEO)
- Project/environment management (multiple apps + endpoints)
- Auth modes:
  - none
  - credentials
  - token
  - cookie
- AI insights endpoint (Gemini) for actionable recommendations
- Results visualization and local result restore per endpoint

---

## Tech Stack

- Frontend: React + TypeScript + Vite + Tailwind
- Backend: Node.js + Express
- Test engines: Playwright, k6, Lighthouse

---

## Prerequisites

Install these before running:

1. Node.js 18+ (recommended: latest LTS)
2. npm (or pnpm if preferred)
3. Chromium/Chrome (for Playwright + Lighthouse)
4. k6 (required for Load test suite)

---

## Installation

```bash
git clone 
cd testing-tool
npm install
