import { checkinApiUrl } from '../config/checkin';
import {
  DAY_KEYS,
  DAY_LABELS,
  DAY_STATUS_LABELS,
  FEELING_LABELS,
  LEGS_LABELS,
  SLEEP_LABELS,
  addDays,
  availabilitySummary,
  defaultAvailability,
  defaultFields,
  demoCheckin,
  fetchCheckin,
  formatWeekRange,
  mergeFields,
  nextDayStatus,
  saveCheckin,
  weekMonday,
  type AvailabilityMode,
  type CheckinFields,
  type CheckinGetOk,
  type DayKey,
  type HealthStatus,
  type SleepTpStatus,
  type WeekChoice,
} from '../lib/checkin';

const DEMO_STORE = 'szala-checkin-demo';

type View = 'gate' | 'loading' | 'unconfigured' | 'invalid' | 'error' | 'form' | 'saved';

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
  (['gate', 'loading', 'unconfigured', 'invalid', 'error', 'form', 'saved'] as View[]).forEach((name) => {
    setHidden(`view-${name}`, name !== view);
  });
}

function readDemoStore(): Record<string, CheckinFields> {
  try {
    return JSON.parse(sessionStorage.getItem(DEMO_STORE) || '{}') as Record<string, CheckinFields>;
  } catch {
    return {};
  }
}

function writeDemoStore(week: string, fields: CheckinFields) {
  const store = readDemoStore();
  store[week] = fields;
  sessionStorage.setItem(DEMO_STORE, JSON.stringify(store));
}

function scoreLabel(kind: 'feeling' | 'legs' | 'sleep', value: number): string {
  const table = kind === 'feeling' ? FEELING_LABELS : kind === 'legs' ? LEGS_LABELS : SLEEP_LABELS;
  return `${value} = ${table[value] ?? ''}`.trim();
}

export function initCheckin() {
  const params = new URLSearchParams(location.search);
  const demo = params.get('demo') === '1';
  const token = (params.get('t') || '').trim();
  const apiUrl = (document.body.dataset.checkinApi || checkinApiUrl || '').trim();

  let weekChoice: WeekChoice = 'upcoming';
  let week = weekMonday(weekChoice);
  let fields = defaultFields();
  let previous: Partial<CheckinFields> | null = null;
  let daysOpen = false;
  let athleteFirstName = '';

  const feeling = input('feeling');
  const legs = input('legs');
  const sleepQuality = input('sleep_quality');
  const sleepNote = input('sleep_note');
  const availabilityNote = input('availability_note');
  const healthNote = input('health_note');
  const coachNote = textarea('coach_note');
  const form = $('checkin-form') as HTMLFormElement;
  const submitBtn = $('submit-btn') as HTMLButtonElement;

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
    if (mode === 'all_flex') fields.availability = defaultAvailability('flex');
    if (mode === 'all_trip') fields.availability = defaultAvailability('trip');
    if (mode === 'previous' && previous) {
      const merged = mergeFields(previous);
      fields.availability = merged.availability;
      fields.availability_mode = 'previous';
      if (merged.availability_note) fields.availability_note = merged.availability_note;
    }
    setPressed('availability', mode);
    availabilityNote.value = fields.availability_note;
    renderDays();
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
    syncSlider('feeling', feeling);
    syncSlider('legs', legs);
    syncSlider('sleep', sleepQuality);
    setPressed('sleep', fields.sleep_tp_status);
    setPressed('health', fields.health_status);
    setPressed('availability', fields.availability_mode);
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
      availability_mode: fields.availability_mode,
      availability: { ...fields.availability },
      availability_note: availabilityNote.value.trim(),
      health_status: fields.health_status,
      health_note: fields.health_status === 'issue' ? healthNote.value.trim() : '',
      coach_note: coachNote.value.trim(),
    };
  }

  function showForm(data: CheckinGetOk) {
    athleteFirstName = data.athlete.firstName || data.athlete.name || 'Zawodniku';
    previous = data.previous;
    $('athlete-name').textContent = data.athlete.name || athleteFirstName;
    $('athlete-hello').textContent = `Cześć, ${athleteFirstName}`;
    week = data.week || week;
    $('week-range').textContent = formatWeekRange(week);
    setPressed('week', weekChoice);
    fillForm(mergeFields(data.existing));
    $('form-error').hidden = true;
    $('demo-banner').hidden = !demo;
    setView('form');
  }

  async function loadWeek() {
    week = weekMonday(weekChoice);
    $('week-range').textContent = formatWeekRange(week);
    setPressed('week', weekChoice);

    if (demo) {
      const stored = readDemoStore()[week] ?? null;
      showForm(demoCheckin(week, stored));
      return;
    }

    if (!apiUrl) {
      setView('unconfigured');
      return;
    }

    setView('loading');
    try {
      const data = await fetchCheckin(apiUrl, token, week);
      if (!data.ok) {
        setView(data.error === 'invalid_token' ? 'invalid' : 'error');
        return;
      }
      showForm(data);
    } catch {
      $('error-copy').textContent = 'Nie udało się wczytać check-inu. Sprawdź połączenie i spróbuj ponownie.';
      setView('error');
    }
  }

  feeling.addEventListener('input', () => {
    fields.feeling = Number(feeling.value);
    syncSlider('feeling', feeling);
  });
  legs.addEventListener('input', () => {
    fields.legs = Number(legs.value);
    syncSlider('legs', legs);
  });
  sleepQuality.addEventListener('input', () => {
    fields.sleep_quality = Number(sleepQuality.value);
    syncSlider('sleep', sleepQuality);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-group="sleep"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fields.sleep_tp_status = btn.dataset.value as SleepTpStatus;
      setPressed('sleep', fields.sleep_tp_status);
      $('sleep-note-wrap').hidden = fields.sleep_tp_status === 'matches';
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-group="health"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fields.health_status = btn.dataset.value as HealthStatus;
      setPressed('health', fields.health_status);
      $('health-note-wrap').hidden = fields.health_status !== 'issue';
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-group="availability"]').forEach((btn) => {
    btn.addEventListener('click', () => applyMode(btn.dataset.value as AvailabilityMode));
  });

  document.querySelectorAll<HTMLButtonElement>('[data-group="week"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.value as WeekChoice;
      if (next === weekChoice) return;
      weekChoice = next;
      void loadWeek();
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
    });
  });

  $('retry-btn').addEventListener('click', () => {
    void loadWeek();
  });

  $('edit-btn').addEventListener('click', () => {
    setView('form');
    submitBtn.disabled = false;
    submitBtn.textContent = 'Wyślij check-in';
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
      if (demo) {
        writeDemoStore(week, payload);
      } else {
        await saveCheckin(apiUrl, { token, week, ...payload });
      }
      fields = payload;
      setView('saved');
    } catch {
      $('form-error').hidden = false;
      $('form-error').textContent = 'Nie udało się zapisać. Spróbuj ponownie za chwilę.';
      submitBtn.disabled = false;
      submitBtn.textContent = 'Wyślij check-in';
    }
  });

  if (!demo && !token) {
    setView('gate');
    return;
  }

  void loadWeek();
}
