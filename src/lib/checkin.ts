export const CHECKIN_TZ = 'Europe/Warsaw';
export const TOKEN_KEY = 'szala_checkin_token';
export const INSTALL_TIP_KEY = 'szala_checkin_install_dismissed';

export function extractCheckinToken(raw: string): string {
  const value = raw.trim();
  if (!value) return '';

  const queryMatch = value.match(/[?&]t=([^&#]*)/i);
  if (queryMatch) {
    try {
      return decodeURIComponent(queryMatch[1].replace(/\+/g, ' ')).trim();
    } catch {
      return queryMatch[1].trim();
    }
  }

  if (/^https?:\/\//i.test(value) || value.includes('/') || value.includes('?')) {
    try {
      const url = new URL(value, 'https://szala.coach');
      return (url.searchParams.get('t') || '').trim();
    } catch {
      return '';
    }
  }

  return value;
}

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type DayKey = (typeof DAY_KEYS)[number];

export const DAY_STATUSES = ['flex', 'limited', 'off', 'trip'] as const;
export type DayStatus = (typeof DAY_STATUSES)[number];

export type SleepTpStatus = 'matches' | 'mismatch' | 'no_data';
export type AvailabilityMode = 'all_flex' | 'all_trip' | 'previous' | 'custom' | 'flexible';
export type HealthStatus = 'ok' | 'issue';
export type WeekChoice = 'upcoming' | 'current';
export type HubTab = 'checkin' | 'goals' | 'summary' | 'knowledge';
export type TrendSeries = 'feeling' | 'legs' | 'sleep';

export type Availability = Record<DayKey, DayStatus>;

export const SPORT_KEYS = ['swim', 'bike', 'run', 'strength'] as const;
export type SportKey = (typeof SPORT_KEYS)[number];
export const PERIOD_STATUSES = ['unavailable', 'limited'] as const;
export type PeriodStatus = (typeof PERIOD_STATUSES)[number];

export type WeekHours = Record<DayKey, number | null>;

export interface AvailabilityPeriod {
  id: string;
  from: string;
  to: string;
  status: PeriodStatus;
  sports: SportKey[];
  hours_per_day: number | null;
  note: string;
  created_at?: string;
  updated_at?: string;
}

export interface CheckinFields {
  feeling: number;
  legs: number;
  sleep_tp_status: SleepTpStatus;
  sleep_quality: number;
  sleep_note: string;
  availability_mode: AvailabilityMode;
  availability: Availability;
  availability_note: string;
  health_status: HealthStatus;
  health_note: string;
  coach_note: string;
  resting_hr: number | null;
  body_weight: number | null;
  sleep_hours: number | null;
  stress: number | null;
  mood: number | null;
  hours: WeekHours;
  hours_total: number | null;
}

export interface CheckinAthlete {
  name: string;
  firstName: string;
}

export interface RaceGoal {
  name: string;
  date: string;
  distance?: string;
}

export interface CheckinGoals {
  raceA: RaceGoal | null;
  raceB: RaceGoal | null;
  raceC: RaceGoal | null;
  blockGoal: string;
  zonesNote: string;
  updatedAt: string;
}

export interface HistoryEntry {
  week: string;
  updatedAt: string;
  feeling: number;
  legs: number;
  sleep_tp_status: SleepTpStatus;
  sleep_quality: number;
  sleep_note: string;
  availability_mode: string;
  health_status: HealthStatus;
  health_note: string;
  coach_note: string;
  coach_feedback: string;
}

export interface PartnerOffer {
  brand: string;
  category: string;
  discountLabel: string;
  promoCode: string;
  url: string;
  notes: string;
}

export interface CheckinGetOk {
  ok: true;
  athlete: CheckinAthlete;
  week: string;
  existing: Partial<CheckinFields> | null;
  previous: Partial<CheckinFields> | null;
  goals: CheckinGoals | null;
  history: HistoryEntry[];
  partners: PartnerOffer[];
  availability_periods: AvailabilityPeriod[];
}

export interface CheckinGetErr {
  ok: false;
  error: string;
}

export type CheckinGetResponse = CheckinGetOk | CheckinGetErr;

export interface CheckinPostOk {
  ok: true;
  saved: true;
  week: string;
  updatedAt: string;
}

export const DAY_LABELS: Record<DayKey, string> = {
  mon: 'Pon',
  tue: 'Wt',
  wed: 'Śr',
  thu: 'Czw',
  fri: 'Pt',
  sat: 'Sob',
  sun: 'Nd',
};

export const DAY_STATUS_LABELS: Record<DayStatus, string> = {
  flex: 'Elastycznie',
  limited: 'Mało czasu',
  off: 'Wolne',
  trip: 'Wyjazd',
};

export const SPORT_LABELS: Record<SportKey, string> = {
  swim: 'Pływanie',
  bike: 'Rower',
  run: 'Bieg',
  strength: 'Siła',
};

export const PERIOD_STATUS_LABELS: Record<PeriodStatus, string> = {
  unavailable: 'Niedostępny',
  limited: 'Ograniczona dostępność',
};

export const FEELING_LABELS = [
  '',
  'zjazd',
  'słabo',
  'ciężko',
  'tak sobie',
  'średnio',
  'w porządku',
  'dobrze',
  'mocno',
  'bardzo dobrze',
  'świetne',
] as const;

export const LEGS_LABELS = [
  '',
  'bardzo ciężkie',
  'ciężkie',
  'zmęczone',
  'ociężałe',
  'średnio',
  'w porządku',
  'nieźle',
  'świeże',
  'lekkie',
  'bardzo świeże',
] as const;

export const SLEEP_LABELS = [
  '',
  'fatalny',
  'słaby',
  'niespokojny',
  'tak sobie',
  'średni',
  'w porządku',
  'dobry',
  'regenerujący',
  'bardzo dobry',
  'świetny',
] as const;

export function defaultAvailability(status: DayStatus = 'flex'): Availability {
  return {
    mon: status,
    tue: status,
    wed: status,
    thu: status,
    fri: status,
    sat: status,
    sun: status,
  };
}

export function defaultHours(): WeekHours {
  return { mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null };
}

export function defaultFields(): CheckinFields {
  return {
    feeling: 7,
    legs: 7,
    sleep_tp_status: 'matches',
    sleep_quality: 7,
    sleep_note: '',
    availability_mode: 'all_flex',
    availability: defaultAvailability('flex'),
    availability_note: '',
    health_status: 'ok',
    health_note: '',
    coach_note: '',
    resting_hr: null,
    body_weight: null,
    sleep_hours: null,
    stress: null,
    mood: null,
    hours: defaultHours(),
    hours_total: null,
  };
}

export function isSportKey(value: unknown): value is SportKey {
  return SPORT_KEYS.includes(value as SportKey);
}

export function isPeriodStatus(value: unknown): value is PeriodStatus {
  return value === 'unavailable' || value === 'limited';
}

export function normalizeSports(value: unknown): SportKey[] {
  const raw = Array.isArray(value)
    ? value
    : String(value ?? '')
        .split(/[,\s]+/)
        .filter(Boolean);
  const seen = new Set<SportKey>();
  const out: SportKey[] = [];
  for (const item of raw) {
    const key = String(item).trim().toLowerCase();
    if (!isSportKey(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

export function optionalNumber(value: unknown, min: number, max: number): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return Math.round(n * 10) / 10;
}

export function normalizeHours(input: unknown): WeekHours {
  const base = defaultHours();
  if (!input || typeof input !== 'object') return base;
  const record = input as Record<string, unknown>;
  for (const key of DAY_KEYS) {
    base[key] = optionalNumber(record[key], 0, 24);
  }
  return base;
}

export function newPeriodId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizePeriod(value: unknown): AvailabilityPeriod | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = typeof record.id === 'string' ? record.id.trim() : '';
  const from = typeof record.from === 'string' ? record.from.trim() : '';
  const to = typeof record.to === 'string' ? record.to.trim() : '';
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return null;
  const status = isPeriodStatus(record.status) ? record.status : null;
  if (!status) return null;
  return {
    id,
    from,
    to,
    status,
    sports: normalizeSports(record.sports),
    hours_per_day: optionalNumber(record.hours_per_day, 0, 24),
    note: typeof record.note === 'string' ? record.note.trim() : '',
    created_at: typeof record.created_at === 'string' ? record.created_at : '',
    updated_at: typeof record.updated_at === 'string' ? record.updated_at : '',
  };
}

export function normalizePeriods(value: unknown): AvailabilityPeriod[] {
  if (!Array.isArray(value)) return [];
  return value.map(normalizePeriod).filter((item): item is AvailabilityPeriod => Boolean(item));
}

export function formatPeriodRange(from: string, to: string): string {
  if (from === to) return formatDatePl(from);
  return `${formatDatePl(from)} – ${formatDatePl(to)}`;
}

export function sportsSummary(sports: SportKey[]): string {
  if (!sports.length) return 'żadna dyscyplina';
  return sports.map((key) => SPORT_LABELS[key].toLowerCase()).join(', ');
}

export function clampScore(value: unknown, fallback = 7): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(10, Math.max(1, Math.round(n)));
}

export function isDayStatus(value: unknown): value is DayStatus {
  return DAY_STATUSES.includes(value as DayStatus);
}

export function isSleepTpStatus(value: unknown): value is SleepTpStatus {
  return value === 'matches' || value === 'mismatch' || value === 'no_data';
}

export function isAvailabilityMode(value: unknown): value is AvailabilityMode {
  return (
    value === 'all_flex' ||
    value === 'all_trip' ||
    value === 'previous' ||
    value === 'custom' ||
    value === 'flexible'
  );
}

export function isHealthStatus(value: unknown): value is HealthStatus {
  return value === 'ok' || value === 'issue';
}

export function normalizeAvailability(input: unknown, fallback: DayStatus = 'flex'): Availability {
  const base = defaultAvailability(fallback);
  if (!input || typeof input !== 'object') return base;
  const record = input as Record<string, unknown>;
  for (const key of DAY_KEYS) {
    if (isDayStatus(record[key])) base[key] = record[key];
  }
  return base;
}

export function inferAvailabilityMode(availability: Availability): AvailabilityMode {
  const values = DAY_KEYS.map((key) => availability[key]);
  if (values.every((status) => status === 'flex')) return 'all_flex';
  if (values.every((status) => status === 'trip')) return 'all_trip';
  return 'custom';
}

export function nextDayStatus(status: DayStatus): DayStatus {
  const index = DAY_STATUSES.indexOf(status);
  return DAY_STATUSES[(index + 1) % DAY_STATUSES.length];
}

export function mergeFields(partial: Partial<CheckinFields> | null | undefined): CheckinFields {
  const base = defaultFields();
  if (!partial) return base;
  const availability = normalizeAvailability(partial.availability);
  let mode = isAvailabilityMode(partial.availability_mode)
    ? partial.availability_mode
    : inferAvailabilityMode(availability);
  if (mode === 'flexible') mode = 'all_flex';
  return {
    feeling: clampScore(partial.feeling, base.feeling),
    legs: clampScore(partial.legs, base.legs),
    sleep_tp_status: isSleepTpStatus(partial.sleep_tp_status) ? partial.sleep_tp_status : base.sleep_tp_status,
    sleep_quality: clampScore(partial.sleep_quality, base.sleep_quality),
    sleep_note: typeof partial.sleep_note === 'string' ? partial.sleep_note : '',
    availability_mode: mode,
    availability,
    availability_note: typeof partial.availability_note === 'string' ? partial.availability_note : '',
    health_status: isHealthStatus(partial.health_status) ? partial.health_status : base.health_status,
    health_note: typeof partial.health_note === 'string' ? partial.health_note : '',
    coach_note: typeof partial.coach_note === 'string' ? partial.coach_note : '',
    resting_hr: optionalNumber(partial.resting_hr, 30, 220),
    body_weight: optionalNumber(partial.body_weight, 30, 250),
    sleep_hours: optionalNumber(partial.sleep_hours, 0, 16),
    stress: optionalNumber(partial.stress, 1, 10),
    mood: optionalNumber(partial.mood, 1, 10),
    hours: normalizeHours(partial.hours),
    hours_total: optionalNumber(partial.hours_total, 0, 80),
  };
}

function parseYmd(ymd: string): { y: number; m: number; d: number } {
  const [y, m, d] = ymd.split('-').map(Number);
  return { y, m, d };
}

export function warsawYmd(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CHECKIN_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function addDays(ymd: string, days: number): string {
  const { y, m, d } = parseYmd(ymd);
  return new Date(Date.UTC(y, m - 1, d + days, 12)).toISOString().slice(0, 10);
}

export function diffDays(fromYmd: string, toYmd: string): number {
  const a = parseYmd(fromYmd);
  const b = parseYmd(toYmd);
  const ms = Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d);
  return Math.round(ms / 86400000);
}

/** ISO weekday: Monday = 1 … Sunday = 7. Calendar dates are timezone-independent. */
export function weekdayMon1(ymd: string): number {
  const { y, m, d } = parseYmd(ymd);
  const utcDay = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
  return utcDay === 0 ? 7 : utcDay;
}

export function mondayOf(ymd: string): string {
  return addDays(ymd, 1 - weekdayMon1(ymd));
}

export function currentWeekMonday(now = new Date()): string {
  return mondayOf(warsawYmd(now));
}

export function upcomingWeekMonday(now = new Date()): string {
  return addDays(currentWeekMonday(now), 7);
}

export function weekMonday(choice: WeekChoice, now = new Date()): string {
  return choice === 'current' ? currentWeekMonday(now) : upcomingWeekMonday(now);
}

export function formatDayShort(ymd: string): string {
  const { y, m, d } = parseYmd(ymd);
  return new Intl.DateTimeFormat('pl-PL', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

export function formatDatePl(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
  const { y, m, d } = parseYmd(ymd);
  return new Intl.DateTimeFormat('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

export function formatAxisDate(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
  const { m, d } = parseYmd(ymd);
  return `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}`;
}

export function formatWeekRange(monday: string): string {
  return `${formatDayShort(monday)} – ${formatDayShort(addDays(monday, 6))}`;
}

function monthShortPl(ymd: string): string {
  const { y, m, d } = parseYmd(ymd);
  return new Intl.DateTimeFormat('pl-PL', {
    month: 'short',
    timeZone: 'UTC',
  })
    .format(new Date(Date.UTC(y, m - 1, d, 12)))
    .replace('.', '');
}

/** Compact Monday–Sunday label for the week switcher, e.g. `22–28 gru`. */
export function formatWeekRangeCompact(monday: string): string {
  const sunday = addDays(monday, 6);
  const start = parseYmd(monday);
  const end = parseYmd(sunday);
  if (start.m === end.m && start.y === end.y) {
    return `${start.d}–${end.d} ${monthShortPl(monday)}`;
  }
  return `${start.d} ${monthShortPl(monday)} – ${end.d} ${monthShortPl(sunday)}`;
}

export const WEEK_NAV_BACK = 12;
export const WEEK_NAV_FORWARD = 2;

export function weekNavBounds(now = new Date()): { min: string; max: string; current: string } {
  const current = currentWeekMonday(now);
  return {
    current,
    min: addDays(current, -7 * WEEK_NAV_BACK),
    max: addDays(current, 7 * WEEK_NAV_FORWARD),
  };
}

export function clampWeekMonday(week: string, now = new Date()): string {
  const monday = mondayOf(week);
  const { min, max } = weekNavBounds(now);
  if (monday < min) return min;
  if (monday > max) return max;
  return monday;
}

export function localYmd(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function raceCountdown(dateYmd: string, today = localYmd()): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateYmd)) return '';
  const days = diffDays(today, dateYmd);
  if (days < 0) return 'zrealizowany';
  if (days === 0) return 'dziś!';
  if (days === 1) return 'jutro';
  const weeks = Math.floor(days / 7);
  return weeks >= 1 ? `za ${days} dni · ${weeks} tyg.` : `za ${days} dni`;
}

export function isRacePast(dateYmd: string, today = localYmd()): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateYmd) && diffDays(today, dateYmd) < 0;
}

export function availabilitySummary(fields: CheckinFields): string {
  if (fields.availability_mode === 'all_flex' || fields.availability_mode === 'flexible') {
    return 'Cały tydzień elastycznie';
  }
  if (fields.availability_mode === 'all_trip') return 'Cały tydzień wyjazd';
  const custom = DAY_KEYS.filter((key) => fields.availability[key] !== 'flex').map(
    (key) => `${DAY_LABELS[key]}: ${DAY_STATUS_LABELS[fields.availability[key]].toLowerCase()}`,
  );
  if (custom.length === 0) return 'Cały tydzień elastycznie';
  if (custom.length === 7 && DAY_KEYS.every((key) => fields.availability[key] === fields.availability.mon)) {
    return `Cały tydzień: ${DAY_STATUS_LABELS[fields.availability.mon].toLowerCase()}`;
  }
  return custom.join(' · ');
}

export function availabilityModeLabel(mode: string): string {
  if (mode === 'all_flex' || mode === 'flexible') return 'Elastycznie';
  if (mode === 'all_trip') return 'Wyjazd';
  if (mode === 'previous') return 'Jak w zeszłym tygodniu';
  if (mode === 'custom') return 'Dni dopasowane';
  return mode || 'Dyspozycyjność';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function normalizeRace(value: unknown): RaceGoal | null {
  const record = asRecord(value);
  if (!record) return null;
  const name = typeof record.name === 'string' ? record.name.trim() : '';
  if (!name) return null;
  return {
    name,
    date: typeof record.date === 'string' ? record.date : '',
    distance: typeof record.distance === 'string' ? record.distance : undefined,
  };
}

export function normalizeGoals(value: unknown): CheckinGoals | null {
  const record = asRecord(value);
  if (!record) return null;
  const goals: CheckinGoals = {
    raceA: normalizeRace(record.raceA),
    raceB: normalizeRace(record.raceB),
    raceC: normalizeRace(record.raceC),
    blockGoal: typeof record.blockGoal === 'string' ? record.blockGoal.trim() : '',
    zonesNote: typeof record.zonesNote === 'string' ? record.zonesNote.trim() : '',
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : '',
  };
  if (!goals.raceA && !goals.raceB && !goals.raceC && !goals.blockGoal && !goals.zonesNote) return null;
  return goals;
}

export function normalizePartners(value: unknown): PartnerOffer[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      const record = asRecord(item);
      if (!record) return null;
      const brand = typeof record.brand === 'string' ? record.brand.trim() : '';
      if (!brand) return null;
      return {
        brand,
        category: typeof record.category === 'string' ? record.category.trim() : '',
        discountLabel: typeof record.discountLabel === 'string' ? record.discountLabel.trim() : '',
        promoCode: typeof record.promoCode === 'string' ? record.promoCode.trim() : '',
        url: typeof record.url === 'string' ? record.url.trim() : '',
        notes: typeof record.notes === 'string' ? record.notes.trim() : '',
      } satisfies PartnerOffer;
    })
    .filter((item): item is PartnerOffer => Boolean(item));
}

export function normalizeHistory(value: unknown): HistoryEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      const record = asRecord(item);
      if (!record || typeof record.week !== 'string') return null;
      return {
        week: record.week,
        updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : '',
        feeling: clampScore(record.feeling, 0) || 0,
        legs: clampScore(record.legs, 0) || 0,
        sleep_tp_status: isSleepTpStatus(record.sleep_tp_status) ? record.sleep_tp_status : 'matches',
        sleep_quality: clampScore(record.sleep_quality, 0) || 0,
        sleep_note: typeof record.sleep_note === 'string' ? record.sleep_note : '',
        availability_mode: typeof record.availability_mode === 'string' ? record.availability_mode : '',
        health_status: isHealthStatus(record.health_status) ? record.health_status : 'ok',
        health_note: typeof record.health_note === 'string' ? record.health_note : '',
        coach_note: typeof record.coach_note === 'string' ? record.coach_note : '',
        coach_feedback: typeof record.coach_feedback === 'string' ? record.coach_feedback : '',
      } satisfies HistoryEntry;
    })
    .filter((item): item is HistoryEntry => Boolean(item))
    .slice(0, 8);
}

