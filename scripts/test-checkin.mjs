import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const BASE = process.env.CHECKIN_BASE_URL || 'http://127.0.0.1:4327';
const API_HOST = 'script.google.com';
const results = [];

function pass(name) {
  results.push({ name, ok: true });
  console.log(`PASS  ${name}`);
}

function fail(name, error) {
  results.push({ name, ok: false, error: String(error) });
  console.error(`FAIL  ${name}: ${error}`);
}

async function check(name, fn) {
  try {
    await fn();
    pass(name);
  } catch (error) {
    fail(name, error instanceof Error ? error.message : error);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const res = await fetch(url);
        if (res.ok) return resolve();
      } catch {
        // preview is still starting
      }
      if (Date.now() - start > timeoutMs) return reject(new Error(`preview did not start at ${url}`));
      setTimeout(tick, 200);
    };
    tick();
  });
}

const samplePayload = {
  ok: true,
  athlete: { name: 'Ala Testowa', firstName: 'Ala' },
  week: '2026-12-28',
  existing: {
    feeling: 6,
    legs: 5,
    sleep_tp_status: 'matches',
    sleep_quality: 7,
    availability_mode: 'all_flex',
    health_status: 'ok',
  },
  previous: {
    feeling: 7,
    legs: 6,
    availability_mode: 'custom',
    availability: { mon: 'flex', tue: 'limited', wed: 'flex', thu: 'flex', fri: 'flex', sat: 'off', sun: 'trip' },
  },
  goals: {
    raceA: { name: 'Start testowy A', date: '2027-04-01', distance: '70.3' },
    raceB: { name: 'Start testowy B', date: '2027-02-01' },
    raceC: null,
    blockGoal: 'Cel bloku testowego.',
    zonesNote: 'Notatka stref.',
    updatedAt: '2026-12-26T08:00:00.000Z',
  },
  history: [
    {
      week: '2026-12-21',
      updatedAt: '2026-12-21T18:00:00.000Z',
      feeling: 8,
      legs: 7,
      sleep_tp_status: 'matches',
      sleep_quality: 8,
      availability_mode: 'flexible',
      health_status: 'ok',
      coach_note: 'Notatka testowa',
      coach_feedback: 'Komentarz testowy',
    },
  ],
    availability_periods: [
    {
      id: 'period-ski-1',
      from: '2027-01-07',
      to: '2027-01-10',
      status: 'limited',
      sports: ['swim'],
      hours_per_day: 1.5,
      note: 'narty',
    },
  ],
  partners: [
    {
      brand: 'Partner testowy',
      category: 'Żywienie',
      discountLabel: 'Test',
      promoCode: 'TEST-CODE',
      url: 'https://example.com/partner',
      notes: 'Notatka partnera ąćęłńóśźż',
    },
  ],
};

async function mockApi(page, handler) {
  await page.route((url) => url.hostname === API_HOST, handler);
}

