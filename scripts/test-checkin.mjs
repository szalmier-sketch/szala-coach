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
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${BASE}/checkin/`, { waitUntil: 'networkidle' });
    assert(await page.locator('#view-gate').isVisible(), 'neutral card missing');
    await page.goto(`${BASE}/checkin/?t=test123`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    assert((await page.evaluate(() => localStorage.getItem('szala_checkin_token'))) === 'test123', 'token not saved');
    await page.goto(`${BASE}/checkin/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-hub:not([hidden])');
    await page.click('#view-hub [data-logout]');
    await page.waitForSelector('#view-gate:not([hidden])');
    assert(!(await page.evaluate(() => localStorage.getItem('szala_checkin_token'))), 'logout did not clear token');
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
} finally {
  await browser.close();
  if (preview) preview.kill('SIGTERM');
}

const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