export function normalizeGetOk(raw: unknown, fallbackWeek: string): CheckinGetOk | CheckinGetErr {
  const record = asRecord(raw);
  if (!record) return { ok: false, error: 'invalid_response' };
  if (record.ok !== true) {
    return { ok: false, error: typeof record.error === 'string' ? record.error : 'invalid_response' };
  }
  const athlete = asRecord(record.athlete) || {};
  return {
    ok: true,
    athlete: {
      name: typeof athlete.name === 'string' ? athlete.name : '',
      firstName: typeof athlete.firstName === 'string' ? athlete.firstName : '',
    },
    week: typeof record.week === 'string' && record.week ? record.week : fallbackWeek,
    existing: asRecord(record.existing) as Partial<CheckinFields> | null,
    previous: asRecord(record.previous) as Partial<CheckinFields> | null,
    goals: normalizeGoals(record.goals),
    history: normalizeHistory(record.history),
    partners: normalizePartners(record.partners),
    availability_periods: normalizePeriods(record.availability_periods),
  };
}

export function historyAverages(history: HistoryEntry[]) {
  const logged = history.filter((item) => item.feeling || item.legs || item.sleep_quality);
  const avg = (key: 'feeling' | 'legs' | 'sleep_quality') => {
    const values = logged.map((item) => item[key]).filter((n) => n >= 1);
    if (!values.length) return null;
    return Math.round((values.reduce((sum, n) => sum + n, 0) / values.length) * 10) / 10;
  };
  return {
    weeks: logged.length,
    feeling: avg('feeling'),
    legs: avg('legs'),
    sleep: avg('sleep_quality'),
  };
}

