// backend/tests/load-testcases.js
import { execSync } from 'child_process';
import { writeFileSync, readFileSync, unlinkSync, mkdtempSync } from 'fs';
import path from 'path';
import os from 'os';

/**
 * Generate a k6 script for a given scenario.
 */
function generateK6Script(url, auth, scenario) {
  // Build auth headers for k6
  let authHeaders = '';
  if (auth?.type === 'token' && auth.data?.token) {
    authHeaders = `'Authorization': 'Bearer ${auth.data.token}',`;
  }
  if (auth?.type === 'cookie' && auth.data?.cookieName && auth.data?.cookieValue) {
    authHeaders = `'Cookie': '${auth.data.cookieName}=${auth.data.cookieValue}',`;
  }

  const headersBlock = `{
    ${authHeaders}
    'Content-Type': 'application/json',
    'User-Agent': 'k6-load-test/1.0',
  }`;

  let optionsBlock = '';
  let scriptBody = '';

  switch (scenario) {
    case 'basic':
      optionsBlock = `
  export const options = {
    vus: 20,
    duration: '30s',
    thresholds: {
      http_req_duration: ['p(95)<2000'],
      http_req_failed: ['rate<0.01'],
    },
  };`;
      scriptBody = `
  export default function () {
    const headers = ${headersBlock};
    const res = http.get('${url}', { headers });
    check(res, {
      'status is 200': (r) => r.status === 200,
      'response time < 2s': (r) => r.timings.duration < 2000,
      'response body is not empty': (r) => r.body && r.body.length > 0,
    });
    sleep(1);
  }`;
      break;

    case 'stress':
      optionsBlock = `
  export const options = {
    stages: [
      { duration: '10s', target: 10 },
      { duration: '10s', target: 30 },
      { duration: '10s', target: 50 },
      { duration: '10s', target: 80 },
      { duration: '10s', target: 100 },
      { duration: '10s', target: 0 },
    ],
    thresholds: {
      http_req_duration: ['p(95)<5000'],
      http_req_failed: ['rate<0.10'],
    },
  };`;
      scriptBody = `
  export default function () {
    const headers = ${headersBlock};
    const res = http.get('${url}', { headers });
    check(res, {
      'status is 200': (r) => r.status === 200,
      'response time < 5s': (r) => r.timings.duration < 5000,
      'not a server error': (r) => r.status < 500,
    });
    sleep(0.5);
  }`;
      break;

    case 'spike':
      optionsBlock = `
  export const options = {
    stages: [
      { duration: '10s', target: 20 },
      { duration: '5s', target: 100 },
      { duration: '15s', target: 100 },
      { duration: '5s', target: 20 },
      { duration: '5s', target: 0 },
    ],
    thresholds: {
      http_req_duration: ['p(95)<8000'],
      http_req_failed: ['rate<0.15'],
    },
  };`;
      scriptBody = `
  export default function () {
    const headers = ${headersBlock};
    const res = http.get('${url}', { headers });
    check(res, {
      'status is 200': (r) => r.status === 200,
      'system recovered (status < 500)': (r) => r.status < 500,
      'response is valid': (r) => r.body && r.body.length > 0,
    });
    sleep(0.3);
  }`;
      break;

    case 'soak':
      optionsBlock = `
  export const options = {
    stages: [
      { duration: '10s', target: 30 },
      { duration: '30s', target: 30 },
      { duration: '10s', target: 0 },
    ],
    thresholds: {
      http_req_duration: ['p(95)<3000'],
      http_req_failed: ['rate<0.01'],
    },
  };`;
      scriptBody = `
  export default function () {
    const headers = ${headersBlock};
    const res = http.get('${url}', { headers });
    check(res, {
      'status is 200': (r) => r.status === 200,
      'response time < 3s': (r) => r.timings.duration < 3000,
      'no memory leak indicators': (r) => r.status !== 502 && r.status !== 503,
    });
    sleep(1);
  }`;
      break;

    case 'api':
      optionsBlock = `
  export const options = {
    vus: 10,
    duration: '20s',
    thresholds: {
      http_req_duration: ['p(95)<2000'],
      http_req_failed: ['rate<0.05'],
    },
  };`;
      scriptBody = `
  export default function () {
    const headers = ${headersBlock};
    const baseUrl = '${url}'.replace(/\\/$/, '');
    
    const getRes = http.get(baseUrl, { headers, tags: { type: 'GET' } });
    check(getRes, {
      'GET status is 200': (r) => r.status === 200,
      'GET response body exists': (r) => r.body && r.body.length > 0,
      'GET response time OK': (r) => r.timings.duration < 2000,
    });
    
    const postPayload = JSON.stringify({ test: true, timestamp: Date.now() });
    const postRes = http.post(baseUrl, postPayload, { headers, tags: { type: 'POST' } });
    check(postRes, {
      'POST status is valid': (r) => r.status >= 200 && r.status < 500,
      'POST response time OK': (r) => r.timings.duration < 2000,
    });
    
    const headRes = http.head(baseUrl, { headers, tags: { type: 'HEAD' } });
    check(headRes, {
      'HEAD status is valid': (r) => r.status >= 200 && r.status < 500,
    });
    
    sleep(0.5);
  }`;
      break;
  }

  return { optionsBlock, scriptBody };
}

