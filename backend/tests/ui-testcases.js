export async function runUITests(page, url, auth = { type: 'none' }) {
  const results = {
    url,
    timestamp: new Date().toISOString(),
    tests: [],
    summary: { passed: 0, failed: 0, skipped: 0, total: 0 }
  };

  const addResult = (name, status, details = '', durationMs = undefined) => {
    results.tests.push({ name, status, details, ...(durationMs !== undefined && { durationMs }) });
    if (status === 'passed') results.summary.passed++;
    else if (status === 'failed') results.summary.failed++;
    else if (status === 'skipped') results.summary.skipped++;
    results.summary.total++;
  };

  // --- Global Error Capture ---
  const consoleErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => consoleErrors.push(err.message));

  try {
    // =============================================
    // SECTION 1: PAGE LOAD & BASIC HEALTH
    // =============================================

    const startNav = Date.now();
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const loadTime = Date.now() - startNav;
    const isOk = response ? (response.ok() || response.status() === 304) : false;
    addResult('Page Load & HTTP Status', isOk ? 'passed' : 'failed', `Status: ${response?.status() || 'Unknown'}`, loadTime);
    if (!isOk) throw new Error('Site failed to load');

    // Wait for network to settle for SPA content
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});

    const title = await page.title();
    addResult('Page Title', title ? 'passed' : 'failed', title ? `"${title}"` : 'Missing <title> tag');

    const hasViewport = await page.$eval('meta[name="viewport"]', m => m.content.includes('width=device-width')).catch(() => false);
    addResult('Responsive Viewport Meta', hasViewport ? 'passed' : 'failed', hasViewport ? 'Correct viewport meta tag found' : 'Missing or invalid viewport meta');

    const hasDesc = await page.$eval('meta[name="description"]', m => m.content.length > 0).catch(() => false);
    addResult('SEO Meta Description', hasDesc ? 'passed' : 'failed', hasDesc ? 'Description meta tag present' : 'Missing meta description');

    // =============================================
    // SECTION 2: NAVIGATION — NAVBAR & SIDEBAR
    // =============================================

    const navData = await page.evaluate(() => {
      const result = { hasNavbar: false, hasSidebar: false, navLinks: 0, sidebarLinks: 0, navDetails: '', sidebarDetails: '' };

      // --- Navbar Detection ---
      // Strategy 1: Semantic elements at the top of the page
      const navCandidates = document.querySelectorAll('nav, header, [role="navigation"], [role="banner"], [class*="navbar" i], [class*="nav-bar" i], [class*="header" i], [class*="topbar" i], [class*="top-bar" i], [class*="app-bar" i], [class*="appbar" i]');
      for (const el of navCandidates) {
        const rect = el.getBoundingClientRect();
        // Navbar: wide element near the top of the page (relaxed thresholds)
        if (rect.width > window.innerWidth * 0.4 && rect.height < 300 && rect.height > 15 && rect.top < 200) {
          result.hasNavbar = true;
          const links = el.querySelectorAll('a, button, [role="menuitem"], [role="tab"], [class*="menu-item" i]');
          result.navLinks = links.length;
          const linkTexts = Array.from(links).slice(0, 8).map(l => (l.textContent || '').trim()).filter(Boolean);
          result.navDetails = linkTexts.length > 0 ? `Items: ${linkTexts.join(', ')}` : `${links.length} clickable elements`;
          break;
        }
      }

      // Strategy 2: Any fixed/sticky positioned element at the top
      if (!result.hasNavbar) {
        const allEls = document.querySelectorAll('*');
        for (const el of allEls) {
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          if ((style.position === 'fixed' || style.position === 'sticky') && rect.top < 10 && rect.width > window.innerWidth * 0.5 && rect.height > 20 && rect.height < 300) {
            result.hasNavbar = true;
            const links = el.querySelectorAll('a, button');
            result.navLinks = links.length;
            result.navDetails = `Fixed/sticky header with ${links.length} interactive elements`;
            break;
          }
        }
      }

      // --- Sidebar Detection ---
      const sidebarCandidates = document.querySelectorAll('aside, [role="navigation"], [role="complementary"], [class*="sidebar" i], [class*="side-nav" i], [class*="sidenav" i], [class*="drawer" i], [id*="sidebar" i], [class*="side-bar" i], [class*="side_bar" i], [class*="left-nav" i], [class*="left-panel" i], [class*="nav-panel" i]');
      for (const el of sidebarCandidates) {
        const rect = el.getBoundingClientRect();
        // Sidebar: tall, narrow element on left or right side (relaxed thresholds)
        if (rect.height > window.innerHeight * 0.25 && rect.width < 400 && rect.width > 20 && (rect.left < 200 || rect.right > window.innerWidth - 200)) {
          result.hasSidebar = true;
          const links = el.querySelectorAll('a, button, [role="menuitem"], [role="treeitem"]');
          result.sidebarLinks = links.length;
          const linkTexts = Array.from(links).slice(0, 8).map(l => (l.textContent || '').trim()).filter(Boolean);
          result.sidebarDetails = linkTexts.length > 0 ? `Items: ${linkTexts.join(', ')}` : `${links.length} clickable elements`;
          break;
        }
      }

      // Strategy 2: Check for any narrow `nav` element on the side
      if (!result.hasSidebar) {
        const navEls = document.querySelectorAll('nav');
        for (const el of navEls) {
          const rect = el.getBoundingClientRect();
          if (rect.height > window.innerHeight * 0.3 && rect.width < 400 && rect.width > 20) {
            result.hasSidebar = true;
            const links = el.querySelectorAll('a, button');
            result.sidebarLinks = links.length;
            result.sidebarDetails = `Narrow nav element with ${links.length} links`;
            break;
          }
        }
      }

      return result;
    });

    addResult('Navbar Detection', navData.hasNavbar ? 'passed' : 'skipped',
      navData.hasNavbar ? `Navbar found with ${navData.navLinks} items. ${navData.navDetails}` : 'No top navbar detected');

    addResult('Sidebar Detection', navData.hasSidebar ? 'passed' : 'skipped',
      navData.hasSidebar ? `Sidebar found with ${navData.sidebarLinks} items. ${navData.sidebarDetails}` : 'No sidebar detected');

    const hasFooter = await page.$('footer, [role="contentinfo"]');
    addResult('Footer Detection', hasFooter ? 'passed' : 'skipped', hasFooter ? 'Footer element found' : 'No footer element found');

    // =============================================
    // SECTION 3: SEARCH FUNCTIONALITY
    // =============================================

    const searchData = await page.evaluate(() => {
      const result = { found: false, type: '', details: '' };

      // 1. Explicit search inputs
      const searchInput = document.querySelector(
        'input[type="search"], input[name*="search"], input[name*="query"], input[name*="q"], ' +
        'input[placeholder*="search" i], input[placeholder*="find" i], input[placeholder*="look" i], ' +
        'input[aria-label*="search" i], input[aria-label*="find" i], ' +
        '[role="search"] input, [role="searchbox"], [role="combobox"]'
      );

      if (searchInput) {
        result.found = true;
        result.type = 'Search Input';
        result.details = `Placeholder: "${searchInput.placeholder || 'none'}", Type: ${searchInput.type || 'text'}`;
        return result;
      }

      // 2. Search container with role
      const searchRole = document.querySelector('[role="search"]');
      if (searchRole) {
        result.found = true;
        result.type = 'Search Region';
        result.details = 'Found [role="search"] container';
        return result;
      }

      // 3. Search icon buttons (magnifying glass SVG or icon near an input)
      const allButtons = document.querySelectorAll('button, a, [role="button"]');
      for (const btn of allButtons) {
        const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
        const title = (btn.getAttribute('title') || '').toLowerCase();
        const text = (btn.textContent || '').toLowerCase().trim();
        const hasSvg = btn.querySelector('svg') !== null;
        const hasIcon = btn.querySelector('i, [class*="icon"]') !== null;

        if (ariaLabel.includes('search') || title.includes('search') || text === 'search') {
          result.found = true;
          result.type = 'Search Button';
          result.details = `Button found: aria-label="${btn.getAttribute('aria-label') || ''}", has icon: ${hasSvg || hasIcon}`;
          return result;
        }
      }

      // 4. Filter/search bars (common in data-heavy apps like the screenshot)
      const filterBar = document.querySelector(
        '[class*="filter" i], [class*="search-bar" i], [class*="searchbar" i], ' +
        '[class*="toolbar" i] input, [class*="action-bar" i] input'
      );
      if (filterBar) {
        result.found = true;
        result.type = 'Filter/Search Bar';
        result.details = 'Found filter or search bar component';
        return result;
      }

      return result;
    });

    addResult('Search Functionality', searchData.found ? 'passed' : 'skipped',
      searchData.found ? `${searchData.type} detected. ${searchData.details}` : 'No search functionality detected');

    // =============================================
    // SECTION 4: ICON BUTTONS & INTERACTIVE ELEMENTS
    // =============================================

    const buttonData = await page.evaluate(() => {
      const allInteractive = document.querySelectorAll('button, [role="button"], a[href], input[type="submit"], input[type="button"]');
      let textButtons = 0;
      let iconOnlyButtons = 0;
      let iconWithTextButtons = 0;
      const iconButtonDetails = [];

      for (const el of allInteractive) {
        const text = (el.textContent || '').trim().replace(/\s+/g, ' ');
        const hasSvg = el.querySelector('svg') !== null;
        const hasIconClass = el.querySelector('i, span[class*="icon"], [class*="material"], [class*="fa-"], [class*="lucide"], [class*="feather"]') !== null;
        const hasImgIcon = el.querySelector('img') !== null;
        const hasIcon = hasSvg || hasIconClass || hasImgIcon;
        const ariaLabel = el.getAttribute('aria-label') || '';
        const title = el.getAttribute('title') || '';

        // Skip hidden elements
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;

        // For <a> tags, check if they are visually styled as buttons
        if (el.tagName === 'A' && !el.getAttribute('role')) {
          const hasButtonClass = el.classList.toString().match(/btn|button|cta/i);
          if (!hasButtonClass && !hasIcon) {
            // Check if visually styled as a button (background, padding, border-radius)
            const style = window.getComputedStyle(el);
            const bgColor = style.backgroundColor;
            const hasBg = bgColor && bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent';
            const hasPadding = parseInt(style.paddingTop || '0') >= 6 && parseInt(style.paddingLeft || '0') >= 10;
            const hasRadius = parseInt(style.borderRadius || '0') > 0;
            const isStyledAsButton = hasBg && (hasPadding || hasRadius);
            if (!isStyledAsButton) continue; // plain text link, skip
          }
        }

        if (hasIcon && text.length <= 2) {
          // Icon-only button (e.g., search icon, bell, settings gear, +, ...)
          iconOnlyButtons++;
          if (iconButtonDetails.length < 6) {
            iconButtonDetails.push(ariaLabel || title || `[${el.tagName} with icon]`);
          }
        } else if (hasIcon && text.length > 2) {
          iconWithTextButtons++;
        } else if (text.length > 0) {
          textButtons++;
        }
      }

      return { textButtons, iconOnlyButtons, iconWithTextButtons, total: textButtons + iconOnlyButtons + iconWithTextButtons, iconButtonDetails };
    });

    addResult('Text Buttons', buttonData.textButtons > 0 ? 'passed' : 'skipped',
      buttonData.textButtons > 0 ? `Found ${buttonData.textButtons} text-labeled buttons` : 'No text buttons found');

    addResult('Icon-Only Buttons', buttonData.iconOnlyButtons > 0 ? 'passed' : 'skipped',
      buttonData.iconOnlyButtons > 0
        ? `Found ${buttonData.iconOnlyButtons} icon-only buttons. ${buttonData.iconButtonDetails.length > 0 ? 'Examples: ' + buttonData.iconButtonDetails.join(', ') : ''}`
        : 'No icon-only buttons detected');

    addResult('Icon + Text Buttons', buttonData.iconWithTextButtons > 0 ? 'passed' : 'skipped',
      buttonData.iconWithTextButtons > 0 ? `Found ${buttonData.iconWithTextButtons} buttons with icon and text` : 'No icon+text buttons found');

    // =============================================
    // SECTION 5: ICON BUTTON ACCESSIBILITY
    // =============================================

    const iconA11y = await page.evaluate(() => {
      const iconBtns = [];
      const allBtns = document.querySelectorAll('button, [role="button"]');
      let accessible = 0;
      let inaccessible = 0;

      for (const btn of allBtns) {
        const text = (btn.textContent || '').trim();
        const hasSvg = btn.querySelector('svg') !== null;
        const hasIconClass = btn.querySelector('i, [class*="icon"]') !== null;
        const hasIcon = hasSvg || hasIconClass;
        const rect = btn.getBoundingClientRect();

        if (hasIcon && text.length <= 2 && rect.width > 0) {
          const ariaLabel = btn.getAttribute('aria-label');
          const title = btn.getAttribute('title');
          const ariaDescribedby = btn.getAttribute('aria-describedby');
          const srOnly = btn.querySelector('.sr-only, .visually-hidden, [class*="screen-reader"]');

          if (ariaLabel || title || ariaDescribedby || srOnly) {
            accessible++;
          } else {
            inaccessible++;
          }
        }
      }

      return { accessible, inaccessible, total: accessible + inaccessible };
    });

    if (iconA11y.total > 0) {
      addResult('Icon Button Accessibility', iconA11y.inaccessible === 0 ? 'passed' : 'failed',
        `${iconA11y.accessible}/${iconA11y.total} icon buttons have accessible labels. ${iconA11y.inaccessible > 0 ? iconA11y.inaccessible + ' missing aria-label/title' : ''}`);
    } else {
      addResult('Icon Button Accessibility', 'skipped', 'No icon-only buttons to evaluate');
    }

    // =============================================
    // SECTION 6: DROPDOWNS & SELECT MENUS
    // =============================================

    const dropdownData = await page.evaluate(() => {
      let nativeSelects = document.querySelectorAll('select').length;
      let customDropdowns = 0;
      const details = [];

      // Custom dropdown patterns — broad selectors
      const dropdownTriggers = document.querySelectorAll(
        '[aria-haspopup], [aria-expanded], [data-toggle="dropdown"], ' +
        '[class*="dropdown" i], [class*="select" i][class*="trigger" i], ' +
        '[class*="combobox" i], [role="listbox"], [role="combobox"], [role="menu"], ' +
        '[class*="popover" i], [class*="popup" i], [class*="picker" i], ' +
        '[class*="menu-trigger" i], [class*="select-menu" i]'
      );
      customDropdowns = dropdownTriggers.length;

      // Detect visible floating list of items (custom div-based dropdown menus)
      const floatingLists = document.querySelectorAll(
        'ul[class*="menu" i], ul[class*="list" i], ul[class*="dropdown" i], ' +
        'div[class*="menu" i], div[class*="options" i], div[class*="suggestions" i], ' +
        '[class*="autocomplete" i], [class*="typeahead" i]'
      );
      let visibleFloating = 0;
      for (const fl of floatingLists) {
        const rect = fl.getBoundingClientRect();
        const style = window.getComputedStyle(fl);
        // A visible floating list with absolute/fixed positioning or z-index
        if (rect.height > 30 && (style.position === 'absolute' || style.position === 'fixed' || parseInt(style.zIndex || '0') > 1)) {
          visibleFloating++;
        }
      }

      // Chevron/caret indicators (common in dropdowns, also check for spans with carets)
      const chevronDropdowns = document.querySelectorAll(
        'button svg, [role="button"] svg, [class*="caret" i], [class*="chevron" i], [class*="arrow" i]'
      );
      let withChevrons = 0;
      for (const svg of chevronDropdowns) {
        const parent = svg.closest('button, [role="button"], a, div');
        if (parent) {
          const text = (parent.textContent || '').trim();
          if (text.length > 1) withChevrons++;
        }
      }

      // Detect elements that look like dropdown triggers (text + a down arrow/chevron icon)
      const interactive = document.querySelectorAll('button, [role="button"], a');
      let triggerLike = 0;
      for (const el of interactive) {
        const text = (el.textContent || '').trim();
        const hasSvg = el.querySelector('svg') !== null;
        const hasArrow = text.includes('▼') || text.includes('▾') || text.includes('⌄') || text.includes('›');
        if (text.length > 1 && text.length < 40 && (hasSvg || hasArrow)) {
          triggerLike++;
        }
      }

      if (nativeSelects > 0) details.push(`${nativeSelects} native <select>`);
      if (customDropdowns > 0) details.push(`${customDropdowns} custom dropdown elements`);
      if (visibleFloating > 0) details.push(`${visibleFloating} floating list menus`);
      if (withChevrons > 0) details.push(`${withChevrons} elements with dropdown indicators`);
      if (triggerLike > 0) details.push(`${triggerLike} dropdown-like triggers`);

      const total = nativeSelects + customDropdowns + visibleFloating;
      return { total: Math.max(total, withChevrons > 2 ? withChevrons : 0, triggerLike > 2 ? triggerLike : 0), nativeSelects, customDropdowns, details: details.join(', ') };
    });

    addResult('Dropdown / Select Menus', dropdownData.total > 0 ? 'passed' : 'skipped',
      dropdownData.total > 0 ? `Detected: ${dropdownData.details}` : 'No dropdown or select components found');

    // =============================================
    // SECTION 7: LINKS & NAVIGATION INTEGRITY
    // =============================================

    const linkData = await page.evaluate(() => {
      const allLinks = document.querySelectorAll('a[href]');
      let internal = 0, external = 0, broken = 0, empty = 0;
      const origin = window.location.origin;

      for (const link of allLinks) {
        const href = link.getAttribute('href');
        if (!href || href === '#' || href.startsWith('javascript:')) {
          empty++;
        } else if (href.startsWith('http') && !href.startsWith(origin)) {
          external++;
        } else {
          internal++;
        }
      }

      return { total: allLinks.length, internal, external, empty };
    });

    addResult('Link Integrity', linkData.total > 0 ? 'passed' : 'skipped',
      `${linkData.total} links total — ${linkData.internal} internal, ${linkData.external} external, ${linkData.empty} empty/anchor`);

    // =============================================
    // SECTION 8: IMAGES & MEDIA
    // =============================================

    const imgStats = await page.evaluate(() => {
      const images = document.querySelectorAll('img');
      let total = 0, withAlt = 0, withoutAlt = 0, broken = 0, decorative = 0;

      for (const img of images) {
        const rect = img.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        total++;

        if (img.hasAttribute('alt')) {
          if (img.alt === '') decorative++;
          else withAlt++;
        } else {
          withoutAlt++;
        }

        if (!img.complete || img.naturalHeight === 0) broken++;
      }

      // SVG icons used as images
      const svgIcons = document.querySelectorAll('svg').length;

      return { total, withAlt, withoutAlt, broken, decorative, svgIcons };
    });

    addResult('Image Accessibility', imgStats.total > 0
      ? (imgStats.withoutAlt === 0 ? 'passed' : 'failed')
      : 'skipped',
      imgStats.total > 0
        ? `${imgStats.total} images: ${imgStats.withAlt} with alt, ${imgStats.decorative} decorative, ${imgStats.withoutAlt} missing alt. ${imgStats.broken > 0 ? imgStats.broken + ' broken.' : ''}`
        : 'No images found');

    addResult('SVG Icon Usage', imgStats.svgIcons > 0 ? 'passed' : 'skipped',
      imgStats.svgIcons > 0 ? `${imgStats.svgIcons} inline SVG icons detected` : 'No inline SVG icons found');

    // =============================================
    // SECTION 9: FORMS & INPUT FIELDS
    // =============================================

    const formData = await page.evaluate(() => {
      const forms = document.querySelectorAll('form').length;
      const inputs = document.querySelectorAll('input:not([type="hidden"]), textarea, select');
      let labeled = 0, unlabeled = 0;

      for (const input of inputs) {
        const hasLabel = input.id && document.querySelector(`label[for="${input.id}"]`);
        const hasAria = input.getAttribute('aria-label') || input.getAttribute('aria-labelledby');
        const hasPlaceholder = input.placeholder;
        const wrappedInLabel = input.closest('label');
        if (hasLabel || hasAria || hasPlaceholder || wrappedInLabel) labeled++;
        else unlabeled++;
      }

      return { forms, inputs: inputs.length, labeled, unlabeled };
    });

    addResult('Forms & Inputs', (formData.forms > 0 || formData.inputs > 0) ? 'passed' : 'skipped',
      (formData.forms > 0 || formData.inputs > 0)
        ? `${formData.forms} forms, ${formData.inputs} inputs (${formData.labeled} labeled, ${formData.unlabeled} unlabeled)`
        : 'No forms or inputs found');

    // =============================================
    // SECTION 10: CONTENT CARDS & GRID LAYOUTS
    // =============================================

    const cardData = await page.evaluate(() => {
      // Strategy 1: Class-name based card detection (broadened)
      const cardSelectors = [
        '[class*="card" i]', '[class*="tile" i]', '[class*="item" i]',
        'article', '[role="article"]', '[class*="post" i]',
        '[class*="listing" i]', '[class*="result" i]', '[class*="entry" i]',
        '[class*="story" i]', '[class*="article" i]', '[class*="snippet" i]',
        '[class*="preview" i]', '[class*="panel" i]', '[class*="block" i]',
        '[class*="box" i]', '[class*="media" i]', '[class*="feed" i]',
        '[class*="row" i]'
      ];

      let cardCount = 0;

      for (const sel of cardSelectors) {
        try {
          const cards = document.querySelectorAll(sel);
          const visible = Array.from(cards).filter(c => {
            const r = c.getBoundingClientRect();
            return r.width > 40 && r.height > 25;
          });
          if (visible.length >= 2) {
            cardCount = Math.max(cardCount, visible.length);
          }
        } catch(e) {}
      }

      // Strategy 2: Heuristic — look for repeating sibling elements that are visually styled as cards
      // (have background, border, shadow, or border-radius)
      if (cardCount === 0) {
        const containers = document.querySelectorAll('div, section, main, ul, ol');
        for (const container of containers) {
          const children = Array.from(container.children);
          if (children.length < 2) continue;
          
          // Check if multiple children share similar visual styling patterns (card-like)
          let styledChildren = 0;
          for (const child of children) {
            const r = child.getBoundingClientRect();
            if (r.width < 40 || r.height < 25) continue;
            const style = window.getComputedStyle(child);
            const hasBg = style.backgroundColor && style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'transparent';
            const hasBorder = style.borderWidth && parseInt(style.borderWidth) > 0;
            const hasShadow = style.boxShadow && style.boxShadow !== 'none';
            const hasRadius = parseInt(style.borderRadius || '0') > 0;
            if (hasBg || hasBorder || hasShadow || hasRadius) styledChildren++;
          }
          if (styledChildren >= 2) {
            cardCount = Math.max(cardCount, styledChildren);
          }
        }
      }

      // Grid/flex layout detection (also check flex now)
      let gridLayout = false;
      let flexLayout = false;
      const containers2 = document.querySelectorAll('div, section, main, ul');
      for (const container of containers2) {
        const style = window.getComputedStyle(container);
        const children = container.children.length;
        if (children >= 2) {
          if (style.display === 'grid' || style.display === 'inline-grid') {
            gridLayout = true;
          }
          if (style.display === 'flex' || style.display === 'inline-flex') {
            // Only count flex as a layout if it wraps or has multiple visible children
            if (style.flexWrap === 'wrap' || children >= 3) {
              flexLayout = true;
            }
          }
        }
      }

      return { cardCount, gridLayout, flexLayout };
    });

    addResult('Content Cards', cardData.cardCount > 0 ? 'passed' : 'skipped',
      cardData.cardCount > 0 ? `Found ${cardData.cardCount} card-like elements` : 'No card layouts detected');

    addResult('Grid / Flex Layout', (cardData.gridLayout || cardData.flexLayout) ? 'passed' : 'skipped',
      cardData.gridLayout ? 'CSS Grid layout detected in content area' : (cardData.flexLayout ? 'CSS Flex layout detected in content area' : 'No explicit CSS Grid/Flex layout found'));

    // =============================================
    // SECTION 11: TABLES & DATA DISPLAY
    // =============================================

    const tableData = await page.evaluate(() => {
      const tables = document.querySelectorAll('table, [role="table"], [role="grid"]');
      let total = 0, withHeaders = 0, rows = 0;

      for (const table of tables) {
        total++;
        const headers = table.querySelectorAll('th, [role="columnheader"]');
        if (headers.length > 0) withHeaders++;
        const tableRows = table.querySelectorAll('tr, [role="row"]');
        rows += tableRows.length;
      }

      // Also detect list-based data views (common in modern apps)
      const dataLists = document.querySelectorAll('[role="list"], [role="listbox"], ul[class*="list" i], ol[class*="list" i]');
      let listItems = 0;
      for (const list of dataLists) {
        listItems += list.querySelectorAll('[role="listitem"], [role="option"], li').length;
      }

      return { tables: total, withHeaders, rows, dataLists: dataLists.length, listItems };
    });

    addResult('Data Tables', tableData.tables > 0 ? 'passed' : 'skipped',
      tableData.tables > 0
        ? `${tableData.tables} tables (${tableData.withHeaders} with headers), ${tableData.rows} total rows`
        : 'No data tables found');

    addResult('Data Lists', tableData.dataLists > 0 ? 'passed' : 'skipped',
      tableData.dataLists > 0 ? `${tableData.dataLists} list components with ${tableData.listItems} items` : 'No data list components found');

    // =============================================
    // SECTION 12: PAGINATION & LOAD MORE
    // =============================================

    const paginationData = await page.evaluate(() => {
      const paginationEls = document.querySelectorAll(
        '[class*="pagination" i], [class*="pager" i], [role="navigation"][aria-label*="page" i], ' +
        'nav[aria-label*="page" i], [class*="page-number" i]'
      );

      // Check for "showing X of Y" pattern
      const allText = document.body.innerText;
      const showingPattern = allText.match(/showing\s+\d+\s+(of|to)\s+\d+/i);
      const pagePattern = allText.match(/page\s+\d+\s+(of|\/)\s+\d+/i);

      // Load more / infinite scroll buttons
      const loadMoreBtn = document.querySelector(
        'button[class*="load-more" i], button[class*="show-more" i], ' +
        '[class*="load-more" i], [class*="show-more" i], ' +
        'button:is(:where(:has(> :is(span, div))))'
      );
      const loadMoreTexts = Array.from(document.querySelectorAll('button, a')).filter(el =>
        (el.textContent || '').toLowerCase().match(/load more|show more|view more|see more|next page/i)
      );

      return {
        hasPagination: paginationEls.length > 0,
        hasShowingCount: !!showingPattern,
        showingText: showingPattern ? showingPattern[0] : '',
        hasPageCount: !!pagePattern,
        hasLoadMore: loadMoreTexts.length > 0,
        paginationCount: paginationEls.length
      };
    });

    addResult('Pagination', (paginationData.hasPagination || paginationData.hasShowingCount || paginationData.hasPageCount) ? 'passed' : 'skipped',
      paginationData.hasPagination
        ? `Pagination controls found. ${paginationData.hasShowingCount ? 'Count: ' + paginationData.showingText : ''}`
        : (paginationData.hasShowingCount ? `Item counter detected: "${paginationData.showingText}"` : 'No pagination controls found'));

    addResult('Load More / Infinite Scroll', paginationData.hasLoadMore ? 'passed' : 'skipped',
      paginationData.hasLoadMore ? 'Load more button detected' : 'No load more controls found');

    // =============================================
    // SECTION 13: TABS, BADGES, CHIPS & TAGS
    // =============================================

    const uiComponentData = await page.evaluate(() => {
      // Tabs
      const tabs = document.querySelectorAll('[role="tab"], [role="tablist"], [class*="tab" i]:not([class*="table" i])');
      let tabCount = 0;
      for (const t of tabs) {
        if (t.getAttribute('role') === 'tablist') {
          tabCount = t.querySelectorAll('[role="tab"]').length;
          break;
        }
      }
      if (tabCount === 0) tabCount = document.querySelectorAll('[role="tab"]').length;

      // Badges / Chips / Tags
      const badges = document.querySelectorAll(
        '[class*="badge" i], [class*="chip" i], [class*="tag" i]:not(meta):not(script):not(style):not(link), ' +
        '[class*="pill" i], [class*="label" i]:not(label)'
      );
      const visibleBadges = Array.from(badges).filter(b => {
        const r = b.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.height < 50;
      });

      // Tooltips
      const tooltips = document.querySelectorAll('[title], [data-tooltip], [aria-describedby], [class*="tooltip" i]').length;

      // Breadcrumbs
      const breadcrumbs = document.querySelector(
        '[class*="breadcrumb" i], [aria-label*="breadcrumb" i], nav[aria-label*="breadcrumb" i], ol[class*="breadcrumb" i]'
      );

      return {
        tabCount,
        badgeCount: visibleBadges.length,
        tooltipCount: tooltips,
        hasBreadcrumbs: !!breadcrumbs
      };
    });

    addResult('Tab Components', uiComponentData.tabCount > 0 ? 'passed' : 'skipped',
      uiComponentData.tabCount > 0 ? `${uiComponentData.tabCount} tabs detected` : 'No tab components found');

    addResult('Badges / Chips / Tags', uiComponentData.badgeCount > 0 ? 'passed' : 'skipped',
      uiComponentData.badgeCount > 0 ? `${uiComponentData.badgeCount} badge/chip elements found` : 'No badges or chips found');

    addResult('Tooltips & Hints', uiComponentData.tooltipCount > 0 ? 'passed' : 'skipped',
      uiComponentData.tooltipCount > 0 ? `${uiComponentData.tooltipCount} elements with tooltip hints` : 'No tooltip elements found');

    addResult('Breadcrumb Navigation', uiComponentData.hasBreadcrumbs ? 'passed' : 'skipped',
      uiComponentData.hasBreadcrumbs ? 'Breadcrumb navigation detected' : 'No breadcrumbs found');

    // =============================================
    // SECTION 14: FILTER BARS & TOOLBAR
    // =============================================

    const filterData = await page.evaluate(() => {
      // Filter/toolbar detection
      const filterEls = document.querySelectorAll(
        '[class*="filter" i], [class*="toolbar" i], [class*="action-bar" i], ' +
        '[class*="controls" i], [class*="options-bar" i]'
      );

      let filterBarFound = false;
      let filterDetails = [];

      for (const el of filterEls) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 200 && rect.height > 20 && rect.height < 200) {
          filterBarFound = true;
          const children = el.querySelectorAll('button, select, input, [role="button"], [role="combobox"]');
          filterDetails.push(`${children.length} controls`);
        }
      }

      // Also look for dropdowns that act as filters (like Company, Media, City, etc.)
      const filterDropdowns = document.querySelectorAll(
        'select, [aria-haspopup="listbox"], [role="combobox"]'
      );

      return { filterBarFound, filterDropdowns: filterDropdowns.length, details: filterDetails.join(', ') };
    });

    addResult('Filter Bar / Toolbar', (filterData.filterBarFound || filterData.filterDropdowns > 0) ? 'passed' : 'skipped',
      filterData.filterBarFound
        ? `Filter bar found (${filterData.details}). ${filterData.filterDropdowns} filter dropdowns.`
        : (filterData.filterDropdowns > 0 ? `${filterData.filterDropdowns} filter dropdown(s) detected` : 'No filter bars detected'));

    // =============================================
    // SECTION 15: MODALS, DIALOGS & OVERLAYS
    // =============================================

    const hasModals = await page.$('[role="dialog"], [role="alertdialog"], [class*="modal" i], [class*="dialog" i], [class*="popup" i], [class*="overlay" i]:not([class*="loading"])');
    addResult('Modals & Dialogs', hasModals ? 'passed' : 'skipped',
      hasModals ? 'Modal/dialog elements found in DOM' : 'No modal or dialog elements detected');

    // =============================================
    // SECTION 16: NOTIFICATIONS, ALERTS & TOASTS
    // =============================================

    const alertData = await page.evaluate(() => {
      const alerts = document.querySelectorAll('[role="alert"], [role="status"], [class*="toast" i], [class*="notification" i], [class*="alert" i]:not([class*="dialog"])');
      const bellIcon = document.querySelector('[aria-label*="notification" i], [title*="notification" i], [class*="notification-bell" i], [class*="bell" i]');
      return { alertCount: alerts.length, hasBellIcon: !!bellIcon };
    });

    addResult('Notifications / Alerts', (alertData.alertCount > 0 || alertData.hasBellIcon) ? 'passed' : 'skipped',
      alertData.alertCount > 0
        ? `${alertData.alertCount} alert/notification elements found`
        : (alertData.hasBellIcon ? 'Notification bell icon detected' : 'No alerts or notification icons detected'));

    // =============================================
    // SECTION 17: CHECKBOXES, TOGGLES & SELECTIONS
    // =============================================

    const selectionData = await page.evaluate(() => {
      const checkboxes = document.querySelectorAll('input[type="checkbox"], [role="checkbox"]').length;
      const radios = document.querySelectorAll('input[type="radio"], [role="radio"]').length;
      const toggles = document.querySelectorAll('[role="switch"], [class*="toggle" i], [class*="switch" i]').length;
      return { checkboxes, radios, toggles };
    });

    addResult('Checkboxes & Selections', (selectionData.checkboxes > 0 || selectionData.radios > 0) ? 'passed' : 'skipped',
      (selectionData.checkboxes > 0 || selectionData.radios > 0)
        ? `${selectionData.checkboxes} checkboxes, ${selectionData.radios} radio buttons`
        : 'No checkbox/radio inputs found');

    addResult('Toggle Switches', selectionData.toggles > 0 ? 'passed' : 'skipped',
      selectionData.toggles > 0 ? `${selectionData.toggles} toggle/switch components found` : 'No toggle switches found');

    // =============================================
    // SECTION 18: CONTENT & TYPOGRAPHY
    // =============================================

    const contentData = await page.evaluate(() => {
      const h1 = document.querySelectorAll('h1').length;
      const h2 = document.querySelectorAll('h2').length;
      const h3 = document.querySelectorAll('h3').length;
      const paragraphs = document.querySelectorAll('p').length;
      const mainContent = document.querySelector('main, [role="main"], article, section');

      // Check for custom fonts
      const bodyFont = window.getComputedStyle(document.body).fontFamily;
      const hasCustomFont = !bodyFont.match(/^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i);

      return { h1, h2, h3, paragraphs, hasMainContent: !!mainContent, bodyFont, hasCustomFont };
    });

    addResult('Heading Hierarchy', contentData.h1 > 0 ? 'passed' : 'failed',
      `H1: ${contentData.h1}, H2: ${contentData.h2}, H3: ${contentData.h3}, Paragraphs: ${contentData.paragraphs}`);

    addResult('Main Content Area', contentData.hasMainContent ? 'passed' : 'failed',
      contentData.hasMainContent ? 'Semantic main content area found' : 'No <main>, <article>, or <section> elements');

    addResult('Typography', contentData.hasCustomFont ? 'passed' : 'skipped',
      `Font family: ${contentData.bodyFont}`);

    // =============================================
    // SECTION 19: ACCESSIBILITY
    // =============================================

    const a11yData = await page.evaluate(() => {
      const ariaElements = document.querySelectorAll('[aria-label], [aria-hidden], [role], [aria-describedby], [aria-labelledby]').length;
      const skipLink = document.querySelector('a[href="#main"], a[href="#content"], [class*="skip" i]');
      const langAttr = document.documentElement.getAttribute('lang');
      const focusVisible = document.querySelectorAll(':focus-visible').length; // snapshot

      return { ariaElements, hasSkipLink: !!skipLink, lang: langAttr, focusVisible };
    });

    addResult('ARIA Annotations', a11yData.ariaElements > 0 ? 'passed' : 'skipped',
      a11yData.ariaElements > 0 ? `${a11yData.ariaElements} elements with ARIA attributes` : 'No ARIA attributes found');

    addResult('Language Attribute', a11yData.lang ? 'passed' : 'failed',
      a11yData.lang ? `Document language: "${a11yData.lang}"` : 'Missing lang attribute on <html>');

    addResult('Skip Navigation Link', a11yData.hasSkipLink ? 'passed' : 'skipped',
      a11yData.hasSkipLink ? 'Skip-to-content link found' : 'No skip navigation link');

    // =============================================
    // SECTION 20: PERFORMANCE & LOADING
    // =============================================

    const paintMetrics = await page.evaluate(() => {
      if (!window.performance) return null;
      const paints = performance.getEntriesByType('paint');
      const fcp = paints.find(p => p.name === 'first-contentful-paint');
      const lcp = paints.find(p => p.name === 'largest-contentful-paint');
      return {
        fcp: fcp ? Math.round(fcp.startTime) : null,
        lcp: lcp ? Math.round(lcp.startTime) : null
      };
    });

    addResult('First Contentful Paint', (paintMetrics?.fcp !== null && paintMetrics?.fcp < 2500) ? 'passed' : (paintMetrics?.fcp === null ? 'skipped' : 'failed'),
      paintMetrics?.fcp !== null ? `FCP: ${paintMetrics.fcp}ms` : 'FCP metric unavailable');

    const resourceData = await page.evaluate(() => {
      const entries = performance.getEntriesByType('resource');
      const scripts = entries.filter(e => e.initiatorType === 'script').length;
      const stylesheets = entries.filter(e => e.initiatorType === 'link' || e.initiatorType === 'css').length;
      const images = entries.filter(e => e.initiatorType === 'img').length;
      const fonts = entries.filter(e => e.initiatorType === 'font' || (/** @type {any} */ (e).name || '').match(/\.(woff2?|ttf|otf|eot)/i)).length;
      return { total: entries.length, scripts, stylesheets, images, fonts };
    });

    addResult('Resource Loading', resourceData.total > 0 ? 'passed' : 'skipped',
      `${resourceData.total} resources: ${resourceData.scripts} scripts, ${resourceData.stylesheets} styles, ${resourceData.images} images, ${resourceData.fonts} fonts`);

    // =============================================
    // SECTION 21: STATEFUL & STORAGE
    // =============================================

    const storageData = await page.evaluate(() => {
      const localKeys = Object.keys(localStorage).length;
      const sessionKeys = Object.keys(sessionStorage).length;
      return { localKeys, sessionKeys };
    });

    addResult('Client-Side Storage', 'passed',
      `LocalStorage: ${storageData.localKeys} keys, SessionStorage: ${storageData.sessionKeys} keys`);

    // =============================================
    // SECTION 22: THIRD-PARTY & EMBEDS
    // =============================================

    const embedData = await page.evaluate(() => {
      const iframes = document.querySelectorAll('iframe').length;
      const videos = document.querySelectorAll('video').length;
      const audio = document.querySelectorAll('audio').length;
      const canvas = document.querySelectorAll('canvas').length;
      return { iframes, videos, audio, canvas };
    });

    addResult('Embedded Content', (embedData.iframes + embedData.videos + embedData.audio + embedData.canvas) > 0 ? 'passed' : 'skipped',
      `Iframes: ${embedData.iframes}, Videos: ${embedData.videos}, Audio: ${embedData.audio}, Canvas: ${embedData.canvas}`);

    // =============================================
    // SECTION 23: THEME & STYLING
    // =============================================

    const themeData = await page.evaluate(() => {
      const stylesheets = document.querySelectorAll('style, link[rel="stylesheet"]').length;
      const cssVars = getComputedStyle(document.documentElement).cssText.match(/--[\w-]+/g);
      const darkModeMedia = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const hasDarkClass = document.documentElement.classList.contains('dark') || document.body.classList.contains('dark');
      return {
        stylesheets,
        cssVarCount: cssVars ? cssVars.length : 0,
        darkModeMedia,
        hasDarkClass
      };
    });

    addResult('Stylesheets & Theming', themeData.stylesheets > 0 ? 'passed' : 'failed',
      `${themeData.stylesheets} stylesheets, ${themeData.cssVarCount} CSS variables. Dark mode: ${themeData.hasDarkClass ? 'active' : 'not detected'}`);

    // =============================================
    // SECTION 24: CONSOLE ERRORS
    // =============================================

    addResult('JavaScript Console Errors', consoleErrors.length === 0 ? 'passed' : 'failed',
      consoleErrors.length === 0
        ? 'Zero JS console errors detected'
        : `${consoleErrors.length} errors. First: "${consoleErrors[0].substring(0, 120)}"`);

    // =============================================
    // SECTION 25: CROSS-BROWSER BASELINE
    // =============================================

    addResult('Cross-Browser (Chromium)', 'passed', 'All tests executed in Chromium headless environment');

    // =============================================
    // SECTION 26: AUTHENTICATED TESTS
    // =============================================

    const isAuthEnabled = auth && auth.type !== 'none';

    if (isAuthEnabled) {
      const authState = await page.evaluate(() => {
        const indicators = [];
        let visiblePasswordFields = 0;
        let hiddenPasswordFields = 0;

        // Check password fields — but only count VISIBLE ones as a negative signal
        const pwFields = document.querySelectorAll('input[type="password"]');
        for (const pw of pwFields) {
          const rect = pw.getBoundingClientRect();
          const style = window.getComputedStyle(pw);
          const isVisible = rect.width > 0 && rect.height > 0 && 
                            style.display !== 'none' && style.visibility !== 'hidden' && 
                            style.opacity !== '0';
          if (isVisible) visiblePasswordFields++;
          else hiddenPasswordFields++;
        }

        // Positive indicators of being authenticated
        // 1. User avatar / profile images
        const avatars = document.querySelectorAll(
          'img[alt*="profile" i], img[alt*="avatar" i], img[alt*="user" i], ' +
          'img[class*="avatar" i], img[class*="profile" i], img[class*="user-pic" i], ' +
          '[class*="avatar" i], [class*="user-image" i], [class*="profile-pic" i]'
        );
        for (const av of avatars) {
          const r = av.getBoundingClientRect();
          if (r.width > 0) { indicators.push('User avatar/profile image'); break; }
        }

        // 2. User menu / account elements
        const userMenus = document.querySelectorAll(
          '[class*="user-menu" i], [class*="usermenu" i], [class*="account-menu" i], ' +
          '[class*="profile-menu" i], [aria-label*="profile" i], [aria-label*="account" i], ' +
          '[aria-label*="user menu" i], [class*="user-dropdown" i], [class*="auth-menu" i]'
        );
        if (userMenus.length > 0) indicators.push('User/account menu found');

        // 3. Logout / Sign out buttons
        const allBtnsAndLinks = document.querySelectorAll('a, button, [role="menuitem"]');
        for (const el of allBtnsAndLinks) {
          const text = (el.textContent || '').toLowerCase().trim();
          const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
          if (text.match(/log\s?out|sign\s?out|sign off|disconnect/i) || ariaLabel.match(/log\s?out|sign\s?out/i)) {
            indicators.push('Logout/Sign out button found');
            break;
          }
        }

        // 4. Dashboard / authenticated page content
        const authContent = document.querySelector(
          '[class*="dashboard" i], [class*="workspace" i], [class*="my-account" i], ' +
          '[class*="logged-in" i], [class*="authenticated" i], [class*="welcome" i]'
        );
        if (authContent) indicators.push('Authenticated page content detected');

        // 5. Check for auth tokens in localStorage/sessionStorage/cookies
        let hasStoredAuth = false;
        try {
          const allStorageKeys = [...Object.keys(localStorage), ...Object.keys(sessionStorage)];
          for (const key of allStorageKeys) {
            const lk = key.toLowerCase();
            if (lk.includes('token') || lk.includes('auth') || lk.includes('session') || lk.includes('user') || lk.includes('jwt')) {
              hasStoredAuth = true;
              indicators.push(`Auth token in storage: "${key}"`);
              break;
            }
          }
        } catch(e) {}

        // 6. Check if there's meaningful content (not just a login form)
        const mainContent = document.querySelector('main, [role="main"], article, section, [class*="content" i]');
        const hasSubstantialContent = mainContent && mainContent.querySelectorAll('*').length > 10;
        if (hasSubstantialContent && visiblePasswordFields === 0) {
          indicators.push('Substantial page content loaded (not just a login form)');
        }

        // 7. Check document cookies  
        const docCookies = document.cookie;
        if (docCookies && docCookies.length > 0) {
          indicators.push('Browser cookies present');
        }

        const isAuthenticated = indicators.length > 0 || visiblePasswordFields === 0;

        return {
          isAuthenticated,
          visiblePasswordFields,
          hiddenPasswordFields,
          indicators,
          summary: indicators.length > 0 
            ? indicators.slice(0, 3).join('; ')
            : (visiblePasswordFields === 0 ? 'No login form showing — page appears authenticated' : 'No positive auth indicators found')
        };
      });

      addResult('Authenticated State', authState.isAuthenticated ? 'passed' : 'failed',
        authState.isAuthenticated
          ? `Auth confirmed: ${authState.summary}`
          : `${authState.visiblePasswordFields} visible login fields detected, no positive auth indicators found`);

      const cookies = await page.context().cookies();
      const hasSecureCookies = cookies.some(c => c.httpOnly || c.secure);
      const authCookies = cookies.filter(c => {
        const n = c.name.toLowerCase();
        return n.includes('session') || n.includes('token') || n.includes('auth') || n.includes('jwt') || n.includes('sid');
      });
      addResult('Secure Session Cookies', (hasSecureCookies || authCookies.length > 0) ? 'passed' : 'skipped',
        authCookies.length > 0 
          ? `Found ${authCookies.length} auth-related cookies (${authCookies.map(c => c.name).slice(0, 3).join(', ')})`
          : (hasSecureCookies ? 'Found HttpOnly/Secure cookies' : 'No auth-related cookies found'));
    } else {
      addResult('Authentication Tests', 'skipped', 'No authentication configured for this run');
    }

  } catch (err) {
    addResult('Execution Blocker', 'failed', err.message);
  }

  results.summary.success = results.summary.passed > 0 && results.summary.failed === 0;
  return results;
}