export function upsertHistory(history: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const next = history.filter((item) => item.week !== entry.week);
  next.unshift(entry);
  return next.slice(0, 8);
}

export function withQuery(base: string, params: Record<string, string>): string {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
}

async function fetchWithTimeout(url: string, init: RequestInit, ms = 12000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchCheckin(
  apiUrl: string,
  token: string,
  week: string,
): Promise<CheckinGetResponse> {
  const response = await fetchWithTimeout(withQuery(apiUrl, { t: token, week }), {
    method: 'GET',
    redirect: 'follow',
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('network');
  return normalizeGetOk(await response.json(), week);
}

export async function saveCheckin(
  apiUrl: string,
  body: CheckinFields & { token: string; week: string },
): Promise<CheckinPostOk> {
  const response = await fetchWithTimeout(apiUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('network');
  const data = (await response.json()) as CheckinPostOk | CheckinGetErr;
  if (!data || data.ok !== true) throw new Error('save_failed');
  return data;
}

export async function saveAvailabilityPeriod(
  apiUrl: string,
  body: { token: string } & AvailabilityPeriod,
): Promise<AvailabilityPeriod> {
  const response = await fetchWithTimeout(apiUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'save_availability',
      token: body.token,
      id: body.id,
      from: body.from,
      to: body.to,
      status: body.status,
      sports: body.sports,
      hours_per_day: body.hours_per_day,
      note: body.note,
    }),
  });
  if (!response.ok) throw new Error('network');
  const data = (await response.json()) as { ok?: boolean; period?: unknown };
  const period = normalizePeriod(data?.period);
  if (!data || data.ok !== true || !period) throw new Error('save_failed');
  return period;
}

export async function deleteAvailabilityPeriod(apiUrl: string, token: string, id: string): Promise<void> {
  const response = await fetchWithTimeout(apiUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'delete_availability', token, id }),
  });
  if (!response.ok) throw new Error('network');
  const data = (await response.json()) as { ok?: boolean };
  if (!data || data.ok !== true) throw new Error('delete_failed');
}

