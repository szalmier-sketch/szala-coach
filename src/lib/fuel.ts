export type FuelDuration = 60 | 75 | 120 | 180 | 240;
export type FuelIntensity = 'easy' | 'hard' | 'race';
export type FuelCondition = 'normal' | 'heat';

export interface FuelPlan {
  carbs: string;
  carbsNote: string;
  fluids: string;
  sodium: string;
  after: string;
}

function hoursOf(minutes: FuelDuration): number {
  return minutes / 60;
}

function rangeTotal(minPerHour: number, maxPerHour: number, hours: number, unit: string): string {
  const min = Math.round(minPerHour * hours * 10) / 10;
  const max = Math.round(maxPerHour * hours * 10) / 10;
  const fmt = (n: number) => String(n).replace('.', ',');
  return `${fmt(min)}–${fmt(max)} ${unit}`;
}

export function fuelPlan(
  duration: FuelDuration,
  intensity: FuelIntensity,
  condition: FuelCondition,
): FuelPlan {
  const hard = intensity !== 'easy';
  let carbs = '';
  let carbsNote = '';

  if (duration <= 60 && !hard) {
    carbs = 'Woda (0 g/h)';
    carbsNote = 'Na czczo lub przy mocniejszym akcencie: ok. 30 g';
  } else if (duration <= 75 && hard) {
    carbs = 'ok. 30 g na sesję';
    carbsNote = '1 żel lub bidon';
  } else if (duration === 75 && !hard) {
    carbs = 'Woda lub 30 g';
    carbsNote = 'jeśli czujesz głód / na czczo';
  } else if (duration === 120) {
    const perHour = hard ? '45–60 g/h' : '30–45 g/h';
    const total = hard ? '90–120 g' : '60–90 g';
    carbs = `${perHour} · łącznie ${total}`;
    carbsNote = '';
  } else {
    const hours = hoursOf(duration);
    carbs = `60–90 g/h · łącznie ${rangeTotal(60, 90, hours, 'g')}`;
    carbsNote = 'Glukoza + fruktoza. Bieg zwykle 60–80 g/h, rower 60–90 g/h';
  }

  const hours = hoursOf(duration);
  const fluids =
    condition === 'heat'
      ? `0,8–1,0 l/h · łącznie ${rangeTotal(0.8, 1, hours, 'l')}`
      : `0,5–0,8 l/h · łącznie ${rangeTotal(0.5, 0.8, hours, 'l')}`;
  const sodium = condition === 'heat' ? '600–800 mg/h' : '300–600 mg/h';
  const after =
    duration <= 60 && !hard
      ? 'Wystarczy zwykły kolejny posiłek.'
      : 'W ciągu ~1 h: węglowodany + 20–30 g białka.';

  return { carbs, carbsNote, fluids, sodium, after };
}

export const TP_COMMENT_TEMPLATE = `RPE: /10 | Nogi: 
Paliwo: g/h, płyny: l/h
Uwagi: `;
