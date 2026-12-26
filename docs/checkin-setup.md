# Tygodniowy check-in (`/checkin/`)

Prywatna, nieindeksowana strona dla zawodników. Nie linkuj jej w menu ani w stopce. W repozytorium nie umieszczaj imion zawodników, tokenów, adresów e-mail ani identyfikatorów TrainingPeaks.

## Podgląd bez backendu

Lokalnie albo na podglądzie:

```text
/checkin/?demo=1
```

Tryb demo pokazuje formularz z ogólną etykietą „Zawodnik” i zapisuje odpowiedzi tylko w `sessionStorage` przeglądarki.

Bez parametru `?t=` strona pokazuje wyłącznie kartę z prośbą o indywidualny link od trenera.

## Endpoint API

Frontend czyta adres Google Apps Script Web App z:

```text
PUBLIC_CHECKIN_API_URL
```

Fallback (zwykle pusty) jest w `src/config/checkin.ts`. Adres Web App i tak trafia do zbudowanego JS, bo zmienna ma prefiks `PUBLIC_`. Tokeny zawodników zostają wyłącznie w indywidualnych linkach.

### Lokalnie

Skopiuj `.env.example` do `.env` i wklej URL Web App:

```bash
PUBLIC_CHECKIN_API_URL=https://script.google.com/macros/s/REPLACE_ME/exec
```

Potem `npm run dev` i otwórz `/checkin/?t=TOKEN`.

### GitHub Actions / GitHub Pages

Workflow `.github/workflows/deploy.yml` przekazuje zmienną do builda Astro.

1. W repozytorium: **Settings → Secrets and variables → Actions → Variables**.
2. Dodaj zmienną `PUBLIC_CHECKIN_API_URL` z URL-em Web App (`…/exec`).
3. Uruchom workflow **Deploy to GitHub Pages** albo wypchnij na `main`.

Nie zapisuj tokenów zawodników w Variables, Secrets używanych w frontendzie, ani w plikach repozytorium.

### Kontrakt

- `GET  <API_URL>?t=<token>&week=<YYYY-MM-DD>` — `week` to poniedziałek tygodnia.
- `POST <API_URL>` z `Content-Type: text/plain;charset=utf-8` i JSON-em check-inu (bez preflight CORS przy Apps Script).

Szczegóły pól formularza są w `src/lib/checkin.ts`.