function demoHistory(currentMonday: string): HistoryEntry[] {
  const rows: Array<Omit<HistoryEntry, 'week' | 'updatedAt'>> = [
    {
      feeling: 8,
      legs: 7,
      sleep_tp_status: 'matches',
      sleep_quality: 8,
      sleep_note: '',
      availability_mode: 'flexible',
      health_status: 'ok',
      health_note: '',
      coach_note: 'Weekend spokojniejszy, basen był otwarty.',
      coach_feedback: 'Dobre nogi po spokojniejszym weekendzie. Zostawiamy objętość, dokładamy jeden akcent progowy.',
    },
    {
      feeling: 6,
      legs: 5,
      sleep_tp_status: 'mismatch',
      sleep_quality: 6,
      sleep_note: 'Dwie krótkie noce przez pracę.',
      availability_mode: 'custom',
      health_status: 'ok',
      health_note: '',
      coach_note: '',
      coach_feedback: '',
    },
    {
      feeling: 7,
      legs: 7,
      sleep_tp_status: 'matches',
      sleep_quality: 7,
      sleep_note: '',
      availability_mode: 'flexible',
      health_status: 'ok',
      health_note: '',
      coach_note: '',
      coach_feedback: 'Trzymaj sen powyżej 7 godzin. Jakość sesji jest ważniejsza niż dokładanie kilometrów.',
    },
    {
      feeling: 5,
      legs: 6,
      sleep_tp_status: 'no_data',
      sleep_quality: 5,
      sleep_note: 'Zegarek nie zapisał snu.',
      availability_mode: 'flexible',
      health_status: 'issue',
      health_note: 'Lekki katar, bez gorączki.',
      coach_note: 'Treningi tlenowe zrobione.',
      coach_feedback: '',
    },
    {
      feeling: 7,
      legs: 8,
      sleep_tp_status: 'matches',
      sleep_quality: 8,
      sleep_note: '',
      availability_mode: 'all_trip',
      health_status: 'ok',
      health_note: '',
      coach_note: 'Wyjazd służbowy, bieganie zamiast roweru.',
      coach_feedback: '',
    },
    {
      feeling: 8,
      legs: 7,
      sleep_tp_status: 'matches',
      sleep_quality: 7,
      sleep_note: '',
      availability_mode: 'flexible',
      health_status: 'ok',
      health_note: '',
      coach_note: '',
      coach_feedback: '',
    },
  ];
  return rows.map((row, index) => ({
    ...row,
    week: addDays(currentMonday, -7 * (index + 1)),
    updatedAt: `${addDays(currentMonday, -7 * (index + 1))}T18:00:00.000Z`,
  }));
}

