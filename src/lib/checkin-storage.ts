import {
  INSTALL_TIP_KEY,
  TOKEN_KEY,
  normalizePeriods,
  type AvailabilityPeriod,
  type CheckinFields,
  type CheckinGetOk,
} from './checkin';

export type AvailabilityQueueItem =
  | { op: 'save'; period: AvailabilityPeriod }
  | { op: 'delete'; id: string };

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

function cookieSuffix(maxAge: number) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  return `; Path=/checkin; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

function readTokenCookie(): string {
  try {
    const match = document.cookie.match(/(?:^|; )szala_checkin_token=([^;]*)/);
    if (!match) return '';
    return decodeURIComponent(match[1]).trim();
  } catch {
    return '';
  }
}

function writeTokenCookie(token: string) {
  document.cookie = `${TOKEN_KEY}=${encodeURIComponent(token)}${cookieSuffix(31536000)}`;
}

function clearTokenCookie() {
  document.cookie = `${TOKEN_KEY}=${cookieSuffix(0)}`;
}

export function readSavedToken(): string {
  try {
    const stored = (localStorage.getItem(TOKEN_KEY) || '').trim();
    if (stored) return stored;
  } catch {
    // Safari private mode can block localStorage; cookie still works.
  }
  const fromCookie = readTokenCookie();
  if (fromCookie) {
    try {
      localStorage.setItem(TOKEN_KEY, fromCookie);
    } catch {
      // Keep using the cookie when localStorage is unavailable.
    }
  }
  return fromCookie;
}

export function saveToken(token: string) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Cookie remains the fallback store.
  }
  writeTokenCookie(token);
}

export function clearSessionStorage() {
  const keys = Object.keys(localStorage);
  for (const key of keys) {
    if (
      key === TOKEN_KEY ||
      key.startsWith('szala_checkin_draft_') ||
      key.startsWith('szala_checkin_cache_') ||
      key.startsWith('szala_checkin_periods_') ||
      key.startsWith('szala_checkin_period_queue_') ||
      key.startsWith('szala_checkin_pending_')
    ) {
      localStorage.removeItem(key);
    }
  }
  clearTokenCookie();
}

export function draftKey(token: string, week: string) {
  return `szala_checkin_draft_${token}_${week}`;
}

export function cacheKey(token: string, week: string) {
  return `szala_checkin_cache_${token}_${week}`;
}

export function readDraft(token: string, week: string): CheckinFields | null {
  return readJson<CheckinFields>(draftKey(token, week));
}

export function writeDraft(token: string, week: string, fields: CheckinFields) {
  writeJson(draftKey(token, week), fields);
}

export function clearDraft(token: string, week: string) {
  localStorage.removeItem(draftKey(token, week));
}

export function readCache(token: string, week: string): CheckinGetOk | null {
  const cached = readJson<CheckinGetOk>(cacheKey(token, week));
  if (cached?.ok) return cached;
  return null;
}

export function writeCache(token: string, week: string, payload: CheckinGetOk) {
  writeJson(cacheKey(token, week), payload);
}

export function periodsKey(token: string) {
  return `szala_checkin_periods_${token}`;
}

export function periodQueueKey(token: string) {
  return `szala_checkin_period_queue_${token}`;
}

export function pendingCheckinKey(token: string, week: string) {
  return `szala_checkin_pending_${token}_${week}`;
}

export function readPeriods(token: string): AvailabilityPeriod[] {
  return normalizePeriods(readJson(periodsKey(token)));
}

export function writePeriods(token: string, periods: AvailabilityPeriod[]) {
  writeJson(periodsKey(token), periods);
}

export function readPeriodQueue(token: string): AvailabilityQueueItem[] {
  const raw = readJson<AvailabilityQueueItem[]>(periodQueueKey(token));
  if (!Array.isArray(raw)) return [];
  return raw.filter((item) => item && (item.op === 'save' || item.op === 'delete'));
}

export function writePeriodQueue(token: string, queue: AvailabilityQueueItem[]) {
  writeJson(periodQueueKey(token), queue);
}

export function enqueuePeriodSave(token: string, period: AvailabilityPeriod) {
  const queue = readPeriodQueue(token).filter((item) => !(item.op === 'save' && item.period.id === period.id) && !(item.op === 'delete' && item.id === period.id));
  queue.push({ op: 'save', period });
  writePeriodQueue(token, queue);
}

export function enqueuePeriodDelete(token: string, id: string) {
  const queue = readPeriodQueue(token).filter((item) => !(item.op === 'save' && item.period.id === id) && !(item.op === 'delete' && item.id === id));
  queue.push({ op: 'delete', id });
  writePeriodQueue(token, queue);
}

export function readPendingCheckin(token: string, week: string): CheckinFields | null {
  return readJson<CheckinFields>(pendingCheckinKey(token, week));
}

export function writePendingCheckin(token: string, week: string, fields: CheckinFields) {
  writeJson(pendingCheckinKey(token, week), fields);
}

export function clearPendingCheckin(token: string, week: string) {
  localStorage.removeItem(pendingCheckinKey(token, week));
}

export function installTipDismissed(): boolean {
  try {
    return localStorage.getItem(INSTALL_TIP_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissInstallTip() {
  try {
    localStorage.setItem(INSTALL_TIP_KEY, '1');
  } catch {
    // Private mode can block localStorage; the tip still hides for this visit.
  }
}

export function isStandaloneDisplay(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}
