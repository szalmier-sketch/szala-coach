import {
  calculateFuelPlan,
  defaultGel,
  formatDuration,
  plFlexible,
  PSN,
  type Conditions,
  type Discipline,
  type FuelPlan,
  type GelType,
  type Intensity
} from '../lib/fuel-calculator';

const $ = <T extends HTMLElement>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector);

const setPressed = (group: HTMLElement, value: string) => {
  group.querySelectorAll<HTMLButtonElement>('[data-value]').forEach((button) => {
    const on = button.dataset.value === value;
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    button.classList.toggle('is-active', on);
  });
};

const kitMarkup = (plan: FuelPlan) => {
  if (plan.waterOnly) {
    return `<article class="fuel-kit__item fuel-kit__item--plain"><p class="eyebrow">Na tę sesję</p><h3>Tylko woda</h3><p>Przy spokojnym tlenie poniżej 75 minut nie dokładamy węglowodanów.</p></article>`;
  }
  if (!plan.kit.length) {
    return `<article class="fuel-kit__item fuel-kit__item--plain"><p class="eyebrow">Zestaw</p><h3>Woda według pragnienia</h3><p>Dobierz węgle dopiero wtedy, gdy sesja tego wymaga.</p></article>`;
  }
  return plan.kit.map((item) => {
    const body = `<p class="eyebrow">${item.count > 1 ? `${item.count} szt.` : item.id.startsWith('optional') ? 'Opcja' : 'Produkt'}</p><h3>${item.title}</h3><p>${item.detail}</p>`;
    if (!item.href) return `<article class="fuel-kit__item fuel-kit__item--plain">${body}</article>`;
    return `<a class="fuel-kit__item" href="${item.href}" target="_blank" rel="noopener noreferrer">${body}<span>Zobacz produkt →</span></a>`;
  }).join('');
};

const render = (plan: FuelPlan) => {
  const duration = $('[data-fuel-duration]');
  const slider = $<HTMLInputElement>('#czas_min');
  if (duration) duration.textContent = formatDuration(plan.czas_min);
  if (slider) slider.value = String(plan.czas_min);

  document.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((button) => {
    button.classList.toggle('is-active', Number(button.dataset.preset) === plan.czas_min);
  });

  const gelWrap = $('[data-fuel-gel]');
  if (gelWrap) gelWrap.hidden = !plan.showGelToggle;
  const gelGroup = $('[data-group="zel"]');
  if (gelGroup) setPressed(gelGroup, plan.gel);

  const setText = (selector: string, value: string) => {
    const node = $(selector);
    if (node) node.textContent = value;
  };

  setText('[data-cho-label]', plan.choLabel);
  setText('[data-cho-hint]', plan.cel_CHO_h ? `${plan.choHint} · łącznie ${plan.total_CHO} g` : plan.choHint);
  setText('[data-fluid-hourly]', plan.fluidHourly);
  setText('[data-fluid-session]', `Na całą sesję ${plan.fluidSession} · według pragnienia`);
  setText('[data-sodium-hourly]', plan.sodiumHourly);
  setText('[data-sodium-session]', `Roboczo ${plan.cel_Na_h} mg/h · łącznie ${Math.round(plan.total_Na)} mg`);

  const kit = $('[data-fuel-kit]');
  if (kit) kit.innerHTML = kitMarkup(plan);

  const caffeine = $('[data-fuel-caffeine]');
  if (caffeine) caffeine.hidden = !plan.caffeineTip;
  const caffeineCopy = $('[data-fuel-caffeine-copy]');
  if (caffeineCopy) {
    caffeineCopy.innerHTML = plan.n_fuel > 0
      ? `Możesz zamienić 1× Fuel Drink na <a href="${PSN.fuelCaffeine.href}" target="_blank" rel="noopener noreferrer">PSN Fuel Drink z kofeiną</a> (100 mg) lub 1–2 żele na <a href="${PSN.gelCaffeine.href}" target="_blank" rel="noopener noreferrer">PSN HydroGel Caffeine 40g</a> (100 mg/szt.) — łącznie ok. 3 mg/kg, wyłącznie wcześniej przetestowane na treningu.`
      : `Możesz zamienić 1–2 żele na <a href="${PSN.gelCaffeine.href}" target="_blank" rel="noopener noreferrer">PSN HydroGel Caffeine 40g</a> (100 mg/szt.) — łącznie ok. 3 mg/kg, wyłącznie wcześniej przetestowane na treningu.`;
  }

  const saltBlock = $('[data-fuel-salt-block]');
  const salt = $('[data-fuel-salt]');
  const saltHint = $('[data-fuel-salt-hint]');
  if (saltBlock) saltBlock.hidden = plan.czas_min < 75;
  if (salt) {
    salt.hidden = false;
    salt.textContent = plan.saltLabel;
  }
  if (saltHint) {
    saltHint.hidden = !plan.saltNeeded;
    saltHint.textContent = plan.saltHint;
  }

  const recovery = $('[data-fuel-recovery]');
  const meal = $('[data-fuel-meal]');
  if (recovery) recovery.hidden = !plan.recovery;
  if (meal) meal.hidden = plan.recovery;

  const live = $('[data-fuel-live]');
  if (live) {
    live.textContent = `${formatDuration(plan.czas_min)}, ${plan.choLabel}, płyny ${plan.fluidHourly}, sód ${plan.sodiumHourly}.`;
  }

  const root = $('[data-fuel-calculator]');
  if (root) root.dataset.copy = plan.copyText;
};