function demoAvailability(mode: string, week: string, currentMonday: string): Availability {
  if (week === addDays(currentMonday, -7)) {
    return {
      mon: 'flex',
      tue: 'flex',
      wed: 'limited',
      thu: 'flex',
      fri: 'flex',
      sat: 'trip',
      sun: 'off',
    };
  }
  if (mode === 'all_trip') return defaultAvailability('trip');
  return defaultAvailability('flex');
}

function historyToFields(entry: HistoryEntry, currentMonday: string): Partial<CheckinFields> {
  const availability = demoAvailability(entry.availability_mode, entry.week, currentMonday);
  return {
    feeling: entry.feeling || 7,
    legs: entry.legs || 7,
    sleep_tp_status: entry.sleep_tp_status,
    sleep_quality: entry.sleep_quality || 7,
    sleep_note: entry.sleep_note,
    availability_mode: entry.availability_mode === 'custom' ? 'custom' : entry.availability_mode === 'all_trip' ? 'all_trip' : 'all_flex',
    availability,
    availability_note: '',
    health_status: entry.health_status,
    health_note: entry.health_note,
    coach_note: entry.coach_note,
    resting_hr: 49,
    body_weight: 71.8,
    sleep_hours: 7.2,
    stress: 4,
    mood: 7,
    hours: { mon: 1.5, tue: 2, wed: 1, thu: 2, fri: 1.5, sat: 3, sun: 2 },
    hours_total: 13,
  };
}

