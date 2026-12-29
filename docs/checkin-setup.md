# Check-in zawodnika (`/checkin/`)

Prywatna, nieindeksowana strona dla zawodników. Nie linkuj jej w menu ani w stopce. W repozytorium nie umieszczaj imion zawodników, tokenów, adresów e-mail ani identyfikatorów TrainingPeaks.

Na `/checkin/` są cztery zakładki:

- **Check-in** — szybki tygodniowy formularz z przełącznikiem tygodni (`←` / `→`). Można wrócić do 12 tygodni wstecz i zaplanować dyspozycyjność do 2 tygodni do przodu. Są też opcjonalne pomiary (tętno, masa, sen, stres, nastrój), godziny tygodnia oraz sekcja **Dostępność** z okresami (np. narty, tylko pływanie), które coachOS synchronizuje z TrainingPeaks. Szkic w `localStorage` jest zapisany osobno dla tokenu i poniedziałku tygodnia. Okresy dodane offline czekają w kolejce i wysyłają się po powrocie sieci.
- **Cele** — start A/B/C, cel bloku i notatka o strefach z pola `goals` w `doGet`.
- **Podsumowania** — do 8 ostatnich tygodni z pola `history`, w tym kolumna `coach_feedback` pokazywana jako „Komentarz trenera”.
- **Wiedza** — wskazówki treningowe, kalkulator paliwa, szablon komentarza TP oraz zniżki partnerskie z tablicy `partners` w `doGet`. Kody zniżek nie są wpisywane na stałe w repozytorium.

## Podgląd bez backendu

Lokalnie albo na podglądzie:

```text
/checkin/?demo=1
```

Tryb demo wypełnia zakładki przykładowymi danymi z ogólną etykietą „Jan Kowalski (Podgląd)”. Przełączanie tygodni działa bez sieci: bieżący i poprzednie tygodnie biorą dane z historii demo, a kolejne tygodnie otwierają pusty formularz. Zapis zostaje w przeglądarce i nic nie idzie do trenera.

Bez parametru `?t=` strona najpierw sprawdza zapisany token w `localStorage` (`szala_checkin_token`) oraz w cookie o tej samej nazwie (cookie jest kopiowane przy dodaniu do ekranu głównego na iOS). Jeśli tokenu nie ma, pokazuje kartę z prośbą o indywidualny link od trenera i pole, w które można wkleić cały link albo sam token. „Zmień link / wyloguj” czyści zapis.

## Aplikacja na ekranie głównym

Manifest PWA jest tylko pod `/checkin/manifest.webmanifest` i jest podlinkowany wyłącznie ze strony check-inu. `scope` to `/checkin/`. Statyczny manifest nie ustawia `start_url`, żeby Safari i Chrome przy „Dodaj do ekranu początkowego” zachowały bieżący adres z `?t=`. Po wczytaniu tokenu strona dopisuje `?t=` do paska adresu i podlinkowuje manifest z tym parametrem; Service Worker może wtedy ustawić `start_url` na indywidualny link zawodnika.

Na iPhonie aplikacja z ekranu głównego ma osobny `localStorage` niż Safari, dlatego samo zapisanie tokenu w przeglądarce nie wystarcza. Token zostaje w adresie startowym, w cookie oraz — gdy pierwsze uruchomienie i tak zgubi parametr — w polu na karcie bez tokenu.

Po otwarciu indywidualnego linku (albo `/checkin/?demo=1`) strona pokazuje jedną kartę „Dodaj check-in do telefonu”. Na Androidzie i w Chrome przycisk **Dodaj do ekranu** wywołuje systemowe okno instalacji; gdy przeglądarka go nie udostępnia, zostaje krótka wskazówka z menu `⋮`. Na iPhonie i iPadzie przycisk **Jak dodać** otwiera trzy kroki Safari. W przeglądarce wbudowanej w Messengera, WhatsAppa, Instagrama albo Facebooka karta najpierw prosi o otwarcie linku w Safari. **Nie teraz** i `×` chowają kartę w `localStorage`. Karta znika w trybie standalone i po zdarzeniu `appinstalled`.

## Endpoint API

Frontend czyta adres Google Apps Script Web App z:

```text
PUBLIC_CHECKIN_API_URL
```

Domyślny fallback jest w `src/config/checkin.ts`, więc GitHub Pages działa bez ręcznej zmiennej Actions. `PUBLIC_CHECKIN_API_URL` nadpisuje ten adres, jeśli jest ustawione. Adres Web App i tak trafia do zbudowanego JS, bo zmienna ma prefiks `PUBLIC_`. Tokeny zawodników zostają wyłącznie w indywidualnych linkach.

### Lokalnie

Lokalny `npm run dev` używa fallbacku z `src/config/checkin.ts`. Żeby nadpisać adres, ustaw w `.env`:

```bash
PUBLIC_CHECKIN_API_URL=https://script.google.com/macros/s/REPLACE_ME/exec
```

Potem otwórz `/checkin/?t=TOKEN`.

### GitHub Actions / GitHub Pages

Workflow `.github/workflows/deploy.yml` przekazuje opcjonalną zmienną do builda Astro. Bez niej build używa fallbacku z `src/config/checkin.ts`.

Żeby nadpisać adres:

1. W repozytorium: **Settings → Secrets and variables → Actions → Variables**.
2. Dodaj zmienną `PUBLIC_CHECKIN_API_URL` z URL-em Web App (`…/exec`).
3. Uruchom workflow **Deploy to GitHub Pages** albo wypchnij na `main`.

Nie zapisuj tokenów zawodników w Variables, Secrets używanych w frontendzie, ani w plikach repozytorium.

### Kontrakt

- `GET  <API_URL>?t=<token>&week=<YYYY-MM-DD>` — `week` to poniedziałek tygodnia.
- Odpowiedź może zawierać `goals` oraz `history` (do 8 tygodni, od najnowszego). Brak tych pól nie może wywalać strony.
- W `history` kolumna `coach_feedback` to komentarz trenera widoczny dla zawodnika.
- `POST <API_URL>` z `Content-Type: text/plain;charset=utf-8` i JSON-em check-inu (bez preflight CORS przy Apps Script).

Szczegóły pól formularza są w `src/lib/checkin.ts`. Kontrakt synchronizacji z TrainingPeaks (zdrowie, godziny, okresy, akcje `list_availability` i `mark_availability_synced`) jest w [`docs/checkin-tp-sync.md`](checkin-tp-sync.md). Backend w repozytorium: `apps-script/Code.gs`.
