import {
  INSTALL_TIP_KEY,
  TOKEN_KEY,
  type CheckinFields,
  type CheckinGetOk,
} from './checkin';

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

export function readSavedToken(): string {
  try {
    return (localStorage.getItem(TOKEN_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearSessionStorage() {
  const keys = Object.keys(localStorage);
  for (const key of keys) {
    if (
      key === TOKEN_KEY ||
      key.startsWith('szala_checkin_draft_') ||
      key.startsWith('szala_checkin_cache_')
    ) {
      localStorage.removeItem(key);
    }
  }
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
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(`szala_checkin_cache_${token}_`)) continue;
      const fallback = readJson<CheckinGetOk>(key);
      if (fallback?.ok) return { ...fallback, week };
    }
  } catch {
    return null;
  }
  return null;
}

export function writeCache(token: string, week: string, payload: CheckinGetOk) {
  writeJson(cacheKey(token, week), payload);
}

export function installTipDismissed(): boolean {
  try {
    return localStorage.getItem(INSTALL_TIP_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissInstallTip() {
  localStorage.setItem(INSTALL_TIP_KEY, '1');
}

export function isStandaloneDisplay(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}