/** Demo form values for a Monday week. Future weeks stay empty so planning starts fresh. */
export function demoFieldsForWeek(week: string, currentMonday = currentWeekMonday()): Partial<CheckinFields> | null {
  if (week > currentMonday) return null;
  if (week === currentMonday) {
    return {
      feeling: 7,
      legs: 8,
      sleep_tp_status: 'matches',
      sleep_quality: 7,
      sleep_note: '',
      availability_mode: 'all_flex',
      availability: defaultAvailability('flex'),
      availability_note: '',
      health_status: 'ok',
      health_note: '',
      coach_note: 'Bieżący tydzień: spokojny weekend i basen.',
      resting_hr: 48,
      body_weight: 72.4,
      sleep_hours: 7.5,
      stress: 3,
      mood: 8,
      hours: { mon: 1.5, tue: 2, wed: 1, thu: 2, fri: 1, sat: 3, sun: 2.5 },
      hours_total: 13,
    };
  }
  const entry = demoHistory(currentMonday).find((item) => item.week === week);
  return entry ? historyToFields(entry, currentMonday) : null;
}

export function demoAvailabilityPeriods(): AvailabilityPeriod[] {
  return [
    {
      id: 'demo-ski-jan',
      from: '2027-01-07',
      to: '2027-01-10',
      status: 'limited',
      sports: ['swim'],
      hours_per_day: 1.5,
      note: 'narty',
      created_at: '2026-12-20T10:00:00.000Z',
      updated_at: '2026-12-20T10:00:00.000Z',
    },
  ];
}

