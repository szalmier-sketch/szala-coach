export type Locale = 'pl' | 'en';
export const coachingApplicationUrl = 'https://forms.gle/Kvn7t1mB2oxVhXVZ8';

const copy = {
  en: {
    nav: [['Home', '/en/'], ['About', '/en/about/'], ['Coaching', '/en/coaching/'], ['Lactate testing', '/en/lactate-testing/'], ['Stories', '/en/stories/'], ['Contact', '/en/contact/']],
    menu: 'Menu', close: 'Close', coaching: 'Explore coaching', story: 'My story', contact: 'Start a conversation', consultation: 'Start coaching application',
    heroKicker: 'PRO triathlete · Kona PRO contender · triathlon coach · MSc in Aerospace Engineering',
    hero: 'Your coach races PRO.',
    heroCopy: 'Evidence-based triathlon coaching combining professional racing experience, engineering knowledge and individual athlete development.',
    credentials: [['2021', 'Polish IRONMAN Champion'], ['2024', 'Polish IRONMAN Vice-Champion'], ['2016', 'Polish Cross-Triathlon Champion']],
    intro: 'The athlete behind the programme.',
    introCopy: 'Tomasz races professionally and coaches with the same care he brings to the start line: systematic, curious, individual.',
    philosophy: 'Training is a long game.',
    philosophyCopy: 'No templates. No heroic shortcuts. Training is built around your physiology, your life and the event you want to arrive ready for.',
    services: 'Coaching, engineered around you.',
    servicesCopy: 'Individual coaching for athletes preparing for IRONMAN, 70.3 and the demands of long-course triathlon.',
    lactate: 'Know your engine.',
    lactateCopy: 'Running and cycling lactate testing provides a practical starting point for intelligent training zones and clearer decisions.',
    noClaims: 'Athlete stories will be published here after results and testimonials are approved for publication.',
    footer: 'Professional triathlete. Triathlon coach. Built for the long course.',
    fields: { name: 'Name', email: 'Email', message: 'How can I help?', submit: 'Send enquiry' }
  },
  pl: {
    nav: [['Start', '/pl/'], ['O mnie', '/pl/o-mnie/'], ['Współpraca', '/pl/wspolpraca/'], ['Testy mleczanowe', '/pl/testy-mleczanowe/'], ['Historie zawodników', '/pl/historie/'], ['Kontakt', '/pl/kontakt/']],
    menu: 'Menu', close: 'Zamknij', coaching: 'Poznaj współpracę', story: 'Moja historia', contact: 'Porozmawiajmy', consultation: 'Rozpocznij współpracę',
    heroKicker: 'Profesjonalny triathlonista · Kona PRO contender · trener triathlonu · mgr inż. lotnictwa i kosmonautyki',
    hero: 'Trenuje Cię zawodnik PRO.',
    heroCopy: 'Oparte na danych prowadzenie triathlonowe, które łączy doświadczenie zawodnicze, inżynierskie podejście i indywidualny rozwój.',
    credentials: [['2021', 'Mistrz Polski IRONMAN'], ['2024', 'Wicemistrz Polski IRONMAN'], ['2016', 'Mistrz Polski w cross-triathlonie']],
    intro: 'Zawodnik stojący za planem.',
    introCopy: 'Tomasz ściga się zawodowo i prowadzi zawodników z tą samą uważnością, z jaką staje na starcie: metodycznie, dociekliwie, indywidualnie.',
    philosophy: 'Trening to gra długoterminowa.',
    philosophyCopy: 'Bez szablonów. Bez heroicznych skrótów. Trening powstaje wokół Twojej fizjologii, życia i zawodów, na które chcesz być gotowy.',
    services: 'Współpraca zaprojektowana dla Ciebie.',
    servicesCopy: 'Indywidualne prowadzenie dla zawodników przygotowujących się do IRONMAN, 70.3 i długiego dystansu.',
    lactate: 'Poznaj swój silnik.',
    lactateCopy: 'Testy mleczanowe w biegu i na rowerze dają praktyczny punkt wyjścia do wyznaczenia stref i trafniejszych decyzji treningowych.',
    noClaims: 'Historie zawodników zostaną opublikowane po zatwierdzeniu wyników i opinii do publikacji.',
    footer: 'Profesjonalny triathlonista. Trener triathlonu. Stworzony na długi dystans.',
    fields: { name: 'Imię i nazwisko', email: 'E-mail', message: 'W czym mogę pomóc?', submit: 'Wyślij wiadomość' }
  }
} as const;
export const t = (locale: Locale) => copy[locale];
/** Odpowiedniki podstron [PL, EN] dla przełącznika języka. */
export const pagePairs: ReadonlyArray<readonly [string, string]> = [['/pl/', '/en/'], ['/pl/o-mnie/', '/en/about/'], ['/pl/wspolpraca/', '/en/coaching/'], ['/pl/testy-mleczanowe/', '/en/lactate-testing/'], ['/pl/historie/', '/en/stories/'], ['/pl/kontakt/', '/en/contact/'], ['/pl/kalkulator-paliwa/', '/en/']];
export const fuelCalculatorLink = ['Kalkulator paliwa', '/pl/kalkulator-paliwa/'] as const;
export const alternate = (locale: Locale, path = '') => `/${locale === 'pl' ? 'en' : 'pl'}${path}`;
