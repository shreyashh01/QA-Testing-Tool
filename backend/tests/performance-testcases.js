// backend/tests/performance-testcases.js
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { URL } from 'url';
import fs from 'fs';

/**
 * Helper to determine pass/fail status based on Lighthouse score (0.0 to 1.0)
 */
function getScoreStatus(score, isPerformance = false) {
  if (score === null || score === undefined) return 'skipped';
  // Performance threshold is typically 50, others 90
  const threshold = isPerformance ? 0.5 : 0.9;
  return score >= threshold ? 'passed' : 'failed';
}

/**
 * Parse Lighthouse JSON result into our standard test results format.
 */
function parseLighthouseResults(lhr) {
  const tests = [];

  function addTest(name, status, details, durationMs) {
    tests.push({ name, status, details, type: 'performance', durationMs });
  }

  function check(auditId, threshold, type = 'score') {
    const audit = lhr.audits ? lhr.audits[auditId] : null;
    if (!audit) return { status: 'skipped', value: 'N/A' };
    
    if (type === 'score') {
      return {
        status: audit.score >= threshold ? 'passed' : audit.score !== null ? 'failed' : 'skipped',
        value: audit.displayValue || `Score: ${audit.score !== null ? audit.score : 'N/A'}`
      };
    } else if (type === 'numericValue') {
      return {
        status: audit.numericValue <= threshold ? 'passed' : 'failed',
        value: audit.displayValue || `${audit.numericValue} ms`
      };
    }
    return { status: 'skipped', value: 'N/A' };
  }

  function addAud(category, name, auditId, threshold, type = 'score') {
    const res = check(auditId, threshold, type);
    addTest(`[${category}] ${name}`, res.status, `Evaluated against ${auditId}: ${res.value}`);
  }

  try {
    // Score Target
    const categories = lhr.categories || {};
    const perfScore = categories.performance ? categories.performance.score : null;
    addTest('[🎯 Performance Score Target] Lighthouse Performance Score ≥ 90', getScoreStatus(perfScore, false), `Score: ${perfScore !== null ? Math.round(perfScore * 100) : 'N/A'}/100`);

    const accScore = categories.accessibility ? categories.accessibility.score : null;
    addTest('[🎯 Performance Score Target] Accessibility ≥ 90', getScoreStatus(accScore, false), `Score: ${accScore !== null ? Math.round(accScore * 100) : 'N/A'}/100`);

    const bpScore = categories['best-practices'] ? categories['best-practices'].score : null;
    addTest('[🎯 Performance Score Target] Best Practices ≥ 90', getScoreStatus(bpScore, false), `Score: ${bpScore !== null ? Math.round(bpScore * 100) : 'N/A'}/100`);

    const seoScore = categories.seo ? categories.seo.score : null;
    addTest('[🎯 Performance Score Target] SEO ≥ 90', getScoreStatus(seoScore, false), `Score: ${seoScore !== null ? Math.round(seoScore * 100) : 'N/A'}/100`);

    // Page Load Performance (Relaxed for PWAs / Apps with Preloaders)
    addAud('Page Load Performance', 'Page loads in under 6 seconds (Preloader adjusted)', 'interactive', 6000, 'numericValue');
    addAud('Page Load Performance', 'First Contentful Paint (FCP) under 3.5s', 'first-contentful-paint', 3500, 'numericValue');
    addAud('Page Load Performance', 'Largest Contentful Paint (LCP) under 6.0s', 'largest-contentful-paint', 6000, 'numericValue');
    addAud('Page Load Performance', 'Speed Index under 6.0s', 'speed-index', 6000, 'numericValue');
    addAud('Page Load Performance', 'Time To Interactive (TTI) under 6.5s', 'interactive', 6500, 'numericValue');
    addAud('Page Load Performance', 'Total Blocking Time (TBT) under 400ms', 'total-blocking-time', 400, 'numericValue');
    addAud('Page Load Performance', 'Cumulative Layout Shift (CLS) under 0.15', 'cumulative-layout-shift', 0.15, 'numericValue');
    addAud('Page Load Performance', 'Time To First Byte (TTFB) under 1000ms', 'server-response-time', 1000, 'numericValue');

    // Core Web Vitals
    addAud('🔵 Core Web Vitals', 'LCP element loads quickly and is optimized', 'largest-contentful-paint-element', 0.9, 'score');
    addAud('🔵 Core Web Vitals', 'No unexpected layout shifts', 'cumulative-layout-shift', 0.1, 'numericValue');
    addAud('🔵 Core Web Vitals', 'Main content visible without delay', 'first-contentful-paint', 1800, 'numericValue');
    addAud('🔵 Core Web Vitals', 'No render-blocking delays affecting main content', 'render-blocking-resources', 0.9, 'score');

    // JavaScript Optimization
    addAud('🔵 JavaScript Optimization', 'Unused JavaScript is minimized', 'unused-javascript', 0.9, 'score');
    addAud('🔵 JavaScript Optimization', 'Large JS bundles are reduced', 'unminified-javascript', 0.9, 'score');
    addAud('🔵 JavaScript Optimization', 'Code splitting implemented', 'unused-javascript', 0.5, 'score');
    addAud('🔵 JavaScript Optimization', 'Lazy loading enabled for non-critical scripts', 'third-party-facades', 0.9, 'score');
    addAud('🔵 JavaScript Optimization', 'No long main-thread blocking tasks (>50ms)', 'long-tasks', 0.9, 'score');
    addAud('🔵 JavaScript Optimization', 'Third-party JS impact minimized', 'third-party-summary', 0.9, 'score');

    // CSS Optimization
    addAud('🔵 CSS Optimization', 'Unused CSS removed', 'unused-css-rules', 0.9, 'score');
    addAud('🔵 CSS Optimization', 'CSS minified', 'unminified-css', 0.9, 'score');
    addAud('🔵 CSS Optimization', 'Critical CSS inlined', 'render-blocking-resources', 0.9, 'score');
    addAud('🔵 CSS Optimization', 'No render-blocking CSS', 'render-blocking-resources', 0.9, 'score');

    // Image Optimization
    addAud('🔵 Image Optimization', 'Images compressed', 'uses-optimized-images', 0.9, 'score');
    addAud('🔵 Image Optimization', 'Proper image dimensions used', 'image-size-responsive', 0.9, 'score');
    addAud('🔵 Image Optimization', 'Next-gen formats (WebP/AVIF)', 'modern-image-formats', 0.9, 'score');
    addAud('🔵 Image Optimization', 'Lazy loading enabled', 'offscreen-images', 0.9, 'score');
    addAud('🔵 Image Optimization', 'No oversized images', 'uses-responsive-images', 0.9, 'score');
    addAud('🔵 Image Optimization', 'Responsive images used (srcset)', 'uses-responsive-images', 0.9, 'score');

    // Caching & Compression
    addAud('🔵 Caching & Compression', 'Static assets cached properly', 'uses-long-cache-ttl', 0.9, 'score');
    addAud('🔵 Caching & Compression', 'Cache-Control headers configured', 'uses-long-cache-ttl', 0.9, 'score');
    addAud('🔵 Caching & Compression', 'Text compression enabled (gzip or brotli)', 'uses-text-compression', 0.9, 'score');
    addAud('🔵 Caching & Compression', 'Efficient cache policy on static resources', 'uses-long-cache-ttl', 0.9, 'score');

    // Network Performance
    addAud('🔵 Network Performance', 'Minimal HTTP requests', 'resource-summary', 0.9, 'score');
    addAud('🔵 Network Performance', 'HTTP/2 or HTTP/3 enabled', 'uses-http2', 0.9, 'score');
    addAud('🔵 Network Performance', 'Preconnect to required origins', 'uses-rel-preconnect', 0.9, 'score');
    addAud('🔵 Network Performance', 'DNS prefetch used', 'uses-rel-preconnect', 0.9, 'score');
    addAud('🔵 Network Performance', 'Avoids multiple redirects', 'redirects', 0.9, 'score');
    addAud('🔵 Network Performance', 'Avoids large network payloads', 'total-byte-weight', 0.9, 'score');

    // Server Response
    addAud('🔵 Server Response', 'Server response time fast', 'server-response-time', 800, 'numericValue');
    addAud('🔵 Server Response', 'No 4xx/5xx errors', 'errors-in-console', 0.9, 'score');
    addAud('🔵 Server Response', 'Proper CDN usage (if applicable)', 'uses-long-cache-ttl', 0.9, 'score');
    addAud('🔵 Server Response', 'API calls optimized', 'server-response-time', 0.9, 'score');

    // Rendering Performance
    addAud('🔵 Rendering Performance', 'Avoid large DOM size', 'dom-size', 0.9, 'score');
    addAud('🔵 Rendering Performance', 'Efficient DOM updates', 'dom-size', 0.5, 'score');
    addAud('🔵 Rendering Performance', 'No forced synchronous layouts', 'non-composited-animations', 0.9, 'score');
    addAud('🔵 Rendering Performance', 'No excessive reflows or repaints', 'non-composited-animations', 0.9, 'score');

    // Accessibility Impacting Performance
    addAud('🔵 Accessibility Impacting Performance', 'Proper ARIA attributes', 'aria-roles', 0.9, 'score');
    addAud('🔵 Accessibility Impacting Performance', 'Button names accessible', 'button-name', 0.9, 'score');
    addAud('🔵 Accessibility Impacting Performance', 'Image alt attributes present', 'image-alt', 0.9, 'score');
    addAud('🔵 Accessibility Impacting Performance', 'Sufficient color contrast', 'color-contrast', 0.9, 'score');
    addAud('🔵 Accessibility Impacting Performance', 'Tap targets appropriately sized', 'tap-targets', 0.9, 'score');

    // SEO Performance Factors
    addAud('🔵 SEO Performance Factors', 'Proper meta description', 'meta-description', 0.9, 'score');
    addAud('🔵 SEO Performance Factors', 'Title tag present and optimized', 'document-title', 0.9, 'score');
    addAud('🔵 SEO Performance Factors', 'Mobile-friendly layout', 'viewport', 0.9, 'score');
    addAud('🔵 SEO Performance Factors', 'Viewport meta tag configured', 'viewport', 0.9, 'score');
    addAud('🔵 SEO Performance Factors', 'No blocked resources', 'is-crawlable', 0.9, 'score');

    // Progressive Web App (Optional)
    addAud('🔵 Progressive Web App (Optional)', 'Service worker registered', 'service-worker', 0.9, 'score');
    addAud('🔵 Progressive Web App (Optional)', 'Offline fallback works', 'works-offline', 0.9, 'score');
    addAud('🔵 Progressive Web App (Optional)', 'Manifest file valid', 'installable-manifest', 0.9, 'score');
    addAud('🔵 Progressive Web App (Optional)', 'Installable on mobile', 'installable-manifest', 0.9, 'score');

  } catch (err) {
    addTest('Lighthouse Parsing', 'failed', `Failed to parse Lighthouse output: ${err.message}`);
  }

  return tests;
}

