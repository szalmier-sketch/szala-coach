export const PSN_UTM = 'utm_source=szala_coach&utm_medium=fuel_calculator&utm_campaign=psn_partner';

export const psnUrl = (path: string) => {
  const url = path.startsWith('http') ? path : `https://psnonline.pl${path}`;
  return `${url}${url.includes('?') ? '&' : '?'}${PSN_UTM}`;
};

export const PSN = {
  fuel: {
    name: 'PSN Fuel Drink',
    href: psnUrl('https://psnonline.pl/produkt/fuel-drink/'),
    cho: 80,
    sodium: 270
  },
  fuelCaffeine: {
    name: 'PSN Fuel Drink z kofeiną',
    href: psnUrl('https://psnonline.pl/produkt/psn-fuel-drink-z-kofeina/'),
    cho: 80,
    sodium: 270,
    caffeine: 100
  },
  gel40: {
    name: 'PSN HydroGel 40g',
    href: psnUrl('https://psnonline.pl/produkt/hydro-gel-40g/'),
    cho: 25,
    sodium: 50
  },
  gelCaffeine: {
    name: 'PSN HydroGel Caffeine 40g',
    href: psnUrl('https://psnonline.pl/produkt/hydro-gel-40g-2/'),
    cho: 25,
    sodium: 50,
    caffeine: 100
  },
  gelMax: {
    name: 'PSN HydroGel MAX 64g',
    href: psnUrl('https://psnonline.pl/produkt/hydrogel-max/'),
    cho: 40,
    sodium: 85
  },
  isotonic: {
    name: 'PSN ID Isotonic Drink',
    href: psnUrl('https://psnonline.pl/produkt/isotonic-drink-cytryna/'),
    cho: 30.4,
    sodium: 406
  },
  recovery: {
    name: 'PSN Recovery',
    href: psnUrl('https://psnonline.pl/produkt/psn-recovery/')
  },
  shop: psnUrl('https://psnonline.pl/')
} as const;

export type Discipline = 'rower' | 'bieg';
export type Intensity = 'spokojny' | 'umiarkowany' | 'mocny_start';
export type Conditions = 'normalne' | 'upal_trenazer';
export type GelType = '40' | 'max';

export type FuelInput = {
  czas_min: number;
  dyscyplina: Discipline;
  intensywnosc: Intensity;
  warunki: Conditions;
  zel?: GelType | null;
};

export type KitItem = {
  id: 'fuel' | 'iso' | 'gel40' | 'gelMax' | 'water' | 'optional-gel' | 'optional-iso';
  count: number;
  title: string;
  detail: string;
  href?: string;
};

export type FuelPlan = {
  czas_min: number;
  hours: number;
  dyscyplina: Discipline;
  intensywnosc: Intensity;
  warunki: Conditions;
  gel: GelType;
  showGelToggle: boolean;
  choLabel: string;
  choHint: string;
  cel_CHO_h: number;
  total_CHO: number;
  waterOnly: boolean;
  shortOptional: boolean;
  fluidHourly: string;
  fluidSession: string;
  sodiumHourly: string;
  cel_Na_h: number;
  total_Na: number;
  n_fuel: number;
  n_iso: number;
  n_gel40: number;
  n_gelMAX: number;
  kit: KitItem[];
  showKit: boolean;
  caffeineTip: boolean;
  Na_z_PSN: number;
  brak_Na: number;
  sol_g: number;
  saltNeeded: boolean;
  saltLabel: string;
  saltHint: string;
  recovery: boolean;
  copyText: string;
};

const DISCIPLINE_LABEL: Record<Discipline, string> = { rower: 'Rower', bieg: 'Bieg' };
const INTENSITY_LABEL: Record<Intensity, string> = {
  spokojny: 'Spokojny tlen',
  umiarkowany: 'Umiarkowany',
  mocny_start: 'Mocny akcent / start'
};
const CONDITIONS_LABEL: Record<Conditions, string> = {
  normalne: 'Normalne',
  upal_trenazer: 'Upał / trenażer'
};