/** Local preview payload. Uses a generic placeholder name only — never a real athlete. */
export function demoCheckin(week: string, existing: Partial<CheckinFields> | null): CheckinGetOk {
  const today = warsawYmd();
  const currentMonday = currentWeekMonday();
  return {
    ok: true,
    athlete: { name: 'Jan Kowalski (Podgląd)', firstName: 'Jan' },
    week,
    existing,
    previous: demoFieldsForWeek(addDays(week, -7), currentMonday),
    goals: {
      raceA: {
        name: 'IRONMAN 70.3',
        date: addDays(today, 95),
        distance: '70.3',
      },
      raceB: {
        name: 'Półmaraton przygotowawczy',
        date: addDays(today, 38),
      },
      raceC: null,
      blockGoal: 'Ustabilizować próg na rowerze i spokojnie odbudować regularność pływania przed blokiem startowym.',
      zonesNote: 'LT1 i LT2 według ostatniego testu. Strefy traktujemy jako punkt odniesienia, nie sztywny limit.',
      updatedAt: `${today}T08:00:00.000Z`,
    },
    history: demoHistory(currentWeekMonday()),
    availability_periods: demoAvailabilityPeriods(),
    partners: [
      {
        brand: 'Przykładowy partner — Żywienie',
        category: 'Żywienie',
        discountLabel: 'Kod demo',
        promoCode: 'DEMO-SZALA',
        url: 'https://example.com/demo-zywienie',
        notes: 'Karta przykładowa do podglądu układu i przycisku kopiowania. To nie jest prawdziwa zniżka.',
      },
      {
        brand: 'Przykładowy partner — Sprzęt',
        category: 'Sprzęt',
        discountLabel: 'Podgląd',
        promoCode: '',
        url: 'https://example.com/demo-sprzet',
        notes: 'Druga karta przykładowa bez kodu, żeby sprawdzić układ bez przycisku Kopiuj kod.',
      },
    ],
  };
}
