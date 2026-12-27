import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const BASE = process.env.FUEL_BASE_URL || 'http://127.0.0.1:4321';
const ARTIFACTS = '/opt/cursor/artifacts';
const PAGE = `${BASE}/pl/kalkulator-paliwa/`;

const results = [];
const fail = (name, detail) => {
  results.push({ name, ok: false, detail });
  console.error(`FAIL  ${name}: ${detail}`);
};
const pass = (name, detail = '') => {
  results.push({ name, ok: true, detail });
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
};

async function waitForServer(url, attempts = 40) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 404) return true;
    } catch {
      // preview is still starting
    }
    await delay(250);
  }
  return false;
}

async function ensurePreview() {
  if (await waitForServer(`${BASE}/pl/kalkulator-paliwa/`, 4)) return null;
  const child = spawn('npx', ['astro', 'preview', '--host', '127.0.0.1', '--port', '4321'], {
    stdio: 'pipe',
    env: process.env
  });
  const ready = await waitForServer(`${BASE}/pl/kalkulator-paliwa/`);
  if (!ready) {
    child.kill('SIGTERM');
    throw new Error('astro preview did not start');
  }
  return child;
}

async function collectPageErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

async function assertNoOverflow(page, label) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const header = document.querySelector('.site-header');
    const nav = document.querySelector('.desktop-nav');
    const headerBox = header?.getBoundingClientRect();
    const navWrap = nav && getComputedStyle(nav).display !== 'none'
      ? nav.scrollWidth > nav.clientWidth + 1 || nav.getBoundingClientRect().height > 40
      : false;
    return {
      page: doc.scrollWidth > doc.clientWidth + 1,
      header: header ? header.scrollWidth > header.clientWidth + 1 : false,
      headerOverflowX: headerBox ? headerBox.right > window.innerWidth + 1 : false,
      navWrap
    };
  });
  if (overflow.page || overflow.header || overflow.headerOverflowX || overflow.navWrap) {
    fail(`${label} overflow/header`, JSON.stringify(overflow));
  } else {
    pass(`${label} overflow/header`);
  }
}