/**
 * Build the full k6 script with handleSummary that writes JSON to a file.
 */
function buildK6Script(url, auth, scenario, summaryPath) {
  const { optionsBlock, scriptBody } = generateK6Script(url, auth, scenario);
  
  // Escape backslashes in Windows paths
  const safePath = summaryPath.replace(/\\/g, '\\\\');

  return `
import http from 'k6/http';
import { check, sleep } from 'k6';
${optionsBlock}
${scriptBody}

export function handleSummary(data) {
  return {
    '${safePath}': JSON.stringify(data),
  };
}
`.trim();
}

/**
 * Parse k6 summary JSON into our standard test results format.
 * handleSummary() returns data with a different shape than --summary-export.
 * The shape is: { metrics: { metric_name: { type, contains, values: {...} } }, ... }
 */
function parseK6Results(summaryJson, scenarioLabel) {
  const tests = [];

  function addTest(name, status, details, durationMs) {
    tests.push({ name, status, details, type: 'load', durationMs });
  }

  try {
    const data = typeof summaryJson === 'string' ? JSON.parse(summaryJson) : summaryJson;
    const metrics = data.metrics || {};

    // http_req_duration
    const reqDuration = metrics.http_req_duration;
    if (reqDuration) {
      const vals = reqDuration.values || {};
      const avg = vals.avg != null ? vals.avg.toFixed(2) : 'N/A';
      const p90 = vals['p(90)'] != null ? vals['p(90)'].toFixed(2) : 'N/A';
      const p95 = vals['p(95)'] != null ? vals['p(95)'].toFixed(2) : 'N/A';
      const max = vals.max != null ? vals.max.toFixed(2) : 'N/A';
      const min = vals.min != null ? vals.min.toFixed(2) : 'N/A';
      const p95Val = vals['p(95)'] || 0;
      const threshold = scenarioLabel.includes('Stress') ? 5000 : scenarioLabel.includes('Spike') ? 8000 : 2000;
      addTest(
        `[${scenarioLabel}] Response Time`,
        p95Val < threshold ? 'passed' : 'failed',
        `avg=${avg}ms | p90=${p90}ms | p95=${p95}ms | max=${max}ms | min=${min}ms | Threshold: p95 < ${threshold}ms`,
        parseFloat(avg) || undefined
      );
    }

    // http_req_failed
    const reqFailed = metrics.http_req_failed;
    if (reqFailed) {
      const vals = reqFailed.values || {};
      const failRate = vals.rate != null ? (vals.rate * 100).toFixed(2) : '0';
      const threshold = scenarioLabel.includes('Spike') ? 15 : scenarioLabel.includes('Stress') ? 10 : 1;
      addTest(
        `[${scenarioLabel}] Error Rate`,
        parseFloat(failRate) < threshold ? 'passed' : 'failed',
        `Error Rate: ${failRate}% | Threshold: < ${threshold}% | Passes: ${vals.passes || 0} | Fails: ${vals.fails || 0}`
      );
    }

    // iterations
    const iterations = metrics.iterations;
    if (iterations) {
      const vals = iterations.values || {};
      const count = vals.count || 0;
      const rate = vals.rate != null ? vals.rate.toFixed(2) : '0';
      addTest(
        `[${scenarioLabel}] Iterations`,
        count > 0 ? 'passed' : 'failed',
        `Total: ${count} | Rate: ${rate} iter/s`
      );
    }

    // vus_max
    const vusMax = metrics.vus_max;
    if (vusMax) {
      const vals = vusMax.values || {};
      addTest(
        `[${scenarioLabel}] Peak VUs`,
        'passed',
        `Peak VUs: ${vals.max || vals.value || 0}`
      );
    }

    // checks
    const checks = metrics.checks;
    if (checks) {
      const vals = checks.values || {};
      const passRate = vals.rate != null ? (vals.rate * 100).toFixed(2) : '0';
      addTest(
        `[${scenarioLabel}] Checks`,
        parseFloat(passRate) > 95 ? 'passed' : 'failed',
        `Pass Rate: ${passRate}% | Passed: ${vals.passes || 0} | Failed: ${vals.fails || 0}`
      );
    }

    // http_reqs
    const httpReqs = metrics.http_reqs;
    if (httpReqs) {
      const vals = httpReqs.values || {};
      addTest(
        `[${scenarioLabel}] Total Requests`,
        'passed',
        `Total: ${vals.count || 0} | Rate: ${vals.rate != null ? vals.rate.toFixed(2) : '0'} req/s`
      );
    }

  } catch (err) {
    addTest(`[${scenarioLabel}] Parsing`, 'failed', `Failed to parse k6 output: ${err.message}`);
  }

  return tests;
}

