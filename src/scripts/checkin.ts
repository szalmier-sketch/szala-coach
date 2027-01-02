import { checkinApiUrl } from '../config/checkin';
import {
  DAY_KEYS,
  DAY_LABELS,
  DAY_STATUS_LABELS,
  FEELING_LABELS,
  LEGS_LABELS,
  SLEEP_LABELS,
  addDays,
  availabilityModeLabel,
  availabilitySummary,
  defaultAvailability,
  clampWeekMonday,
  currentWeekMonday,
  defaultFields,
  defaultHours,
  deleteAvailabilityPeriod,
  demoAvailabilityPeriods,
  demoCheckin,
  demoFieldsForWeek,
  extractCheckinToken,
  fetchCheckin,
  formatAxisDate,
  formatDatePl,
  formatPeriodRange,
  formatWeekRange,
  formatWeekRangeCompact,
  historyAverages,
  mergeFields,
  newPeriodId,
  nextDayStatus,
  isRacePast,
  optionalNumber,
  raceCountdown,
  saveAvailabilityPeriod,
  saveCheckin,
  sportsSummary,
  upsertHistory,
  weekNavBounds,
  DAY_KEYS as HOUR_DAYS,
  PERIOD_STATUS_LABELS,
  type AvailabilityMode,
  type AvailabilityPeriod,
  type CheckinFields,
  type CheckinGetOk,
  type CheckinGoals,
  type DayKey,
  type HealthStatus,
  type HistoryEntry,
  type HubTab,
  type PartnerOffer,
  type PeriodStatus,
  type SleepTpStatus,
  type SportKey,
  type TrendSeries,
  type WeekHours,
} from '../lib/checkin';
import { fuelPlan, TP_COMMENT_TEMPLATE, type FuelCondition, type FuelDuration, type FuelIntensity } from '../lib/fuel';
import {
  resolveInstallPromptMode,
  type BeforeInstallPromptEvent,
} from '../lib/checkin-install';
import {
  clearDraft,
  clearPendingCheckin,
  clearSessionStorage,
  dismissInstallTip,
  enqueuePeriodDelete,
  enqueuePeriodSave,
  installTipDismissed,
  isStandaloneDisplay,
  readCache,
  readDraft,
  readPendingCheckin,
  readPeriodQueue,
  readPeriods,
  readSavedToken,
  saveToken,
  writeCache,
  writeDraft,
  writePendingCheckin,
  writePeriodQueue,
  writePeriods,
} from '../lib/checkin-storage';

const DEMO_TOKEN = 'demo';

let capturedInstallPrompt: BeforeInstallPromptEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    capturedInstallPrompt = event as BeforeInstallPromptEvent;
  });
}

type View = 'gate' | 'loading' | 'unconfigured' | 'invalid' | 'error' | 'hub';

function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el;
}

function input(id: string): HTMLInputElement {
  return $(id) as HTMLInputElement;
}

function textarea(id: string): HTMLTextAreaElement {
  return $(id) as HTMLTextAreaElement;
}

function setHidden(id: string, hidden: boolean) {
  $(id).hidden = hidden;
}

function setView(view: View) {
  (['gate', 'loading', 'unconfigured', 'invalid', 'error', 'hub'] as View[]).forEach((name) => {
    setHidden(`view-${name}`, name !== view);
  });
}