async function json(route, body, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

let preview = null;
if (!process.env.CHECKIN_BASE_URL) {
  preview = spawn('npx', ['astro', 'preview', '--host', '127.0.0.1', '--port', '4327'], {
    stdio: 'ignore',
  });
  await waitForServer(`${BASE}/checkin/`);
}

const browser = await chromium.launch({ headless: true });

try {
  for (const viewport of [
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    await check(`viewport ${viewport.width}x${viewport.height}: no overflow, 4 tabs, no console errors`, async () => {
      const page = await browser.newPage({ viewport });
      const errors = [];
      page.on('pageerror', (err) => errors.push(String(err)));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });
      await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#view-hub:not([hidden])');
      const metrics = await page.evaluate(() => {
        const tabs = [...document.querySelectorAll('.hub-tab')];
        return {
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          tabCount: tabs.length,
          labels: tabs.map((tab) => tab.textContent?.trim()),
          wrapped: tabs.some((tab) => tab.scrollHeight > tab.clientHeight + 2),
          visible: tabs.every((tab) => {
            const box = tab.getBoundingClientRect();
            return box.width > 0 && box.height > 0 && box.right <= window.innerWidth + 1;
          }),
        };
      });
      assert(!metrics.overflow, `horizontal overflow at ${viewport.width}`);
      assert(metrics.tabCount === 4, `expected 4 tabs, got ${metrics.tabCount}`);
      assert(metrics.labels.join('|') === 'Check-in|Cele|Podsumowania|Wiedza', `tab labels ${metrics.labels}`);
      assert(!metrics.wrapped, 'tab labels wrapped');
      assert(metrics.visible, 'a tab is clipped');
      const installVisible = await page.locator('#install-tip').isVisible();
      if (viewport.width >= 1440) {
        assert(!installVisible, 'desktop install prompt should stay hidden without beforeinstallprompt');
      } else {
        assert(installVisible, `install prompt missing at ${viewport.width}`);
        const installBox = await page.locator('#install-tip').boundingBox();
        assert(installBox && installBox.x >= 0 && installBox.x + installBox.width <= viewport.width + 1, `install prompt overflow at ${viewport.width}`);
      }
      const weekSwitch = await page.evaluate(() => {
        const range = document.querySelector('#week-range');
        const prev = document.querySelector('#week-prev');
        const next = document.querySelector('#week-next');
        const nodes = [range, prev, next].filter(Boolean);
        return {
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          wrapped: Boolean(range && (range.scrollWidth > range.clientWidth + 1 || getComputedStyle(range).whiteSpace !== 'nowrap')),
          clipped: nodes.some((node) => {
            const box = node.getBoundingClientRect();
            return box.width <= 0 || box.height <= 0 || box.right > window.innerWidth + 1 || box.left < -1;
          }),
          prevLabel: prev?.getAttribute('aria-label'),
          nextLabel: next?.getAttribute('aria-label'),
        };
      });
      assert(!weekSwitch.overflow, `week switch overflow at ${viewport.width}`);
      assert(!weekSwitch.wrapped, `week range wrapped at ${viewport.width}`);
      assert(!weekSwitch.clipped, `week switch clipped at ${viewport.width}`);
      assert(weekSwitch.prevLabel === 'Poprzedni tydzień', 'previous week aria-label missing');
      assert(weekSwitch.nextLabel === 'Następny tydzień', 'next week aria-label missing');
      for (const tab of ['goals', 'summary', 'knowledge', 'checkin']) {
        await page.click(`[data-tab="${tab}"]`);
        const stillOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        assert(!stillOverflow, `overflow after opening ${tab}`);
      }
      assert(errors.length === 0, `console/page errors: ${errors.join(' | ')}`);
      await page.close();
    });
  }

  await check('check-in sliders, sleep note, collapsed week, presets, draft reload', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.locator('#feeling').fill('9');
    assert((await page.locator('#feeling-value').textContent()) === '9', 'feeling badge did not update');
    assert(await page.locator('#sleep-note-wrap').isHidden(), 'sleep note should start hidden');
    await page.click('[data-group="sleep"][data-value="mismatch"]');
    assert(await page.locator('#sleep-note-wrap').isVisible(), 'sleep note missing on mismatch');
    await page.click('[data-group="sleep"][data-value="no_data"]');
    assert(await page.locator('#sleep-note-wrap').isVisible(), 'sleep note missing on no_data');
    await page.click('[data-group="sleep"][data-value="matches"]');
    assert(await page.locator('#sleep-note-wrap').isHidden(), 'sleep note should hide on matches');
    assert(await page.locator('#days-panel').isHidden(), 'week days should start collapsed');
    await page.click('#days-toggle');
    assert(await page.locator('#days-panel').isVisible(), 'week days did not expand');
    await page.click('[data-group="availability"][data-value="all_trip"]');
    assert((await page.locator('#days-summary').textContent())?.includes('wyjazd'), 'all_trip preset failed');
    await page.click('[data-group="availability"][data-value="previous"]');
    assert((await page.locator('[data-day="wed"]').getAttribute('data-status')) === 'limited', 'previous preset failed');
    await page.click('[data-group="availability"][data-value="all_flex"]');
    assert((await page.locator('#days-summary').textContent())?.includes('elastycznie'), 'all_flex preset failed');
    await page.locator('#coach_note').fill('Szkic testowy');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    assert((await page.locator('#coach_note').inputValue()) === 'Szkic testowy', 'draft did not survive reload');
    await page.close();
  });

  await check('mocked GET loads athlete, goals, history, partners', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mockApi(page, async (route) => {
      if (route.request().method() === 'GET') return json(route, samplePayload);
      return json(route, { ok: true, saved: true, week: samplePayload.week, updatedAt: '2026-12-26T12:00:00.000Z' });
    });
    await page.goto(`${BASE}/checkin/?t=test123`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    assert((await page.locator('#athlete-name').textContent()) === 'Ala Testowa', 'athlete name missing');
    assert((await page.locator('#feeling').inputValue()) === '6', 'existing feeling not prefilled');
    await page.click('[data-tab="goals"]');
    assert((await page.locator('#goal-a-name').textContent()) === 'Start testowy A', 'goals missing');
    await page.click('[data-tab="summary"]');
    assert((await page.locator('.history-card').count()) === 1, 'history missing');
    await page.click('[data-tab="knowledge"]');
    await page.locator('.knowledge-acc').nth(3).locator('summary').click();
    assert((await page.locator('.partner-card').count()) === 1, 'partners missing');
    await page.close();
  });

  await check('POST submit confirms, updates history, clears draft', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mockApi(page, async (route) => {
      if (route.request().method() === 'GET') return json(route, { ...samplePayload, history: [] });
      return json(route, { ok: true, saved: true, week: samplePayload.week, updatedAt: '2026-12-26T12:00:00.000Z' });
    });
    await page.goto(`${BASE}/checkin/?t=test123`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.locator('#coach_note').fill('Do zapisu');
    await page.click('#submit-btn');
    await page.waitForSelector('#view-saved:not([hidden])');
    const draftKeys = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('szala_checkin_draft_')));
    assert(draftKeys.length === 0, `draft not cleared: ${draftKeys}`);
    await page.click('[data-tab="summary"]');
    assert((await page.locator('.history-card').count()) === 1, 'history not updated after submit');
    await page.close();
  });

  await check('POST network failure keeps form and shows retry', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mockApi(page, async (route) => {
      if (route.request().method() === 'GET') return json(route, samplePayload);
      await route.abort('failed');
    });
    await page.goto(`${BASE}/checkin/?t=test123`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.locator('#feeling').fill('4');
    await page.locator('#coach_note').fill('Nie zgub tego');
    await page.click('#submit-btn');
    await page.waitForSelector('#offline-banner:not([hidden])');
    assert(await page.locator('#offline-retry').isVisible(), 'retry button missing');
    assert((await page.locator('#feeling').inputValue()) === '4', 'feeling lost after failed POST');
    assert((await page.locator('#coach_note').inputValue()) === 'Nie zgub tego', 'coach note lost after failed POST');
    await page.close();
  });

  await check('invalid token shows Polish error card', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mockApi(page, async (route) => json(route, { ok: false, error: 'invalid_token' }));
    await page.goto(`${BASE}/checkin/?t=bad-token`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-invalid:not([hidden])');
    assert((await page.locator('#view-invalid').textContent())?.includes('nieprawidłowy'), 'invalid token copy missing');
    await page.close();
  });

  await check('token persistence and logout', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mockApi(page, async (route) => json(route, samplePayload));
    await page.goto(`${BASE}/checkin/`, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      localStorage.clear();
      document.cookie = 'szala_checkin_token=; Path=/checkin; Max-Age=0; SameSite=Lax';
    });
    await page.goto(`${BASE}/checkin/`, { waitUntil: 'networkidle' });
    assert(await page.locator('#view-gate').isVisible(), 'neutral card missing');
    assert(await page.locator('#install-tip').isHidden(), 'install tip should stay hidden until the personal hub is open');
    await page.goto(`${BASE}/checkin/?t=test123`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    assert((await page.evaluate(() => localStorage.getItem('szala_checkin_token'))) === 'test123', 'token not saved');
    assert((await page.evaluate(() => document.cookie)).includes('szala_checkin_token=test123'), 'token cookie not saved');
    await page.goto(`${BASE}/checkin/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    assert(page.url().includes('t=test123'), 'saved token was not restored into the URL');
    await page.click('#view-hub [data-logout]');
    await page.waitForSelector('#view-gate:not([hidden])');
    assert(!(await page.evaluate(() => localStorage.getItem('szala_checkin_token'))), 'logout did not clear token');
    assert(!(await page.evaluate(() => document.cookie)).includes('szala_checkin_token=test123'), 'logout did not clear token cookie');
    await page.close();
  });

  await check('XSS payloads render as text', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    let alerted = false;
    page.on('dialog', async (dialog) => {
      alerted = true;
      await dialog.dismiss();
    });
    const xss = '<script>alert(1)</script> ąćęłńóśźż';
    await mockApi(page, async (route) =>
      json(route, {
        ...samplePayload,
        athlete: { name: xss, firstName: 'Ala' },
        goals: { ...samplePayload.goals, blockGoal: xss },
        history: [{ ...samplePayload.history[0], coach_feedback: xss }],
        partners: [{ ...samplePayload.partners[0], notes: xss, brand: xss }],
      }),
    );
    await page.goto(`${BASE}/checkin/?t=xss-token`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    assert((await page.locator('#athlete-name').textContent()) === xss, 'athlete name not shown as text');
    await page.click('[data-tab="goals"]');
    assert((await page.locator('#goal-block-copy').textContent()) === xss, 'blockGoal not shown as text');
    await page.click('[data-tab="summary"]');
    assert((await page.locator('.coach-feedback').textContent())?.includes(xss), 'coach_feedback not shown as text');
    await page.click('[data-tab="knowledge"]');
    await page.locator('.knowledge-acc').nth(3).locator('summary').click();
    assert((await page.locator('.partner-card').textContent())?.includes(xss), 'partner notes not shown as text');
    assert((await page.locator('script').count()) >= 1, 'page scripts missing');
    assert(!alerted, 'XSS payload executed');
    assert((await page.locator('#athlete-name script').count()) === 0, 'script node injected into athlete name');
    await page.close();
  });

  await check('Wiedza accordion and copy code', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.click('[data-tab="knowledge"]');
    const first = page.locator('.knowledge-acc').nth(0);
    const second = page.locator('.knowledge-acc').nth(1);
    assert(await first.evaluate((el) => el.open), 'first accordion should start open');
    await first.locator('summary').click();
    assert(!(await first.evaluate((el) => el.open)), 'accordion did not collapse');
    await second.locator('summary').click();
    assert(await second.evaluate((el) => el.open), 'accordion did not expand');
    await page.locator('.knowledge-acc').nth(3).locator('summary').click();
    assert((await page.locator('.partner-card').count()) === 2, 'demo partner cards missing');
    await page.click('.copy-code');
    await page.waitForFunction(() => document.querySelector('.copy-code')?.textContent === 'Skopiowano!');
    await context.close();
  });

  await check('fuel calculator updates for easy 60 min and 3 h heat', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.click('[data-tab="knowledge"]');
    await page.locator('.knowledge-acc').nth(1).locator('summary').click();
    assert((await page.locator('#fuel-carbs').textContent()) === 'Woda (0 g/h)', 'default carbs mismatch');
    assert((await page.locator('#fuel-fluids').textContent())?.includes('0,5–0,8 l/h'), 'default fluids mismatch');
    assert((await page.locator('#fuel-sodium').textContent()) === '300–600 mg/h', 'default sodium mismatch');
    assert((await page.locator('#fuel-after').textContent()) === 'Wystarczy zwykły kolejny posiłek.', 'default recovery mismatch');
    await page.click('[data-fuel="duration"][data-value="180"]');
    await page.click('[data-fuel="condition"][data-value="heat"]');
    assert((await page.locator('#fuel-carbs').textContent())?.includes('60–90 g/h'), '3 h carbs mismatch');
    assert((await page.locator('#fuel-carbs').textContent())?.includes('180–270 g'), '3 h total carbs mismatch');
    assert((await page.locator('#fuel-fluids').textContent())?.includes('0,8–1,0 l/h'), 'heat fluids mismatch');
    assert((await page.locator('#fuel-fluids').textContent())?.includes('2,4–3 l'), '3 h heat fluid total mismatch');
    assert((await page.locator('#fuel-sodium').textContent()) === '600–800 mg/h', 'heat sodium mismatch');
    assert((await page.locator('#fuel-after').textContent())?.includes('20–30 g białka'), 'long session recovery mismatch');
    await page.close();
  });

  await check('copy TP comment template', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.click('[data-tab="knowledge"]');
    await page.click('#copy-tp-template');
    await page.waitForFunction(() => document.querySelector('#copy-tp-template')?.textContent === 'Skopiowano szablon!');
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    assert(clip.includes('RPE: /10 | Nogi:'), 'template missing RPE line');
    assert(clip.includes('Paliwo: g/h, płyny: l/h'), 'template missing fuel line');
    await context.close();
  });

  await check('Cele countdown pills for future and past races', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const today = new Date();
    const ymd = (offset) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    await mockApi(page, async (route) =>
      json(route, {
        ...samplePayload,
        goals: {
          ...samplePayload.goals,
          raceA: { name: 'Start przyszły', date: ymd(10), distance: '70.3' },
          raceB: { name: 'Start jutro', date: ymd(1) },
          raceC: { name: 'Start przeszły', date: ymd(-3) },
        },
      }),
    );
    await page.goto(`${BASE}/checkin/?t=countdown-token`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.click('[data-tab="goals"]');
    assert((await page.locator('#goal-a-countdown').textContent()) === 'za 10 dni · 1 tyg.', 'future race A pill mismatch');
    const side = await page.locator('#goal-side').textContent();
    assert(side?.includes('jutro'), 'tomorrow pill missing');
    assert(side?.includes('zrealizowany'), 'past race pill missing');
    await page.close();
  });

  function warsawMonday(offsetWeeks = 0) {
    const ymd = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Warsaw',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const [year, month, day] = ymd.split('-').map(Number);
    const utcDay = new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay();
    const mondayOffset = utcDay === 0 ? -6 : 1 - utcDay;
    const monday = new Date(Date.UTC(year, month - 1, day + mondayOffset + offsetWeeks * 7, 12));
    return monday.toISOString().slice(0, 10);
  }

  await check('demo week switch loads previous week and returns with Ten tydzień', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    const current = warsawMonday(0);
    const previous = warsawMonday(-1);
    assert((await page.locator('#week-range').getAttribute('data-week')) === current, 'demo did not start on current week');
    assert(await page.locator('#week-home').isHidden(), 'Ten tydzień should stay hidden on the current week');
    assert((await page.locator('#feeling').inputValue()) === '7', 'current demo week feeling missing');
    await page.locator('#coach_note').fill('Szkic bieżącego tygodnia');
    await page.click('#week-prev');
    await page.waitForFunction((week) => document.querySelector('#week-range')?.getAttribute('data-week') === week, previous);
    assert(await page.locator('#week-home').isVisible(), 'Ten tydzień missing after previous week');
    assert((await page.locator('#feeling').inputValue()) === '8', 'previous demo week feeling missing');
    assert((await page.locator('#coach_note').inputValue()) !== 'Szkic bieżącego tygodnia', 'previous week reused the current draft');
    await page.click('#week-home');
    await page.waitForFunction((week) => document.querySelector('#week-range')?.getAttribute('data-week') === week, current);
    assert(await page.locator('#week-home').isHidden(), 'Ten tydzień stayed visible on the current week');
    assert((await page.locator('#coach_note').inputValue()) === 'Szkic bieżącego tygodnia', 'current week draft was lost');
    await page.click('#week-next');
    const next = warsawMonday(1);
    await page.waitForFunction((week) => document.querySelector('#week-range')?.getAttribute('data-week') === week, next);
    assert((await page.locator('#feeling').inputValue()) === '7', 'next demo week should open a fresh form');
    assert((await page.locator('#coach_note').inputValue()) === '', 'next demo week should start empty');
    assert(errors.length === 0, `console/page errors: ${errors.join(' | ')}`);
    await page.close();
  });

  await check('mocked week switch requests week and posts the selected Monday', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    const seenWeeks = [];
    let postedWeek = '';
    await mockApi(page, async (route) => {
      const request = route.request();
      if (request.method() === 'GET') {
        const week = new URL(request.url()).searchParams.get('week') || '';
        seenWeeks.push(week);
        const feeling = week === warsawMonday(-1) ? 4 : week === warsawMonday(1) ? 9 : 6;
        return json(route, {
          ...samplePayload,
          week,
          existing: { ...samplePayload.existing, feeling },
        });
      }
      const body = JSON.parse(request.postData() || '{}');
      postedWeek = body.week || '';
      return json(route, { ok: true, saved: true, week: postedWeek, updatedAt: '2026-12-26T12:00:00.000Z' });
    });
    await page.goto(`${BASE}/checkin/?t=week-token`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    const current = warsawMonday(0);
    const previous = warsawMonday(-1);
    const next = warsawMonday(1);
    assert(seenWeeks.includes(current), `initial GET missing week=${current}: ${seenWeeks.join(',')}`);
    await page.click('#week-prev');
    await page.waitForFunction(
      (week) =>
        document.querySelector('#week-range')?.getAttribute('data-week') === week &&
        !document.querySelector('#checkin-form')?.classList.contains('is-loading'),
      previous,
    );
    assert(seenWeeks.includes(previous), `previous GET missing week=${previous}: ${seenWeeks.join(',')}`);
    assert((await page.locator('#feeling').inputValue()) === '4', 'previous week existing data not loaded');
    assert(await page.locator('#week-home').isVisible(), 'Ten tydzień missing on mocked previous week');
    await page.click('#week-home');
    await page.waitForFunction(
      (week) =>
        document.querySelector('#week-range')?.getAttribute('data-week') === week &&
        !document.querySelector('#checkin-form')?.classList.contains('is-loading'),
      current,
    );
    assert((await page.locator('#feeling').inputValue()) === '6', 'Ten tydzień did not restore current week data');
    await page.click('#week-next');
    await page.waitForFunction(
      (week) =>
        document.querySelector('#week-range')?.getAttribute('data-week') === week &&
        !document.querySelector('#checkin-form')?.classList.contains('is-loading'),
      next,
    );
    assert(seenWeeks.includes(next), `next GET missing week=${next}: ${seenWeeks.join(',')}`);
    assert((await page.locator('#feeling').inputValue()) === '9', 'next week existing data not loaded');
    await page.locator('#coach_note').fill('Plan na kolejny tydzień');
    await page.click('#submit-btn');
    await page.waitForSelector('#view-saved:not([hidden])');
    assert(postedWeek === next, `POST week ${postedWeek} !== ${next}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert(!overflow, 'horizontal overflow after week switch');
    assert(errors.length === 0, `console/page errors: ${errors.join(' | ')}`);
    await page.close();
  });

  await check('offline pill appears and draft survives offline reload path', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.locator('#coach_note').fill('Szkic offline');
    await context.setOffline(true);
    await page.waitForSelector('#offline-pill:not([hidden])');
    assert((await page.locator('#offline-pill').textContent())?.includes('Tryb offline'), 'offline pill copy missing');
    assert((await page.locator('#coach_note').inputValue()) === 'Szkic offline', 'draft lost while offline');
    await context.setOffline(false);
    await page.waitForSelector('#offline-pill', { state: 'hidden' });
    await context.close();
  });

  await check('PWA manifest keeps the individual token for Home Screen launch', async () => {
    const staticManifest = await (await fetch(`${BASE}/checkin/manifest.webmanifest`)).json();
    assert(!staticManifest.start_url, `static start_url would drop ?t=: ${staticManifest.start_url}`);
    assert(staticManifest.scope === '/checkin/', 'manifest scope changed');
    assert(staticManifest.id === '/checkin/', 'manifest id missing');

    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mockApi(page, async (route) => json(route, samplePayload));
    await page.goto(`${BASE}/checkin/?t=pwa-token`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    assert(page.url().includes('t=pwa-token'), 'address bar lost the athlete token');
    const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
    assert(manifestHref?.includes('t=pwa-token'), `manifest href missing token: ${manifestHref}`);

    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 8000 }).catch(() => {});
    const liveManifest = await page.evaluate(async () => {
      const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href') || '/checkin/manifest.webmanifest';
      const res = await fetch(href);
      return res.json();
    });
    assert(
      !liveManifest.start_url || String(liveManifest.start_url).includes('t=pwa-token'),
      `Home Screen start_url dropped the token: ${liveManifest.start_url}`,
    );
    if (liveManifest.start_url) {
      assert(String(liveManifest.start_url).includes('/checkin/?t=pwa-token'), `unexpected start_url ${liveManifest.start_url}`);
    }
    await page.close();
  });

  await check('saved token reloads the hub after Home Screen drops ?t=', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await mockApi(page, async (route) => json(route, samplePayload));
    await page.goto(`${BASE}/checkin/?t=reload-token`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.goto(`${BASE}/checkin/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    assert((await page.locator('#athlete-name').textContent()) === 'Ala Testowa', 'hub did not reopen from saved token');
    assert(page.url().includes('t=reload-token'), 'reload without query did not restore token URL');
    await context.close();
  });

  await check('iOS-style isolated storage can recover by pasting the personal link', async () => {
    const safari = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const safariPage = await safari.newPage();
    await mockApi(safariPage, async (route) => json(route, samplePayload));
    await safariPage.goto(`${BASE}/checkin/?t=paste-token`, { waitUntil: 'networkidle' });
    await safariPage.waitForSelector('#view-hub:not([hidden])');
    await safari.close();

    const homeScreen = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await homeScreen.newPage();
    await mockApi(page, async (route) => json(route, samplePayload));
    await page.goto(`${BASE}/checkin/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-gate:not([hidden])');
    assert(await page.locator('#gate-form').isVisible(), 'paste form missing on no-token screen');
    await page.locator('#gate-link').fill('https://szala.coach/checkin/?t=paste-token');
    await page.click('#gate-form button[type="submit"]');
    await page.waitForSelector('#view-hub:not([hidden])');
    assert((await page.locator('#athlete-name').textContent()) === 'Ala Testowa', 'pasted link did not open the athlete hub');
    assert((await page.evaluate(() => localStorage.getItem('szala_checkin_token'))) === 'paste-token', 'pasted token not saved');
    assert(page.url().includes('t=paste-token'), 'pasted token not written to the URL');

    await page.click('#view-hub [data-logout]');
    await page.waitForSelector('#view-gate:not([hidden])');
    await page.locator('#gate-link').fill('bare-token');
    await mockApi(page, async (route) => json(route, samplePayload));
    await page.click('#gate-form button[type="submit"]');
    await page.waitForSelector('#view-hub:not([hidden])');
    assert((await page.evaluate(() => localStorage.getItem('szala_checkin_token'))) === 'bare-token', 'bare token paste failed');

    await page.click('#view-hub [data-logout]');
    await page.waitForSelector('#view-gate:not([hidden])');
    await page.locator('#gate-link').fill('https://szala.coach/checkin/');
    await page.click('#gate-form button[type="submit"]');
    assert(await page.locator('#gate-error').isVisible(), 'invalid paste should show an error');
    assert((await page.locator('#gate-error').textContent())?.includes('Wklej'), 'paste error copy missing');
    await homeScreen.close();
  });

  await check('cookie fallback restores the athlete when localStorage is empty', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mockApi(page, async (route) => json(route, samplePayload));
    await page.goto(`${BASE}/checkin/?t=cookie-token`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.evaluate(() => localStorage.removeItem('szala_checkin_token'));
    await page.goto(`${BASE}/checkin/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    assert((await page.evaluate(() => localStorage.getItem('szala_checkin_token'))) === 'cookie-token', 'cookie token was not copied back to localStorage');
    await page.close();
  });

  const IPHONE_UA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
  const INSTAGRAM_UA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0.0.0';
  const ANDROID_UA =
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36';

  async function fireBeforeInstallPrompt(page, outcome = 'accepted') {
    await page.evaluate((nextOutcome) => {
      const event = new Event('beforeinstallprompt');
      Object.defineProperty(event, 'prompt', {
        value: async () => {
          window.__installPromptCalls = (window.__installPromptCalls || 0) + 1;
        },
      });
      Object.defineProperty(event, 'userChoice', {
        value: Promise.resolve({ outcome: nextOutcome, platform: 'web' }),
      });
      window.dispatchEvent(event);
    }, outcome);
  }

  await check('Android beforeinstallprompt shows a 1-click Dodaj do ekranu button', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent: ANDROID_UA,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.waitForSelector('#install-tip:not([hidden])');
    assert((await page.locator('#install-tip').getAttribute('data-install-mode')) === 'android-fallback', 'Android fallback missing before native prompt');
    assert(await page.locator('#install-android-fallback').isVisible(), 'Android menu instruction missing');
    await fireBeforeInstallPrompt(page);
    await page.waitForSelector('#install-native-btn:not([hidden])');
    assert((await page.locator('#install-tip').getAttribute('data-install-mode')) === 'native', 'native install mode missing');
    assert((await page.locator('#install-native-btn').textContent()) === 'Dodaj do ekranu', 'native install button copy mismatch');
    assert(await page.locator('#install-android-fallback').isHidden(), 'fallback stayed visible with native prompt');
    assert(await page.locator('#install-ios-btn').isHidden(), 'iOS button should stay hidden on Android');
    await page.click('#install-native-btn');
    await page.waitForFunction(() => window.__installPromptCalls === 1);
    await page.waitForSelector('#install-tip', { state: 'hidden' });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert(!overflow, 'horizontal overflow after Android install prompt');
    assert(errors.length === 0, `console/page errors: ${errors.join(' | ')}`);
    await context.close();
  });

  await check('iOS Safari opens the 3-step Home Screen sheet', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent: IPHONE_UA,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.waitForSelector('#install-tip:not([hidden])');
    assert((await page.locator('#install-tip').getAttribute('data-install-mode')) === 'ios', 'iOS install mode missing');
    assert(await page.locator('#install-ios-btn').isVisible(), 'Jak dodać button missing');
    assert(await page.locator('#install-safari-tip').isHidden(), 'Safari tip should stay hidden in Safari');
    assert(await page.locator('#install-native-btn').isHidden(), 'native button should stay hidden on iOS');
    await page.click('#install-ios-btn');
    await page.waitForSelector('#install-ios-sheet:not([hidden])');
    const sheet = await page.locator('#install-ios-sheet').textContent();
    assert(sheet?.includes('Udostępnij'), 'share step missing');
    assert(sheet?.includes('Do ekranu początkowego'), 'home screen step missing');
    assert(sheet?.includes('Dodaj'), 'add step missing');
    assert((await page.locator('.install-steps svg').count()) === 3, 'expected 3 instruction icons');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert(!overflow, 'horizontal overflow with iOS install sheet');
    await page.click('#install-sheet-close');
    await page.waitForSelector('#install-ios-sheet', { state: 'hidden' });
    assert(await page.locator('#install-tip').isVisible(), 'closing the sheet should keep the install card');
    assert(errors.length === 0, `console/page errors: ${errors.join(' | ')}`);
    await context.close();
  });

  await check('iOS in-app browser asks to open the link in Safari', async () => {
    const context = await browser.newContext({
      viewport: { width: 360, height: 800 },
      userAgent: INSTAGRAM_UA,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.waitForSelector('#install-tip:not([hidden])');
    assert((await page.locator('#install-tip').getAttribute('data-install-mode')) === 'ios-inapp', 'in-app iOS mode missing');
    assert(await page.locator('#install-safari-tip').isVisible(), 'Safari tip missing in Instagram browser');
    assert((await page.locator('#install-safari-tip').textContent())?.includes('Safari'), 'Safari tip copy missing');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert(!overflow, 'horizontal overflow with in-app Safari tip');
    await context.close();
  });

  await check('install prompt dismissal persists and stays hidden in standalone', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.removeItem('szala_checkin_install_dismissed'));
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#install-tip:not([hidden])');
    await page.click('#install-tip-later');
    await page.waitForSelector('#install-tip', { state: 'hidden' });
    assert((await page.evaluate(() => localStorage.getItem('szala_checkin_install_dismissed'))) === '1', 'dismissal was not saved');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    assert(await page.locator('#install-tip').isHidden(), 'dismissed install prompt came back after reload');
    await page.close();

    const standalone = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const standalonePage = await standalone.newPage();
    await standalonePage.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (query) => {
        if (String(query).includes('display-mode: standalone')) {
          return {
            matches: true,
            media: query,
            onchange: null,
            addListener() {},
            removeListener() {},
            addEventListener() {},
            removeEventListener() {},
            dispatchEvent() {
              return false;
            },
          };
        }
        return original(query);
      };
    });
    await standalonePage.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await standalonePage.waitForSelector('#view-hub:not([hidden])');
    assert(await standalonePage.locator('#install-tip').isHidden(), 'install prompt should hide in standalone mode');
    await standalone.close();
  });

  await check('demo shows Dostępność, ski period and optional health metrics', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    assert(await page.locator('#availability-section').isVisible(), 'Dostępność section missing');
    assert((await page.locator('#availability-section h2').textContent()) === 'Dostępność', 'Dostępność heading mismatch');
    assert((await page.locator('#period-list').textContent())?.includes('narty'), 'demo ski note missing');
    assert((await page.locator('#period-list').textContent())?.toLowerCase().includes('pływanie'), 'demo swim-only period missing');
    assert((await page.locator('#resting_hr').inputValue()) === '48', 'demo resting HR missing');
    assert((await page.locator('#sleep_hours').inputValue()) === '7.5', 'demo sleep hours missing');
    assert((await page.locator('#hours_mon').inputValue()) === '1.5', 'demo Monday hours missing');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert(!overflow, 'horizontal overflow with new availability section');
    await page.close();
  });

  await check('demo can add, edit and delete an availability period', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.locator('#period-from').fill('2027-02-01');
    await page.locator('#period-to').fill('2027-02-03');
    await page.click('[data-group="period-status"][data-value="unavailable"]');
    await page.locator('#period-note').fill('wyjazd służbowy');
    await page.click('#period-save');
    await page.waitForFunction(() => document.querySelector('#period-list')?.textContent?.includes('wyjazd służbowy'));
    assert((await page.locator('#period-list').textContent())?.includes('Niedostępny'), 'unavailable status missing after add');
    await page.click('[data-period-edit]');
    await page.locator('#period-note').fill('narty poprawione');
    await page.click('#period-save');
    await page.waitForFunction(() => document.querySelector('#period-list')?.textContent?.includes('narty poprawione'));
    const before = await page.locator('.period-card').count();
    await page.locator('.period-card').last().locator('[data-period-delete]').click();
    await page.waitForFunction((count) => document.querySelectorAll('.period-card').length === count - 1, before);
    await page.close();
  });

  await check('POST includes health metrics and weekly hours', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    let posted = null;
    await mockApi(page, async (route) => {
      if (route.request().method() === 'GET') return json(route, samplePayload);
      posted = JSON.parse(route.request().postData() || '{}');
      return json(route, { ok: true, saved: true, week: samplePayload.week, updatedAt: '2026-12-26T12:00:00.000Z' });
    });
    await page.goto(`${BASE}/checkin/?t=health-token`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.locator('#resting_hr').fill('51');
    await page.locator('#body_weight').fill('70.2');
    await page.locator('#sleep_hours').fill('6.5');
    await page.locator('#stress').fill('4');
    await page.locator('#mood').fill('7');
    await page.locator('#hours_wed').fill('1');
    await page.locator('#hours_total').fill('11');
    await page.click('#submit-btn');
    await page.waitForSelector('#view-saved:not([hidden])');
    assert(posted?.resting_hr === 51, `resting_hr not posted: ${posted?.resting_hr}`);
    assert(posted?.body_weight === 70.2, `body_weight not posted: ${posted?.body_weight}`);
    assert(posted?.sleep_hours === 6.5, `sleep_hours not posted: ${posted?.sleep_hours}`);
    assert(posted?.hours?.wed === 1, `hours.wed not posted: ${JSON.stringify(posted?.hours)}`);
    assert(posted?.hours_total === 11, `hours_total not posted: ${posted?.hours_total}`);
    await page.close();
  });

  await check('offline availability period queues and sends when back online', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const saves = [];
    await mockApi(page, async (route) => {
      if (route.request().method() === 'GET') return json(route, { ...samplePayload, availability_periods: [] });
      const body = JSON.parse(route.request().postData() || '{}');
      if (body.action === 'save_availability') {
        saves.push(body);
        return json(route, {
          ok: true,
          saved: true,
          period: {
            id: body.id,
            from: body.from,
            to: body.to,
            status: body.status,
            sports: body.sports,
            hours_per_day: body.hours_per_day,
            note: body.note,
          },
        });
      }
      return json(route, { ok: true, saved: true, week: samplePayload.week, updatedAt: '2026-12-26T12:00:00.000Z' });
    });
    await page.goto(`${BASE}/checkin/?t=offline-period`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await context.setOffline(true);
    await page.waitForSelector('#offline-pill:not([hidden])');
    await page.locator('#period-from').fill('2027-01-07');
    await page.locator('#period-to').fill('2027-01-10');
    await page.click('#period-sports [data-sport="swim"]');
    await page.locator('#period-note').fill('narty');
    await page.click('#period-save');
    await page.waitForSelector('#period-queue-note:not([hidden])');
    assert((await page.locator('#period-list').textContent())?.includes('narty'), 'offline period not listed');
    const queued = await page.evaluate(() => localStorage.getItem('szala_checkin_period_queue_offline-period'));
    assert(queued && queued.includes('save'), `period was not queued: ${queued}`);
    await context.setOffline(false);
    await page.waitForFunction(() => {
      const raw = localStorage.getItem('szala_checkin_period_queue_offline-period');
      return !raw || raw === '[]';
    });
    assert(saves.length === 1, `expected one save_availability POST, got ${saves.length}`);
    assert(saves[0].note === 'narty', 'queued period note mismatch');
    assert(Array.isArray(saves[0].sports) && saves[0].sports.includes('swim'), 'queued sports missing swim');
    await context.close();
  });

  await check('appinstalled hides the install prompt', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent: ANDROID_UA,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/checkin/?demo=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#install-tip:not([hidden])');
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    await page.waitForSelector('#install-tip', { state: 'hidden' });
    await context.close();
  });
} finally {
  await browser.close();
  if (preview) preview.kill('SIGTERM');
}

const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