async function setSession(page, { minutes, discipline, intensity, conditions }) {
  await page.locator('#czas_min').evaluate((el, value) => {
    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, minutes);
  await page.locator(`[data-group="dyscyplina"] [data-value="${discipline}"]`).click();
  await page.locator(`[data-group="intensywnosc"] [data-value="${intensity}"]`).click();
  await page.locator(`[data-group="warunki"] [data-value="${conditions}"]`).click();
}

const preview = await ensurePreview();
await mkdir(ARTIFACTS, { recursive: true });
const browser = await chromium.launch();

try {
  for (const viewport of [
    { name: '360x800', width: 360, height: 800 },
    { name: '390x844', width: 390, height: 844 },
    { name: '1440x900', width: 1440, height: 900 }
  ]) {
    const page = await browser.newPage({ viewport });
    const errors = await collectPageErrors(page);
    await page.goto(PAGE, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, viewport.name);
    if (viewport.width < 1260) {
      await page.locator('.mobile-menu > summary').click();
      const menuText = await page.locator('.mobile-menu nav').innerText();
      if (!/Kalkulator paliwa/i.test(menuText)) fail(`${viewport.name} mobile nav`, 'missing calculator link');
      else pass(`${viewport.name} mobile nav`);
      await page.locator('.mobile-menu > summary').click();
    } else {
      const headerText = await page.locator('.site-header').innerText();
      if (/Kalkulator paliwa/i.test(headerText) && (await page.locator('.desktop-nav').evaluate((nav) => nav.scrollWidth > nav.clientWidth + 1))) {
        fail(`${viewport.name} desktop nav`, 'calculator link caused header overflow');
      } else {
        pass(`${viewport.name} desktop nav`);
      }
    }
    const footerHasLink = await page.locator('footer a[href="/pl/kalkulator-paliwa/"]').count();
    if (!footerHasLink) fail(`${viewport.name} footer`, 'missing calculator link');
    else pass(`${viewport.name} footer`);
    if (errors.length) fail(`${viewport.name} console`, errors.join(' | '));
    else pass(`${viewport.name} console`);
    await page.close();
  }

  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = await collectPageErrors(page);
  await page.goto(PAGE, { waitUntil: 'networkidle' });

  await setSession(page, { minutes: 60, discipline: 'bieg', intensity: 'spokojny', conditions: 'normalne' });
  const s1 = await page.locator('[data-fuel-kit]').innerText();
  const mealVisible = await page.locator('[data-fuel-meal]').isVisible();
  const recoveryVisible = await page.locator('[data-fuel-recovery]').isVisible();
  const saltHidden = await page.locator('[data-fuel-salt-block]').isHidden();
  if (/tylko woda/i.test(s1) && mealVisible && !recoveryVisible && saltHidden) pass('scenario 1 water only');
  else fail('scenario 1 water only', `kit="${s1}" meal=${mealVisible} recovery=${recoveryVisible} saltHidden=${saltHidden}`);

  await setSession(page, { minutes: 90, discipline: 'rower', intensity: 'umiarkowany', conditions: 'normalne' });
  const s2 = await page.locator('[data-fuel-kit]').innerText();
  if (/ID Isotonic/i.test(s2) && /HydroGel 40g/i.test(s2)) pass('scenario 2 isotonic + gel 40g');
  else fail('scenario 2 isotonic + gel 40g', s2);

  await page.setViewportSize({ width: 390, height: 844 });
  await setSession(page, { minutes: 180, discipline: 'rower', intensity: 'mocny_start', conditions: 'upal_trenazer' });
  const s3 = await page.locator('[data-fuel-calculator]').innerText();
  const caffeineVisible = await page.locator('[data-fuel-caffeine]').isVisible();
  const recovery3 = await page.locator('[data-fuel-recovery]').isVisible();
  if (
    /3× PSN Fuel Drink/i.test(s3) &&
    /HydroGel/i.test(s3) &&
    /soli kuchennej \(NaCl\)/i.test(s3) &&
    /3 miarki/i.test(s3) &&
    /4 miarki/i.test(s3) &&
    caffeineVisible &&
    recovery3
  ) pass('scenario 3 race bike kit');
  else fail('scenario 3 race bike kit', s3.slice(0, 800));

  await page.addStyleTag({ content: '.site-header{position:static !important}' });
  await page.screenshot({ path: `${ARTIFACTS}/fuel-calc-mobile.png`, fullPage: true });

  await setSession(page, { minutes: 180, discipline: 'bieg', intensity: 'mocny_start', conditions: 'normalne' });
  const defaultMax = await page.locator('[data-group="zel"] [data-value="max"]').getAttribute('aria-pressed');
  const s4max = await page.locator('[data-fuel-kit]').innerText();
  await page.locator('[data-group="zel"] [data-value="40"]').click();
  const s4forty = await page.locator('[data-fuel-kit]').innerText();
  if (defaultMax === 'true' && /HydroGel MAX 64g/i.test(s4max) && /HydroGel 40g/i.test(s4forty) && s4max !== s4forty) {
    pass('scenario 4 run gel toggle');
  } else {
    fail('scenario 4 run gel toggle', `defaultMax=${defaultMax} maxKit="${s4max}" gel40="${s4forty}"`);
  }

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('[data-fuel-copy]').click();
  await page.waitForTimeout(150);
  const copyLabel = (await page.locator('[data-fuel-copy]').textContent())?.trim();
  if (copyLabel === 'Skopiowano!') pass('copy button feedback');
  else fail('copy button feedback', copyLabel || '');

  const psnLinks = await page.locator('a[href*="psnonline.pl"]').evaluateAll((links) => links.map((a) => a.href));
  const badLinks = psnLinks.filter((href) => !href.includes('psnonline.pl') || !href.includes('utm_source=szala_coach'));
  if (psnLinks.length && !badLinks.length) pass('PSN UTM links', `${psnLinks.length} links`);
  else fail('PSN UTM links', JSON.stringify({ psnLinks, badLinks }));

  const alias = await browser.newPage();
  await alias.goto(`${BASE}/kalkulator-paliwa/`, { waitUntil: 'networkidle' });
  await alias.waitForURL('**/pl/kalkulator-paliwa/**', { timeout: 5000 });
  if (alias.url().includes('/pl/kalkulator-paliwa/')) pass('alias redirect');
  else fail('alias redirect', alias.url());
  await alias.close();

  if (errors.length) fail('scenario console', errors.join(' | '));
  else pass('scenario console');
  await page.close();

  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await desktop.goto(PAGE, { waitUntil: 'networkidle' });
  await setSession(desktop, { minutes: 180, discipline: 'rower', intensity: 'mocny_start', conditions: 'upal_trenazer' });
  await desktop.addStyleTag({ content: '.site-header{position:static !important}' });
  await desktop.screenshot({ path: `${ARTIFACTS}/fuel-calc-desktop.png`, fullPage: true });
  await desktop.close();
} finally {
  await browser.close();
  if (preview) preview.kill('SIGTERM');
}

const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