function scoreLabel(kind: 'feeling' | 'legs' | 'sleep', value: number): string {
  const table = kind === 'feeling' ? FEELING_LABELS : kind === 'legs' ? LEGS_LABELS : SLEEP_LABELS;
  return `${value} = ${table[value] ?? ''}`.trim();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function initCheckin() {
  const params = new URLSearchParams(location.search);
  const demo = params.get('demo') === '1';
  const urlToken = (params.get('t') || '').trim();
  const apiUrl = (document.body.dataset.checkinApi || checkinApiUrl || '').trim();

  let token = demo ? DEMO_TOKEN : urlToken || readSavedToken();
  if (!demo && token) rememberAthleteSession(token);

  let week = currentWeekMonday();
  let fields = defaultFields();
  let previous: Partial<CheckinFields> | null = null;
  let daysOpen = false;
  let athleteFirstName = '';
  let hubTab: HubTab = 'checkin';
  let goals: CheckinGoals | null = null;
  let history: HistoryEntry[] = [];
  let partners: PartnerOffer[] = [];
  let periods: AvailabilityPeriod[] = [];
  let periodStatus: PeriodStatus = 'limited';
  let periodSports: SportKey[] = [];
  let fromCache = false;
  let loadSeq = 0;
  let deferredPrompt: BeforeInstallPromptEvent | null = capturedInstallPrompt;
  let appInstalled = false;
  const seriesOn: Record<TrendSeries, boolean> = { feeling: true, legs: true, sleep: true };

  const feeling = input('feeling');
  const legs = input('legs');
  const sleepQuality = input('sleep_quality');
  const sleepNote = input('sleep_note');
  const availabilityNote = input('availability_note');
  const healthNote = input('health_note');
  const coachNote = textarea('coach_note');
  const sleepHours = input('sleep_hours');
  const restingHr = input('resting_hr');
  const bodyWeight = input('body_weight');
  const stress = input('stress');
  const mood = input('mood');
  const hoursTotal = input('hours_total');
  const form = $('checkin-form') as HTMLFormElement;
  const submitBtn = $('submit-btn') as HTMLButtonElement;

  function persistDraft() {
    if (!token) return;
    writeDraft(token, week, readForm());
  }

  function syncSlider(kind: 'feeling' | 'legs' | 'sleep', el: HTMLInputElement) {
    const value = Number(el.value);
    $(`${kind}-value`).textContent = String(value);
    $(`${kind}-label`).textContent = scoreLabel(kind, value);
    el.setAttribute('aria-valuetext', scoreLabel(kind, value));
  }

  function setPressed(group: string, value: string) {
    document.querySelectorAll<HTMLButtonElement>(`[data-group="${group}"]`).forEach((btn) => {
      const on = btn.dataset.value === value;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function renderDays() {
    DAY_KEYS.forEach((key, index) => {
      const status = fields.availability[key];
      const btn = document.querySelector<HTMLButtonElement>(`[data-day="${key}"]`);
      if (!btn) return;
      btn.dataset.status = status;
      btn.querySelector('.day-status')!.textContent = DAY_STATUS_LABELS[status];
      btn.querySelector('.day-date')!.textContent = addDays(week, index).slice(8);
      btn.setAttribute('aria-label', `${DAY_LABELS[key]}: ${DAY_STATUS_LABELS[status]}. Dotknij, aby zmienić.`);
    });
    $('days-summary').textContent = availabilitySummary(fields);
    $('days-panel').hidden = !daysOpen;
    const toggle = $('days-toggle');
    toggle.setAttribute('aria-expanded', daysOpen ? 'true' : 'false');
    toggle.textContent = daysOpen ? 'Zwiń dni (Pon–Nd) ▴' : 'Dostosuj pojedyncze dni (Pon–Nd) ▾';
  }

  function applyMode(mode: AvailabilityMode) {
    fields.availability_mode = mode;
    if (mode === 'all_flex' || mode === 'flexible') fields.availability = defaultAvailability('flex');
    if (mode === 'all_trip') fields.availability = defaultAvailability('trip');
    if (mode === 'previous' && previous) {
      const merged = mergeFields(previous);
      fields.availability = merged.availability;
      fields.availability_mode = 'previous';
      if (merged.availability_note) fields.availability_note = merged.availability_note;
    }
    setPressed('availability', mode === 'flexible' ? 'all_flex' : mode);
    availabilityNote.value = fields.availability_note;
    renderDays();
    persistDraft();
  }

  function fillForm(next: CheckinFields) {
    fields = next;
    feeling.value = String(fields.feeling);
    legs.value = String(fields.legs);
    sleepQuality.value = String(fields.sleep_quality);
    sleepNote.value = fields.sleep_note;
    availabilityNote.value = fields.availability_note;
    healthNote.value = fields.health_note;
    coachNote.value = fields.coach_note;
    sleepHours.value = fields.sleep_hours == null ? '' : String(fields.sleep_hours);
    restingHr.value = fields.resting_hr == null ? '' : String(fields.resting_hr);
    bodyWeight.value = fields.body_weight == null ? '' : String(fields.body_weight);
    stress.value = fields.stress == null ? '' : String(fields.stress);
    mood.value = fields.mood == null ? '' : String(fields.mood);
    hoursTotal.value = fields.hours_total == null ? '' : String(fields.hours_total);
    HOUR_DAYS.forEach((key) => {
      input(`hours_${key}`).value = fields.hours[key] == null ? '' : String(fields.hours[key]);
    });
    syncSlider('feeling', feeling);
    syncSlider('legs', legs);
    syncSlider('sleep', sleepQuality);
    setPressed('sleep', fields.sleep_tp_status);
    setPressed('health', fields.health_status);
    setPressed('availability', fields.availability_mode === 'flexible' ? 'all_flex' : fields.availability_mode);
    $('sleep-note-wrap').hidden = fields.sleep_tp_status === 'matches';
    $('health-note-wrap').hidden = fields.health_status !== 'issue';
    $('previous-preset').hidden = !previous;
    daysOpen = false;
    renderDays();
  }

  function readForm(): CheckinFields {
    return {
      feeling: Number(feeling.value),
      legs: Number(legs.value),
      sleep_tp_status: fields.sleep_tp_status,
      sleep_quality: Number(sleepQuality.value),
      sleep_note: fields.sleep_tp_status === 'matches' ? '' : sleepNote.value.trim(),
      availability_mode: fields.availability_mode === 'flexible' ? 'all_flex' : fields.availability_mode,
      availability: { ...fields.availability },
      availability_note: availabilityNote.value.trim(),
      health_status: fields.health_status,
      health_note: fields.health_status === 'issue' ? healthNote.value.trim() : '',
      coach_note: coachNote.value.trim(),
      resting_hr: optionalNumber(restingHr.value, 30, 220),
      body_weight: optionalNumber(bodyWeight.value, 30, 250),
      sleep_hours: optionalNumber(sleepHours.value, 0, 16),
      stress: optionalNumber(stress.value, 1, 10),
      mood: optionalNumber(mood.value, 1, 10),
      hours: readHours(),
      hours_total: optionalNumber(hoursTotal.value, 0, 80),
    };
  }

  function readHours(): WeekHours {
    const hours = defaultHours();
    HOUR_DAYS.forEach((key) => {
      hours[key] = optionalNumber(input(`hours_${key}`).value, 0, 24);
    });
    return hours;
  }

  function setTab(tab: HubTab) {
    hubTab = tab;
    document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      const on = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    setHidden('tab-checkin', tab !== 'checkin');
    setHidden('tab-goals', tab !== 'goals');
    setHidden('tab-summary', tab !== 'summary');
    setHidden('tab-knowledge', tab !== 'knowledge');
    if (tab === 'goals') renderGoals();
    if (tab === 'summary') renderSummary();
    if (tab === 'knowledge') renderPartners();
  }

  function renderPartners() {
    const empty = partners.length === 0;
    $('partners-empty').hidden = !empty;
    const list = $('partners-list');
    list.innerHTML = partners
      .map((partner, index) => {
        const href = /^https?:\/\//i.test(partner.url) ? partner.url : '';
        const link = href
          ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">Otwórz</a>`
          : '';
        const copy = partner.promoCode
          ? `<button class="copy-code" type="button" data-copy-index="${index}">Kopiuj kod</button>`
          : '';
        return `<article class="partner-card"><div class="partner-card__top"><h3>${escapeHtml(partner.brand)}</h3>${partner.category ? `<span class="partner-pill">${escapeHtml(partner.category)}</span>` : ''}${partner.discountLabel ? `<span class="partner-badge">${escapeHtml(partner.discountLabel)}</span>` : ''}</div>${partner.notes ? `<p>${escapeHtml(partner.notes)}</p>` : ''}${partner.promoCode ? `<p class="partner-code">${escapeHtml(partner.promoCode)}</p>` : ''}<div class="partner-card__actions">${link}${copy}</div></article>`;
      })
      .join('');
  }

  function renderGoals() {
    const empty = !goals;
    $('goals-empty').hidden = !empty;
    $('goals-content').hidden = empty;
    if (!goals) return;

    const raceA = goals.raceA;
    $('goal-race-a').hidden = !raceA;
    if (raceA) {
      const countdown = $('goal-a-countdown');
      countdown.textContent = raceCountdown(raceA.date);
      countdown.hidden = !raceCountdown(raceA.date);
      countdown.classList.toggle('is-past', isRacePast(raceA.date));
      $('goal-a-name').textContent = raceA.name;
      $('goal-a-date').textContent = formatDatePl(raceA.date);
      const distance = $('goal-a-distance');
      distance.hidden = !raceA.distance;
      distance.textContent = raceA.distance || '';
    }

    const side = $('goal-side');
    const extras = [
      goals.raceB ? { label: 'Start B', race: goals.raceB } : null,
      goals.raceC ? { label: 'Start C', race: goals.raceC } : null,
    ].filter((item): item is { label: string; race: NonNullable<CheckinGoals['raceB']> } => Boolean(item));
    side.innerHTML = extras
      .map(
        ({ label, race }) =>
          `<article class="goal-row"><div><strong>${escapeHtml(label)} · ${escapeHtml(race.name)}</strong><span>${escapeHtml(formatDatePl(race.date))}</span></div><em class="race-pill${isRacePast(race.date) ? ' is-past' : ''}" data-race-countdown>${escapeHtml(raceCountdown(race.date))}</em></article>`,
      )
      .join('');

    $('goal-block').hidden = !goals.blockGoal;
    $('goal-block-copy').textContent = goals.blockGoal;
    $('goal-zones').hidden = !goals.zonesNote;
    $('goal-zones-copy').textContent = goals.zonesNote;
  }

  function renderChart(rows: HistoryEntry[]) {
    const width = 320;
    const height = 168;
    const pad = { l: 22, r: 8, t: 10, b: 28 };
    const innerW = width - pad.l - pad.r;
    const innerH = height - pad.t - pad.b;
    const x = (i: number) => pad.l + (rows.length === 1 ? innerW / 2 : (i * innerW) / (rows.length - 1));
    const y = (value: number) => pad.t + ((10 - value) / 9) * innerH;
    const line = (key: 'feeling' | 'legs' | 'sleep_quality', color: string, series: TrendSeries) => {
      if (!seriesOn[series]) return '';
      const points = rows
        .map((row, i) => (row[key] >= 1 ? `${x(i).toFixed(1)},${y(row[key]).toFixed(1)}` : ''))
        .filter(Boolean);
      if (!points.length) return '';
      const dots = rows
        .map((row, i) =>
          row[key] >= 1
            ? `<circle cx="${x(i).toFixed(1)}" cy="${y(row[key]).toFixed(1)}" r="3" fill="${color}" />`
            : '',
        )
        .join('');
      return `<polyline fill="none" stroke="${color}" stroke-width="2" points="${points.join(' ')}" />${dots}`;
    };
    const guides = [1, 4, 7, 10]
      .map((tick) => {
        const yy = y(tick).toFixed(1);
        return `<line x1="${pad.l}" x2="${width - pad.r}" y1="${yy}" y2="${yy}" stroke="rgba(16,19,16,.12)" /><text x="2" y="${Number(yy) + 3}" font-size="9" fill="#5b625b">${tick}</text>`;
      })
      .join('');
    const labels = rows
      .map((row, i) => `<text x="${x(i).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="9" fill="#5b625b">${formatAxisDate(row.week)}</text>`)
      .join('');
    $('trend-chart').innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Trend samopoczucia, nóg i snu">${guides}${line('feeling', '#101310', 'feeling')}${line('legs', '#7d9500', 'legs')}${line('sleep_quality', '#1f6f78', 'sleep')}${labels}</svg>`;
  }

  function renderSummary() {
    const empty = history.length === 0;
    $('summary-empty').hidden = !empty;
    $('summary-content').hidden = empty;
    if (empty) return;

    const avg = historyAverages(history);
    $('avg-strip').innerHTML = `
      <div><strong>${avg.feeling ?? '—'}</strong><span>Samopoczucie</span></div>
      <div><strong>${avg.legs ?? '—'}</strong><span>Nogi</span></div>
      <div><strong>${avg.sleep ?? '—'}</strong><span>Sen</span></div>
      <div><strong>${avg.weeks}</strong><span>Tygodnie</span></div>
    `;

    const chronological = [...history].slice(0, 8).reverse();
    renderChart(chronological);

    $('history-list').innerHTML = history
      .map((item) => {
        const tags = [
          availabilityModeLabel(item.availability_mode),
          item.health_status === 'issue' ? item.health_note || 'Zdrowie: uwaga' : 'Zdrowie OK',
        ]
          .map((tag) => `<span class="history-tag">${escapeHtml(tag)}</span>`)
          .join('');
        const note = item.coach_note ? `<p class="checkin-hint">${escapeHtml(item.coach_note)}</p>` : '';
        const feedback = item.coach_feedback
          ? `<aside class="coach-feedback"><p class="checkin-kicker">Komentarz trenera</p><p>${escapeHtml(item.coach_feedback)}</p></aside>`
          : '';
        return `<article class="history-card"><h3>${escapeHtml(formatWeekRange(item.week))}</h3><div class="history-badges"><span class="checkin-badge">${item.feeling || '—'}</span><span class="checkin-badge">${item.legs || '—'}</span><span class="checkin-badge">${item.sleep_quality || '—'}</span></div><div class="history-tags">${tags}</div>${note}${feedback}</article>`;
      })
      .join('');
  }

  function showHub(data: CheckinGetOk, cached = false) {
    athleteFirstName = data.athlete.firstName || data.athlete.name || 'Zawodniku';
    previous = data.previous;
    goals = data.goals;
    history = data.history || [];
    partners = data.partners || [];
    periods = mergePeriodState(data.availability_periods || []);
    fromCache = cached;
    $('athlete-name').textContent = data.athlete.name || athleteFirstName;
    $('athlete-hello').textContent = `Cześć, ${athleteFirstName}`;
    week = clampWeekMonday(week);
    renderWeekChrome();
    const draft = token ? readDraft(token, week) : null;
    fillForm(draft ? mergeFields(draft) : mergeFields(data.existing));
    $('form-error').hidden = true;
    $('demo-banner').hidden = !demo;
    $('cache-note').hidden = !fromCache;
    $('offline-banner').hidden = true;
    $('checkin-form').hidden = false;
    $('checkin-form').classList.remove('is-loading');
    $('checkin-form').removeAttribute('aria-busy');
    $('view-saved').hidden = true;
    submitBtn.disabled = false;
    submitBtn.textContent = 'Wyślij check-in';
    setView('hub');
    setTab(hubTab);
    renderPeriods();
    resetPeriodForm();
    maybeShowInstallTip();
    void flushQueues();
  }

  function mergePeriodState(remote: AvailabilityPeriod[]): AvailabilityPeriod[] {
    const local = token ? readPeriods(token) : [];
    const queue = token ? readPeriodQueue(token) : [];
    const byId = new Map<string, AvailabilityPeriod>();
    remote.forEach((period) => byId.set(period.id, period));
    if (demo) {
      const stored = local.length ? local : demoAvailabilityPeriods();
      stored.forEach((period) => byId.set(period.id, period));
    } else {
      local.forEach((period) => {
        if (!byId.has(period.id)) byId.set(period.id, period);
      });
    }
    queue.forEach((item) => {
      if (item.op === 'delete') byId.delete(item.id);
      if (item.op === 'save') byId.set(item.period.id, item.period);
    });
    const next = [...byId.values()].sort((a, b) => (a.from === b.from ? a.id.localeCompare(b.id) : a.from.localeCompare(b.from)));
    if (token) writePeriods(token, next);
    return next;
  }

  function renderPeriods() {
    const list = $('period-list');
    $('periods-empty').hidden = periods.length > 0;
    const queued = token ? readPeriodQueue(token).length > 0 : false;
    $('period-queue-note').hidden = !queued;
    list.innerHTML = periods
      .map((period) => {
        const hours = period.hours_per_day == null ? '' : ` · ${period.hours_per_day} h/dzień`;
        const note = period.note ? ` · ${escapeHtml(period.note)}` : '';
        return `<article class="period-card" data-period-id="${escapeHtml(period.id)}" data-status="${period.status}"><strong>${escapeHtml(formatPeriodRange(period.from, period.to))}</strong><p>${escapeHtml(PERIOD_STATUS_LABELS[period.status])} · ${escapeHtml(sportsSummary(period.sports))}${escapeHtml(hours)}${note}</p><div class="period-card__actions"><button class="button button--outline" type="button" data-period-edit="${escapeHtml(period.id)}">Edytuj</button><button class="button button--outline" type="button" data-period-delete="${escapeHtml(period.id)}">Usuń</button></div></article>`;
      })
      .join('');
  }

  function setPeriodSports(next: SportKey[]) {
    periodSports = next;
    document.querySelectorAll<HTMLButtonElement>('#period-sports [data-sport]').forEach((btn) => {
      const on = periodSports.includes(btn.dataset.sport as SportKey);
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function resetPeriodForm() {
    input('period-id').value = '';
    input('period-from').value = '';
    input('period-to').value = '';
    input('period-hours').value = '';
    input('period-note').value = '';
    periodStatus = 'limited';
    setPressed('period-status', 'limited');
    setPeriodSports([]);
    $('period-error').hidden = true;
    $('period-save').textContent = 'Dodaj okres';
    $('period-cancel').hidden = true;
  }

  function fillPeriodForm(period: AvailabilityPeriod) {
    input('period-id').value = period.id;
    input('period-from').value = period.from;
    input('period-to').value = period.to;
    input('period-hours').value = period.hours_per_day == null ? '' : String(period.hours_per_day);
    input('period-note').value = period.note;
    periodStatus = period.status;
    setPressed('period-status', period.status);
    setPeriodSports([...period.sports]);
    $('period-error').hidden = true;
    $('period-save').textContent = 'Zapisz okres';
    $('period-cancel').hidden = false;
    $('period-form').scrollIntoView({ block: 'nearest' });
  }

  function readPeriodForm(): AvailabilityPeriod | null {
    const from = input('period-from').value;
    const to = input('period-to').value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
      $('period-error').hidden = false;
      $('period-error').textContent = 'Podaj poprawny zakres dat: od–do.';
      return null;
    }
    return {
      id: input('period-id').value.trim() || newPeriodId(),
      from,
      to,
      status: periodStatus,
      sports: [...periodSports],
      hours_per_day: optionalNumber(input('period-hours').value, 0, 24),
      note: input('period-note').value.trim(),
    };
  }

  async function persistPeriod(period: AvailabilityPeriod) {
    periods = [...periods.filter((item) => item.id !== period.id), period].sort((a, b) =>
      a.from === b.from ? a.id.localeCompare(b.id) : a.from.localeCompare(b.from),
    );
    if (token) writePeriods(token, periods);
    renderPeriods();
    resetPeriodForm();
    if (demo) return;
    if (!navigator.onLine) {
      if (token) enqueuePeriodSave(token, period);
      renderPeriods();
      return;
    }
    try {
      const saved = await saveAvailabilityPeriod(apiUrl, { token, ...period });
      periods = periods.map((item) => (item.id === period.id ? saved : item));
      if (token) writePeriods(token, periods);
      renderPeriods();
    } catch {
      if (token) enqueuePeriodSave(token, period);
      renderPeriods();
    }
  }

  async function removePeriod(id: string) {
    periods = periods.filter((item) => item.id !== id);
    if (token) writePeriods(token, periods);
    renderPeriods();
    if (demo) return;
    if (!navigator.onLine) {
      if (token) enqueuePeriodDelete(token, id);
      renderPeriods();
      return;
    }
    try {
      await deleteAvailabilityPeriod(apiUrl, token, id);
    } catch {
      if (token) enqueuePeriodDelete(token, id);
      renderPeriods();
    }
  }

  async function flushQueues() {
    if (demo || !token || !apiUrl || !navigator.onLine) return;
    const pending = readPendingCheckin(token, week);
    if (pending) {
      try {
        await saveCheckin(apiUrl, { token, week, ...mergeFields(pending) });
        clearPendingCheckin(token, week);
      } catch {
        // Keep the pending check-in until the next online flush.
      }
    }
    const queue = readPeriodQueue(token);
    if (!queue.length) return;
    const remaining: typeof queue = [];
    for (const item of queue) {
      try {
        if (item.op === 'save') await saveAvailabilityPeriod(apiUrl, { token, ...item.period });
        else await deleteAvailabilityPeriod(apiUrl, token, item.id);
      } catch {
        remaining.push(item);
      }
    }
    writePeriodQueue(token, remaining);
    renderPeriods();
  }

  function renderWeekChrome() {
    const bounds = weekNavBounds();
    $('week-range').textContent = formatWeekRangeCompact(week);
    $('week-range').setAttribute('data-week', week);
    const prev = $('week-prev') as HTMLButtonElement;
    const next = $('week-next') as HTMLButtonElement;
    prev.disabled = week <= bounds.min;
    next.disabled = week >= bounds.max;
    $('week-home').hidden = week === bounds.current;
  }

  function setFormLoading(loading: boolean) {
    form.classList.toggle('is-loading', loading);
    if (loading) form.setAttribute('aria-busy', 'true');
    else form.removeAttribute('aria-busy');
    submitBtn.disabled = loading;
  }

  function closeInstallSheet() {
    $('install-ios-sheet').hidden = true;
  }

  function hideInstallUi() {
    $('install-tip').hidden = true;
    $('install-tip').dataset.installMode = 'hidden';
    closeInstallSheet();
  }

  function maybeShowInstallTip() {
    const tip = $('install-tip');
    const mode = resolveInstallPromptMode({
      hubVisible: !$('view-hub').hidden,
      standalone: isStandaloneDisplay(),
      dismissed: installTipDismissed(),
      installed: appInstalled,
      hasNativePrompt: Boolean(deferredPrompt),
    });
    tip.dataset.installMode = mode;
    tip.hidden = mode === 'hidden';
    if (mode === 'hidden') {
      closeInstallSheet();
      return;
    }
    const native = mode === 'native';
    const ios = mode === 'ios' || mode === 'ios-inapp';
    $('install-native-btn').hidden = !native;
    $('install-ios-btn').hidden = !ios;
    $('install-android-fallback').hidden = mode !== 'android-fallback';
    $('install-safari-tip').hidden = mode !== 'ios-inapp';
    $('install-tip-copy').hidden = mode === 'android-fallback';
    if (native) {
      $('install-tip-copy').textContent = 'Jednym kliknięciem dodasz swój indywidualny link do ekranu głównego.';
    } else if (ios) {
      $('install-tip-copy').textContent = 'Na iPhonie i iPadzie dodasz check-in w trzech krokach w Safari.';
    } else {
      $('install-tip-copy').textContent = 'Twój indywidualny link otworzy się jak aplikacja, bez szukania wiadomości od trenera.';
    }
  }

  function dismissInstallUi() {
    dismissInstallTip();
    hideInstallUi();
  }

  async function loadWeek(options: { keepHub?: boolean } = {}) {
    week = clampWeekMonday(week);
    renderWeekChrome();
    const seq = ++loadSeq;
    const hubVisible = !$('view-hub').hidden;

    if (demo) {
      const existing = demoFieldsForWeek(week);
      const payload = demoCheckin(week, existing);
      const storedHistory = history.length ? history : payload.history;
      if (seq !== loadSeq) return;
      showHub({ ...payload, history: storedHistory, existing });
      return;
    }

    if (!apiUrl) {
      setView('unconfigured');
      return;
    }

    if (options.keepHub && hubVisible) setFormLoading(true);
    else setView('loading');

    try {
      const data = await fetchCheckin(apiUrl, token, week);
      if (seq !== loadSeq) return;
      if (!data.ok) {
        setFormLoading(false);
        setView(data.error === 'invalid_token' ? 'invalid' : 'error');
        return;
      }
      writeCache(token, week, data);
      showHub({ ...data, week }, false);
    } catch {
      if (seq !== loadSeq) return;
      const cached = readCache(token, week);
      if (cached) {
        showHub({ ...cached, week }, true);
        $('offline-banner').hidden = false;
        return;
      }
      if (options.keepHub && hubVisible) {
        showHub(
          {
            ok: true,
            athlete: { name: athleteFirstName, firstName: athleteFirstName },
            week,
            existing: null,
            previous: null,
            goals,
            history,
            partners,
            availability_periods: periods,
          },
          true,
        );
        $('offline-banner').hidden = false;
        return;
      }
      $('error-copy').textContent = 'Nie udało się wczytać check-inu. Sprawdź połączenie i spróbuj ponownie.';
      setView('error');
    }
  }

  function goToWeek(nextWeek: string) {
    const target = clampWeekMonday(nextWeek);
    if (target === week) return;
    persistDraft();
    week = target;
    void loadWeek({ keepHub: true });
  }

  function bindDraft(el: HTMLElement) {
    el.addEventListener('input', persistDraft);
    el.addEventListener('change', persistDraft);
  }

  feeling.addEventListener('input', () => {
    fields.feeling = Number(feeling.value);
    syncSlider('feeling', feeling);
    persistDraft();
  });
  legs.addEventListener('input', () => {
    fields.legs = Number(legs.value);
    syncSlider('legs', legs);
    persistDraft();
  });
  sleepQuality.addEventListener('input', () => {
    fields.sleep_quality = Number(sleepQuality.value);
    syncSlider('sleep', sleepQuality);
    persistDraft();
  });
  bindDraft(sleepNote);
  bindDraft(availabilityNote);
  bindDraft(healthNote);
  bindDraft(coachNote);
  bindDraft(sleepHours);
  bindDraft(restingHr);
  bindDraft(bodyWeight);
  bindDraft(stress);
  bindDraft(mood);
  bindDraft(hoursTotal);
  HOUR_DAYS.forEach((key) => bindDraft(input(`hours_${key}`)));

  document.querySelectorAll<HTMLButtonElement>('[data-group="sleep"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fields.sleep_tp_status = btn.dataset.value as SleepTpStatus;
      setPressed('sleep', fields.sleep_tp_status);
      $('sleep-note-wrap').hidden = fields.sleep_tp_status === 'matches';
      persistDraft();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-group="health"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fields.health_status = btn.dataset.value as HealthStatus;
      setPressed('health', fields.health_status);
      $('health-note-wrap').hidden = fields.health_status !== 'issue';
      persistDraft();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-group="availability"]').forEach((btn) => {
    btn.addEventListener('click', () => applyMode(btn.dataset.value as AvailabilityMode));
  });

  document.querySelectorAll<HTMLButtonElement>('[data-group="period-status"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      periodStatus = btn.dataset.value as PeriodStatus;
      setPressed('period-status', periodStatus);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#period-sports [data-sport]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sport = btn.dataset.sport as SportKey;
      setPeriodSports(periodSports.includes(sport) ? periodSports.filter((item) => item !== sport) : [...periodSports, sport]);
    });
  });

  $('period-save').addEventListener('click', () => {
    const period = readPeriodForm();
    if (!period) return;
    void persistPeriod(period);
  });
  $('period-cancel').addEventListener('click', resetPeriodForm);
  $('period-list').addEventListener('click', (event) => {
    const edit = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-period-edit]');
    const del = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-period-delete]');
    if (edit) {
      const period = periods.find((item) => item.id === edit.dataset.periodEdit);
      if (period) fillPeriodForm(period);
    }
    if (del?.dataset.periodDelete) void removePeriod(del.dataset.periodDelete);
  });

  $('week-prev').addEventListener('click', () => goToWeek(addDays(week, -7)));
  $('week-next').addEventListener('click', () => goToWeek(addDays(week, 7)));
  $('week-home').addEventListener('click', () => goToWeek(currentWeekMonday()));

  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab as HubTab));
  });

  $('partners-list').addEventListener('click', async (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-copy-index]');
    if (!btn) return;
    const partner = partners[Number(btn.dataset.copyIndex)];
    if (!partner?.promoCode) return;
    try {
      await navigator.clipboard.writeText(partner.promoCode);
      btn.textContent = 'Skopiowano!';
      window.setTimeout(() => {
        if (btn.isConnected) btn.textContent = 'Kopiuj kod';
      }, 1600);
    } catch {
      btn.textContent = partner.promoCode;
    }
  });

  document.querySelectorAll<HTMLButtonElement>('[data-series]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const series = btn.dataset.series as TrendSeries;
      seriesOn[series] = !seriesOn[series];
      btn.classList.toggle('is-active', seriesOn[series]);
      btn.setAttribute('aria-pressed', seriesOn[series] ? 'true' : 'false');
      renderChart([...history].slice(0, 8).reverse());
    });
  });

  $('days-toggle').addEventListener('click', () => {
    daysOpen = !daysOpen;
    renderDays();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.day as DayKey;
      fields.availability[key] = nextDayStatus(fields.availability[key]);
      fields.availability_mode = 'custom';
      setPressed('availability', 'custom');
      renderDays();
      persistDraft();
    });
  });

  $('retry-btn').addEventListener('click', () => {
    void loadWeek();
  });
  $('offline-retry').addEventListener('click', () => {
    void loadWeek();
  });

  $('edit-btn').addEventListener('click', () => {
    $('view-saved').hidden = true;
    $('checkin-form').hidden = false;
    submitBtn.disabled = false;
    submitBtn.textContent = 'Wyślij check-in';
  });

  $('install-tip-dismiss').addEventListener('click', dismissInstallUi);
  $('install-tip-later').addEventListener('click', dismissInstallUi);
  $('install-sheet-later').addEventListener('click', dismissInstallUi);
  $('install-sheet-close').addEventListener('click', closeInstallSheet);
  document.querySelectorAll<HTMLElement>('[data-install-sheet-close]').forEach((el) => {
    el.addEventListener('click', closeInstallSheet);
  });
  $('install-ios-btn').addEventListener('click', () => {
    $('install-ios-sheet').hidden = false;
    ($('install-sheet-close') as HTMLButtonElement).focus();
  });
  $('install-native-btn').addEventListener('click', async () => {
    if (!deferredPrompt) {
      maybeShowInstallTip();
      return;
    }
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    capturedInstallPrompt = null;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        appInstalled = true;
        hideInstallUi();
        return;
      }
    } catch {
      // Fall through to the manual Android instruction if the native prompt fails.
    }
    maybeShowInstallTip();
  });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    capturedInstallPrompt = deferredPrompt;
    maybeShowInstallTip();
  });
  window.addEventListener('appinstalled', () => {
    appInstalled = true;
    deferredPrompt = null;
    capturedInstallPrompt = null;
    hideInstallUi();
  });
  window.addEventListener('resize', () => {
    maybeShowInstallTip();
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('install-ios-sheet').hidden) closeInstallSheet();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-logout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearSessionStorage();
      token = '';
      history = [];
      goals = null;
      partners = [];
      periods = [];
      const url = new URL(location.href);
      url.searchParams.delete('t');
      historyReplace(url);
      resetManifestLink();
      const gateInput = document.getElementById('gate-link') as HTMLInputElement | null;
      if (gateInput) gateInput.value = '';
      $('gate-error').hidden = true;
      setView('gate');
      hideInstallUi();
    });
  });

  $('gate-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const pasted = extractCheckinToken(input('gate-link').value);
    if (!pasted) {
      $('gate-error').hidden = false;
      $('gate-error').textContent = 'Wklej pełny indywidualny link od trenera albo sam token.';
      input('gate-link').focus();
      return;
    }
    $('gate-error').hidden = true;
    token = pasted;
    rememberAthleteSession(token);
    void loadWeek();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = readForm();
    if (payload.health_status === 'issue' && !payload.health_note) {
      $('form-error').hidden = false;
      $('form-error').textContent = 'Napisz krótko, co boli albo jaka to choroba.';
      healthNote.focus();
      return;
    }
    $('form-error').hidden = true;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Zapisywanie…';

    try {
      let updatedAt = new Date().toISOString();
      if (!demo) {
        try {
          const saved = await saveCheckin(apiUrl, { token, week, ...payload });
          updatedAt = saved.updatedAt || updatedAt;
          if (token) clearPendingCheckin(token, week);
        } catch (error) {
          if (token) writePendingCheckin(token, week, payload);
          throw error;
        }
      }
      const previousEntry = history.find((item) => item.week === week);
      history = upsertHistory(history, {
        week,
        updatedAt,
        feeling: payload.feeling,
        legs: payload.legs,
        sleep_tp_status: payload.sleep_tp_status,
        sleep_quality: payload.sleep_quality,
        sleep_note: payload.sleep_note,
        availability_mode: payload.availability_mode,
        health_status: payload.health_status,
        health_note: payload.health_note,
        coach_note: payload.coach_note,
        coach_feedback: previousEntry?.coach_feedback || '',
      });
      if (token) {
        clearDraft(token, week);
        const cached = readCache(token, week);
        if (cached) writeCache(token, week, { ...cached, existing: payload, history, goals, partners });
      }
      fields = payload;
      $('checkin-form').hidden = true;
      $('view-saved').hidden = false;
    } catch {
      $('form-error').hidden = false;
      $('form-error').textContent = 'Nie udało się zapisać. Spróbuj ponownie za chwilę.';
      $('offline-banner').hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Wyślij check-in';
    }
  });

  const fuelState = {
    duration: 60 as FuelDuration,
    intensity: 'easy' as FuelIntensity,
    condition: 'normal' as FuelCondition,
  };

  function renderFuel() {
    const plan = fuelPlan(fuelState.duration, fuelState.intensity, fuelState.condition);
    $('fuel-carbs').textContent = plan.carbs;
    $('fuel-carbs-note').textContent = plan.carbsNote;
    $('fuel-carbs-note').hidden = !plan.carbsNote;
    $('fuel-fluids').textContent = plan.fluids;
    $('fuel-sodium').textContent = plan.sodium;
    $('fuel-after').textContent = plan.after;
  }

  document.querySelectorAll<HTMLButtonElement>('[data-fuel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const group = btn.dataset.fuel;
      const value = btn.dataset.value || '';
      if (group === 'duration') fuelState.duration = Number(value) as FuelDuration;
      if (group === 'intensity') fuelState.intensity = value as FuelIntensity;
      if (group === 'condition') fuelState.condition = value as FuelCondition;
      document.querySelectorAll<HTMLButtonElement>(`[data-fuel="${group}"]`).forEach((item) => {
        const on = item === btn;
        item.classList.toggle('is-active', on);
        item.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      renderFuel();
    });
  });
  renderFuel();

  $('copy-tp-template').addEventListener('click', async () => {
    const btn = $('copy-tp-template');
    try {
      await navigator.clipboard.writeText(TP_COMMENT_TEMPLATE);
      btn.textContent = 'Skopiowano szablon!';
      window.setTimeout(() => {
        if (btn.isConnected) btn.textContent = 'Kopiuj szablon do TP';
      }, 2000);
    } catch {
      btn.textContent = 'Nie udało się skopiować';
    }
  });

  function syncOfflinePill() {
    $('offline-pill').hidden = navigator.onLine;
  }
  window.addEventListener('online', () => {
    syncOfflinePill();
    void flushQueues();
  });
  window.addEventListener('offline', syncOfflinePill);
  syncOfflinePill();

  hideInstallUi();

  if (!demo && !token) {
    setView('gate');
    return;
  }

  void loadWeek();
}

function historyReplace(url: URL) {
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
}

function rememberAthleteSession(nextToken: string) {
  saveToken(nextToken);
  const url = new URL(location.href);
  url.searchParams.set('t', nextToken);
  url.searchParams.delete('demo');
  historyReplace(url);
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (link) link.href = `/checkin/manifest.webmanifest?t=${encodeURIComponent(nextToken)}`;
}

function resetManifestLink() {
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (link) link.href = '/checkin/manifest.webmanifest';
}