export const formatDuration = (min: number) => {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
};

export const plNumber = (value: number, digits = 1) =>
  value.toLocaleString('pl-PL', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const plFlexible = (value: number, maxDigits = 2) =>
  value.toLocaleString('pl-PL', { maximumFractionDigits: maxDigits });

const choPlan = (czas_min: number, intensywnosc: Intensity, dyscyplina: Discipline) => {
  if (czas_min < 75) {
    if (intensywnosc === 'spokojny') {
      return { choLabel: '0 g/h', choHint: 'Tylko woda', cel_CHO_h: 0, waterOnly: true, shortOptional: false };
    }
    return {
      choLabel: '0–30 g łącznie',
      choHint: 'Opcjonalnie 1× HydroGel 40g lub 1× ID Isotonic',
      cel_CHO_h: 0,
      waterOnly: false,
      shortOptional: true
    };
  }
  if (czas_min <= 150) {
    if (intensywnosc === 'spokojny') return { choLabel: '30–40 g/h', choHint: 'Roboczo 35 g/h', cel_CHO_h: 35, waterOnly: false, shortOptional: false };
    if (intensywnosc === 'umiarkowany') return { choLabel: '45–60 g/h', choHint: 'Roboczo 50 g/h', cel_CHO_h: 50, waterOnly: false, shortOptional: false };
    return { choLabel: '60 g/h', choHint: 'Roboczo 60 g/h', cel_CHO_h: 60, waterOnly: false, shortOptional: false };
  }
  if (intensywnosc === 'spokojny') return { choLabel: '50–60 g/h', choHint: 'Roboczo 60 g/h', cel_CHO_h: 60, waterOnly: false, shortOptional: false };
  if (intensywnosc === 'umiarkowany') return { choLabel: '60–80 g/h', choHint: 'Roboczo 70 g/h', cel_CHO_h: 70, waterOnly: false, shortOptional: false };
  if (dyscyplina === 'rower') return { choLabel: '80–90 g/h', choHint: 'Roboczo 85 g/h', cel_CHO_h: 85, waterOnly: false, shortOptional: false };
  return { choLabel: '60–80 g/h', choHint: 'Roboczo 70 g/h', cel_CHO_h: 70, waterOnly: false, shortOptional: false };
};

export const defaultGel = (dyscyplina: Discipline, cel_CHO_h: number): GelType =>
  dyscyplina === 'bieg' && cel_CHO_h >= 70 ? 'max' : '40';

const teaspoonHint = (sol_g: number) => {
  if (sol_g < 0.8) return 'ok. 1/8 łyżeczki';
  if (sol_g < 1.8) return 'ok. 1/4 łyżeczki';
  if (sol_g < 2.3) return 'ok. 1/3 łyżeczki';
  if (sol_g <= 3.4) return 'ok. 1/2 łyżeczki';
  if (sol_g < 4.5) return 'ok. 3/4 łyżeczki';
  if (sol_g < 6.5) return 'ok. 1 łyżeczki';
  return `ok. ${plFlexible(Math.round((sol_g / 5) * 2) / 2, 1)} łyżeczki`;
};

const gelCount = (cho: number, gel: GelType) => Math.round(cho / (gel === '40' ? 25 : 40));

export function calculateFuelPlan(input: FuelInput): FuelPlan {
  const czas_min = Math.min(360, Math.max(30, Math.round(input.czas_min / 15) * 15));
  const { dyscyplina, intensywnosc, warunki } = input;
  const hours = czas_min / 60;
  const cho = choPlan(czas_min, intensywnosc, dyscyplina);
  const total_CHO = Math.round((cho.cel_CHO_h * czas_min / 60) / 5) * 5;
  const recommendedGel = defaultGel(dyscyplina, cho.cel_CHO_h);
  const gel = input.zel ?? recommendedGel;

  const fluidMin = warunki === 'normalne' ? 0.5 : 0.8;
  const fluidMax = warunki === 'normalne' ? 0.8 : 1.0;
  const fluidHourly = `${plNumber(fluidMin)}–${plNumber(fluidMax)} l/h`;
  const fluidSession = `${plFlexible(fluidMin * hours)}–${plFlexible(fluidMax * hours)} l`;

  const cel_Na_h = warunki === 'normalne' ? 450 : 700;
  const sodiumHourly = warunki === 'normalne' ? '300–600 mg/h' : '600–800 mg/h';
  const total_Na = cel_Na_h * hours;

  let n_fuel = 0;
  let n_iso = 0;
  let n_gel40 = 0;
  let n_gelMAX = 0;
  const kit: KitItem[] = [];
  const showKit = czas_min >= 75 && !cho.waterOnly;

  if (cho.shortOptional) {
    kit.push({
      id: 'optional-gel',
      count: 1,
      title: 'Opcjonalnie: 1× PSN HydroGel 40g',
      detail: '25 g CHO · 50 mg sodu',
      href: PSN.gel40.href
    });
    kit.push({
      id: 'optional-iso',
      count: 1,
      title: 'albo 1× PSN ID Isotonic Drink',
      detail: '500 ml · 30,4 g CHO · 406 mg sodu',
      href: PSN.isotonic.href
    });
  } else if (showKit) {
    if (dyscyplina === 'rower') {
      if (cho.cel_CHO_h <= 50) {
        n_iso = Math.max(1, Math.floor(czas_min / 60));
        const rem_CHO = Math.max(0, total_CHO - n_iso * 30.4);
        const n_gel = gelCount(rem_CHO, gel);
        if (gel === '40') n_gel40 = n_gel;
        else n_gelMAX = n_gel;
      } else if (cho.cel_CHO_h >= 60) {
        n_fuel = Math.min(3, Math.max(1, Math.floor(total_CHO / 80)));
        const rem_CHO = Math.max(0, total_CHO - n_fuel * 80);
        const n_gel = gelCount(rem_CHO, gel);
        if (gel === '40') n_gel40 = n_gel;
        else n_gelMAX = n_gel;
      }
    } else {
      const n_gel = gelCount(total_CHO, gel);
      if (gel === '40') n_gel40 = n_gel;
      else n_gelMAX = n_gel;
      kit.push({
        id: 'water',
        count: 0,
        title: 'Woda',
        detail: 'Według pragnienia — żele popijaj wodą'
      });
    }

    if (n_fuel > 0) {
      kit.push({
        id: 'fuel',
        count: n_fuel,
        title: `${n_fuel}× PSN Fuel Drink`,
        detail: `1 saszetka = 80 g CHO w 500–650 ml wody · ≈ 270 mg sodu · maks. 3 saszetki/dzień`,
        href: PSN.fuel.href
      });
    }
    if (n_iso > 0) {
      kit.push({
        id: 'iso',
        count: n_iso,
        title: `${n_iso}× PSN ID Isotonic Drink`,
        detail: `500 ml · 30,4 g CHO · 406 mg sodu na porcję`,
        href: PSN.isotonic.href
      });
    }
    if (n_gel40 > 0) {
      kit.push({
        id: 'gel40',
        count: n_gel40,
        title: `${n_gel40}× PSN HydroGel 40g`,
        detail: '25 g CHO · 50 mg sodu na żel',
        href: PSN.gel40.href
      });
    }
    if (n_gelMAX > 0) {
      kit.push({
        id: 'gelMax',
        count: n_gelMAX,
        title: `${n_gelMAX}× PSN HydroGel MAX 64g`,
        detail: '40 g CHO · 85 mg sodu · glukoza:fruktoza 1:0,8',
        href: PSN.gelMax.href
      });
    }
  }

  const showGelToggle = czas_min >= 75 && total_CHO > 0;
  const caffeineTip = intensywnosc === 'mocny_start' && czas_min >= 75;
  const Na_z_PSN = n_fuel * 270 + n_iso * 406 + n_gel40 * 50 + n_gelMAX * 85;
  const brak_Na = Math.max(0, total_Na - Na_z_PSN);
  const saltNeeded = czas_min >= 75 && brak_Na >= 150;
  const sol_g = saltNeeded ? Math.round((brak_Na / 390) * 10) / 10 : 0;
  const saltLabel = saltNeeded
    ? `+${plNumber(sol_g)} g zwykłej soli kuchennej (NaCl)`
    : 'Bez dodatkowej soli — sód z produktów PSN wystarczy.';
  const saltHint = saltNeeded
    ? `Rozdziel między bidony (${teaspoonHint(sol_g)}).`
    : '';
  const recovery = czas_min >= 120 || (intensywnosc === 'mocny_start' && czas_min >= 45);

  const copyLines = [
    'SZALA.COACH — rozpiska paliwa',
    `${formatDuration(czas_min)} · ${DISCIPLINE_LABEL[dyscyplina]} · ${INTENSITY_LABEL[intensywnosc]} · ${CONDITIONS_LABEL[warunki]}`,
    '',
    `Węglowodany: ${cho.choLabel}${cho.cel_CHO_h ? ` (roboczo ${cho.cel_CHO_h} g/h, łącznie ${total_CHO} g)` : ` — ${cho.choHint}`}`,
    `Płyny: ${fluidHourly} · łącznie ${fluidSession} · według pragnienia`,
    `Sód: ${sodiumHourly} (roboczo ${cel_Na_h} mg/h, łącznie ${Math.round(total_Na)} mg)`,
    ''
  ];

  if (cho.waterOnly) {
    copyLines.push('Na tę sesję: tylko woda.');
  } else if (kit.length) {
    copyLines.push('Zestaw PSN:');
    kit.forEach((item) => copyLines.push(`- ${item.title}${item.detail ? ` (${item.detail})` : ''}`));
  }

  if (czas_min >= 75) {
    copyLines.push('', saltNeeded ? `${saltLabel}. ${saltHint}` : saltLabel);
  }

  copyLines.push(
    '',
    recovery
      ? 'Po sesji: PSN Recovery 3 miarki (60 g) w 350–450 ml wody (21 g białka + 25,5 g CHO) w ciągu ~1 h. Przy masie >75–80 kg lub bardzo długim treningu: 4 miarki / 80 g = 28 g białka + 34 g CHO.'
      : 'Po sesji: wystarczy normalny posiłek po treningu.'
  );

  if (caffeineTip) {
    copyLines.push(
      '',
      n_fuel > 0
        ? 'Kofeina (opcjonalnie): możesz zamienić 1× Fuel Drink na PSN Fuel Drink z kofeiną (100 mg) lub 1–2 żele na PSN HydroGel Caffeine 40g (100 mg/szt.) — łącznie ok. 3 mg/kg, wyłącznie wcześniej przetestowane na treningu.'
        : 'Kofeina (opcjonalnie): możesz zamienić 1–2 żele na PSN HydroGel Caffeine 40g (100 mg/szt.) — łącznie ok. 3 mg/kg, wyłącznie wcześniej przetestowane na treningu.'
    );
  }

  copyLines.push('', 'https://szala.coach/pl/kalkulator-paliwa/');

  return {
    czas_min,
    hours,
    dyscyplina,
    intensywnosc,
    warunki,
    gel,
    showGelToggle,
    choLabel: cho.choLabel,
    choHint: cho.choHint,
    cel_CHO_h: cho.cel_CHO_h,
    total_CHO,
    waterOnly: cho.waterOnly,
    shortOptional: cho.shortOptional,
    fluidHourly,
    fluidSession,
    sodiumHourly,
    cel_Na_h,
    total_Na,
    n_fuel,
    n_iso,
    n_gel40,
    n_gelMAX,
    kit,
    showKit: showKit || cho.shortOptional,
    caffeineTip,
    Na_z_PSN,
    brak_Na,
    sol_g,
    saltNeeded,
    saltLabel,
    saltHint,
    recovery,
    copyText: copyLines.join('\n')
  };
}
