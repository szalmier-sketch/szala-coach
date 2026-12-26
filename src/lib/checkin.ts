export const CHECKIN_TZ = 'Europe/Warsaw';

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type DayKey = (typeof DAY_KEYS)[number];

export const DAY_STATUSES = ['flex', 'limited', 'off', 'trip'] as const;
export type DayStatus = (typeof DAY_STATUSES)[number];

export type SleepTpStatus = 'matches' | 'mismatch' | 'no_data';
export type AvailabilityMode = 'all_flex' | 'all_trip' | 'previous' | 'custom';
export type HealthStatus = 'ok' | 'issue';
export type WeekChoice = 'upcoming' | 'current';

export type Availability = Record<DayKey, DayStatus>;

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
}

export interface CheckinAthlete {
  name: string;
  firstName: string;
}

export interface CheckinGetOk {
  ok: true;
  athlete: CheckinAthlete;
  week: string;
  existing: Partial<CheckinFields> | null;
  previous: Partial<CheckinFields> | null;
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
  };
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
  return value === 'all_flex' || value === 'all_trip' || value === 'previous' || value === 'custom';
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
  const mode = isAvailabilityMode(partial.availability_mode)
    ? partial.availability_mode
    : inferAvailabilityMode(availability);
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

export function formatWeekRange(monday: string): string {
  return `${formatDayShort(monday)} – ${formatDayShort(addDays(monday, 6))}`;
}

export function availabilitySummary(fields: CheckinFields): string {
  if (fields.availability_mode === 'all_flex') return 'Cały tydzień elastycznie';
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

export function withQuery(base: string, params: Record<string, string>): string {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
}

export async function fetchCheckin(
  apiUrl: string,
  token: string,
  week: string,
): Promise<CheckinGetResponse> {
  const response = await fetch(withQuery(apiUrl, { t: token, week }), {
    method: 'GET',
    redirect: 'follow',
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('network');
  return (await response.json()) as CheckinGetResponse;
}

export async function saveCheckin(
  apiUrl: string,
  body: CheckinFields & { token: string; week: string },
): Promise<CheckinPostOk> {
  const response = await fetch(apiUrl, {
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

/** Local preview payload. Uses a generic label only — never a real athlete name. */
export function demoCheckin(week: string, existing: Partial<CheckinFields> | null): CheckinGetOk {
  return {
    ok: true,
    athlete: { name: 'Zawodnik', firstName: 'Zawodnik' },
    week,
    existing,
    previous: {
      feeling: 6,
      legs: 6,
      sleep_tp_status: 'matches',
      sleep_quality: 7,
      availability_mode: 'custom',
      availability: {
        mon: 'flex',
        tue: 'flex',
        wed: 'limited',
        thu: 'flex',
        fri: 'flex',
        sat: 'trip',
        sun: 'off',
      },
      availability_note: '',
      health_status: 'ok',
    },
  };
}