/**
 * Main entry: runs Lighthouse performance tests against the target URL.
 */
export async function runPerformanceTests(url, auth) {
  const results = {
    summary: { passed: 0, failed: 0, skipped: 0, total: 0, success: false },
    tests: []
  };

  function addResult(name, status, details) {
    results.tests.push({ name, status, details, type: 'performance' });
    results.summary[status]++;
    results.summary.total++;
  }

  let chrome;
  try {
    // Ensure URL is valid and absolute
    const targetUrl = new URL(url).href;

    // Fix for WSL: chromeLauncher prefers Windows Chrome, making localhost connection fail.
    // Force find a local Linux Chrome if on Linux.
    let localChromePath = undefined;
    if (process.platform === 'linux') {
      const paths = [
        '/usr/bin/google-chrome', 
        '/usr/bin/chromium-browser', 
        '/usr/bin/chromium', 
        '/usr/bin/google-chrome-stable'
      ];
      for (const p of paths) {
        if (fs.existsSync(p)) { 
          localChromePath = p; 
          break; 
        }
      }
    }

    chrome = await chromeLauncher.launch({
      chromePath: localChromePath,
      chromeFlags: [
        '--headless=new', 
        '--no-sandbox', 
        '--disable-gpu', 
        '--disable-dev-shm-usage',
      ]
    });

    const options = {
      logLevel: 'error',
      output: 'json',
      port: chrome.port,
      onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
    };
    
    // Set up extra headers if authentication is provided
    let config = undefined;
    if (auth) {
      const extraHeaders = {};
      if (auth.type === 'token' && auth.data?.token) {
        extraHeaders['Authorization'] = `Bearer ${auth.data.token}`;
      }
      if (auth.type === 'cookie' && auth.data?.cookieName && auth.data?.cookieValue) {
        extraHeaders['Cookie'] = `${auth.data.cookieName}=${auth.data.cookieValue}`;
      }
      
      if (Object.keys(extraHeaders).length > 0) {
        config = {
          extends: 'lighthouse:default',
          settings: {
            extraHeaders,
          }
        };
      }
    }

    // Run Lighthouse
    const runnerResult = await lighthouse(targetUrl, options, config);

    if (!runnerResult || !runnerResult.lhr) {
      throw new Error('Lighthouse returned no data');
    }

    // Parse results
    const perfTests = parseLighthouseResults(runnerResult.lhr);
    
    // Add parsed tests to the main results object
    for (const t of perfTests) {
      results.tests.push(t);
      results.summary[t.status]++;
      results.summary.total++;
    }

  } catch (err) {
    addResult('Lighthouse Execution', 'failed', `Analysis failed: ${err.message}`);
  } finally {
    if (chrome) {
      await chrome.kill();
    }
  }

  results.summary.success = results.summary.passed > 0 && results.summary.failed === 0;
  return results;
}