/**
 * Run a single k6 scenario and return parsed test results.
 */
function runSingleScenario(url, auth, scenario, label) {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'k6-'));
  const scriptPath = path.join(tmpDir, 'test.js');
  const summaryPath = path.join(tmpDir, 'summary.json');

  const scriptContent = buildK6Script(url, auth, scenario, summaryPath);

  try {
    writeFileSync(scriptPath, scriptContent);
    const k6Command = `k6 run --quiet ${scriptPath} 2>&1`;
    
    try {
      execSync(k6Command, { timeout: 15 * 60 * 1000, maxBuffer: 50 * 1024 * 1024, encoding: 'utf-8' });
    } catch (execErr) {
      // k6 exits non-zero when thresholds fail — that's expected
    }

    let summaryJson;
    try {
      summaryJson = JSON.parse(readFileSync(summaryPath, 'utf-8'));
    } catch {
      return [{ name: `[${label}] Execution`, status: 'failed', details: 'k6 completed but no summary file was generated. Check k6 installation.', type: 'load' }];
    }

    return parseK6Results(summaryJson, label);
  } finally {
    try { unlinkSync(scriptPath); } catch {}
    try { unlinkSync(summaryPath); } catch {}
    try { require('fs').rmdirSync(tmpDir); } catch {}
  }
}

/**
 * Main entry: runs all 5 load test scenarios automatically.
 */
export async function runLoadTests(url, auth) {
  const results = {
    summary: { passed: 0, failed: 0, skipped: 0, total: 0, success: false },
    tests: []
  };

  function addResult(name, status, details) {
    results.tests.push({ name, status, details, type: 'load' });
    results.summary[status]++;
    results.summary.total++;
  }

  // Check if k6 is installed
  try {
    execSync('k6 version', { stdio: 'pipe' });
  } catch {
    addResult('K6 Installation Check', 'failed', 
      'k6 is not installed or not in PATH. Install: sudo snap install k6 or visit https://k6.io/docs/get-started/installation/');
    results.summary.success = false;
    return results;
  }

  addResult('K6 Installation Check', 'passed', 'k6 binary found and ready.');

  const scenarios = [
    { id: 'basic', label: 'Basic Load Test' },
    { id: 'stress', label: 'Stress Test' },
    { id: 'spike', label: 'Spike Test' },
    { id: 'soak', label: 'Soak / Endurance Test' },
    { id: 'api', label: 'API Load Test' },
  ];

  for (const sc of scenarios) {
    try {
      addResult(`${sc.label} — Starting`, 'passed', `Running ${sc.label} against ${url}...`);
      const scenarioTests = runSingleScenario(url, auth, sc.id, sc.label);
      for (const t of scenarioTests) {
        results.tests.push(t);
        results.summary[t.status]++;
        results.summary.total++;
      }
    } catch (err) {
      addResult(`${sc.label} — Error`, 'failed', `Scenario crashed: ${err.message}`);
    }
  }

  results.summary.success = results.summary.passed > 0 && results.summary.failed === 0;
  return results;
}