export function initFuelCalculator() {
  const root = $('[data-fuel-calculator]');
  if (!root) return;

  const state = {
    czas_min: 120,
    dyscyplina: 'rower' as Discipline,
    intensywnosc: 'umiarkowany' as Intensity,
    warunki: 'normalne' as Conditions,
    zel: null as GelType | null
  };

  const currentPlan = () => {
    const preview = calculateFuelPlan({ ...state, zel: null });
    const recommended = defaultGel(state.dyscyplina, preview.cel_CHO_h);
    return calculateFuelPlan({ ...state, zel: state.zel ?? recommended });
  };

  const sync = () => render(currentPlan());

  const slider = $<HTMLInputElement>('#czas_min');
  slider?.addEventListener('input', () => {
    state.czas_min = Number(slider.value);
    sync();
  });

  root.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((button) => {
    button.addEventListener('click', () => {
      state.czas_min = Number(button.dataset.preset);
      sync();
    });
  });

  (['dyscyplina', 'intensywnosc', 'warunki'] as const).forEach((key) => {
    const group = $(`[data-group="${key}"]`);
    group?.querySelectorAll<HTMLButtonElement>('[data-value]').forEach((button) => {
      button.addEventListener('click', () => {
        const value = button.dataset.value;
        if (!value) return;
        if (key === 'dyscyplina') {
          state.dyscyplina = value as Discipline;
          state.zel = null;
        }
        if (key === 'intensywnosc') {
          state.intensywnosc = value as Intensity;
          state.zel = null;
        }
        if (key === 'warunki') state.warunki = value as Conditions;
        setPressed(group, value);
        sync();
      });
    });
  });

  const gelGroup = $('[data-group="zel"]');
  gelGroup?.querySelectorAll<HTMLButtonElement>('[data-value]').forEach((button) => {
    button.addEventListener('click', () => {
      state.zel = button.dataset.value as GelType;
      sync();
    });
  });

  const copy = $<HTMLButtonElement>('[data-fuel-copy]');
  copy?.addEventListener('click', async () => {
    const text = root.dataset.copy || currentPlan().copyText;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    copy.textContent = 'Skopiowano!';
    copy.classList.add('is-copied');
    window.setTimeout(() => {
      copy.textContent = 'Kopiuj rozpiskę';
      copy.classList.remove('is-copied');
    }, 2200);
  });

  setPressed($('[data-group="dyscyplina"]')!, state.dyscyplina);
  setPressed($('[data-group="intensywnosc"]')!, state.intensywnosc);
  setPressed($('[data-group="warunki"]')!, state.warunki);
  sync();
}

export { PSN, plFlexible };
