# Check-in → TrainingPeaks (kontrakt dla coachOS)

Ten dokument jest kontraktem JSON między hubem `/checkin/`, arkuszem Google i aplikacją coachOS. coachOS ma zapisywać dane zdrowotne, godziny tygodnia i okresy dostępności do TrainingPeaks z konta trenera.

Źródło prawdy po stronie arkusza: `apps-script/Code.gs`. Frontend: `src/lib/checkin.ts`.

Wdrożenie Apps Script: wklej `apps-script/Code.gs`, potem **Wdróż → Zarządzaj wdrożeniami → istniejące wdrożenie Web App → Nowa wersja**. Adres `/exec` zostaje ten sam. Nowe wdrożenie (nie edycja istniejącego) dałoby nowy URL i wymagałoby zmiany `PUBLIC_CHECKIN_API_URL` / fallbacku w `src/config/checkin.ts`.

Sekret admina: Script Properties → `CHECKIN_ADMIN_SECRET`. Każde żądanie coachOS: POST JSON `Content-Type: text/plain;charset=utf-8` z `action` i `admin_secret`.

## Mapowanie na TrainingPeaks Metrics

| Check-in | Kolumna `Odpowiedzi` | TP Metrics | Uwagi |
| --- | --- | --- | --- |
| Tętno spoczynkowe rano | `resting_hr` | Pulse / Resting HR | opcjonalne, 30–220 |
| Masa ciała | `body_weight` | Weight | kg, opcjonalne |
| Godziny snu | `sleep_hours` | Sleep Hours | opcjonalne, 0–16 |
| Jakość snu | `sleep_quality` | Sleep Quality | **1–10**, istniejące pole (nie 1–5) |
| Nogi / świeżość | `legs` | Fatigue / Soreness | **1–10**, 10 = bardzo świeże |
| Stres | `stress` | Stress | 1–10, opcjonalne |
| Nastrój | `mood` | Mood | 1–10, opcjonalne |
| Choroba / kontuzja | `health_status` + `health_note` | Injury / notes | `ok` \| `issue`; notatka wymagana przy `issue` |
| Samopoczucie | `feeling` | (opcjonalnie Overall) | 1–10, istniejące |

Puste pole = `null` w JSON / pusty string w arkuszu. coachOS pomija `null` przy zapisie do TP.

## Mapowanie dostępności na TrainingPeaks

### Godziny tygodnia (check-in)

`hours`: `{ mon, tue, wed, thu, fri, sat, sun }` — liczba godzin 0–24 albo `null`.
`hours_total`: suma tygodnia 0–80 albo `null`.
Zawodnik może wypełnić dni, sumę, albo oba.

Istniejące `availability` (`flex` \| `limited` \| `off` \| `trip`) zostaje bez zmian.

### Okresy (`Dostepnosc`)

Przykład: narty 7–10 stycznia, tylko pływanie.

| Pole | Wartość |
| --- | --- |
| `from` / `to` | `2027-01-07` / `2027-01-10` (włącznie) |
| `status` | `limited` (UI: ograniczona dostępność) albo `unavailable` (niedostępny) |
| `sports` | `swim` — dozwolone: `swim`, `bike`, `run`, `strength` |
| pusta lista `sports` | żadna dyscyplina |
| `hours_per_day` | np. `1.5` albo `null` |
| `note` | np. `narty` |

coachOS tworzy / aktualizuje Availability w TP na każdy dzień `from`…`to`. Przy `deleted: true` usuwa wpis TP o `tp_availability_id`.

## GET zawodnika

`GET <API_URL>?t=<token>&week=<YYYY-MM-DD poniedziałek>`

Odpowiedź jak dotychczas, plus:

```json
{
  "ok": true,
  "existing": {
    "feeling": 7,
    "legs": 8,
    "sleep_quality": 7,
    "resting_hr": 48,
    "body_weight": 72.4,
    "sleep_hours": 7.5,
    "stress": 3,
    "mood": 8,
    "hours": { "mon": 1.5, "tue": 2, "wed": 1, "thu": 2, "fri": 1, "sat": 3, "sun": 2.5 },
    "hours_total": 13
  },
  "availability_periods": [
    {
      "id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      "from": "2027-01-07",
      "to": "2027-01-10",
      "status": "limited",
      "sports": ["swim"],
      "hours_per_day": 1.5,
      "note": "narty",
      "created_at": "2026-12-20T10:00:00+01:00",
      "updated_at": "2026-12-20T10:00:00+01:00"
    }
  ]
}
```

`availability_periods` zawiera tylko `deleted = FALSE` danego zawodnika. Brak zakładki → `[]`.

## POST zawodnika

### Check-in tygodniowy (bez `action`)

```json
{
  "token": "…",
  "week": "2026-12-28",
  "feeling": 7,
  "legs": 8,
  "sleep_tp_status": "matches",
  "sleep_quality": 7,
  "sleep_note": "",
  "availability_mode": "all_flex",
  "availability": { "mon": "flex", "tue": "flex", "wed": "flex", "thu": "flex", "fri": "flex", "sat": "flex", "sun": "flex" },
  "availability_note": "",
  "health_status": "ok",
  "health_note": "",
  "coach_note": "",
  "resting_hr": 48,
  "body_weight": 72.4,
  "sleep_hours": 7.5,
  "stress": 3,
  "mood": 8,
  "hours": { "mon": 1.5, "tue": 2, "wed": 1, "thu": 2, "fri": 1, "sat": 3, "sun": 2.5 },
  "hours_total": 13
}
```

→ `{ "ok": true, "saved": true, "week": "2026-12-28", "updatedAt": "…" }`

Zapis **nie nadpisuje** `coach_feedback`. Nowe kolumny są dopisywane na końcu `Odpowiedzi`.

### `save_availability`

```json
{
  "action": "save_availability",
  "token": "…",
  "id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "from": "2027-01-07",
  "to": "2027-01-10",
  "status": "limited",
  "sports": ["swim"],
  "hours_per_day": 1.5,
  "note": "narty"
}
```

`id` można pominąć — skrypt nada uuid. `sports` może być tablicą albo `"swim,bike"`.
→ `{ "ok": true, "saved": true, "period": { …AvailabilityPeriod } }`

Po zapisie `tp_synced_at` jest czyszczone, żeby coachOS ponownie wysłał okres do TP. `tp_availability_id` zostaje, żeby dało się zaktualizować istniejący wpis.

### `delete_availability`

```json
{ "action": "delete_availability", "token": "…", "id": "3fa85f64-5717-4562-b3fc-2c963f66afa6" }
```

→ `{ "ok": true, "deleted": true, "id": "…" }`

Soft-delete: wiersz zostaje z `deleted = TRUE`.

## POST coachOS

Wspólne błędy: `unauthorized` \| `bad_request` \| `busy` \| `server_error` \| `not_found`.

### `list_responses`

```json
{ "action": "list_responses", "admin_secret": "…", "week": "2026-12-28", "limit": 100 }
```

Każdy element `responses[]` (bez `token`):

```json
{
  "updated_at": "2026-12-28T18:04:11+01:00",
  "week_start": "2026-12-28",
  "tp_id": "123456",
  "athlete_name": "Jan Kowalski",
  "feeling": 7,
  "legs": 8,
  "sleep_tp_status": "matches",
  "sleep_quality": 7,
  "sleep_note": "",
  "availability_mode": "all_flex",
  "availability": { "mon": "flex", "tue": "flex", "wed": "flex", "thu": "flex", "fri": "flex", "sat": "flex", "sun": "flex" },
  "availability_note": "",
  "health_status": "ok",
  "health_note": "",
  "coach_note": "",
  "coach_feedback": "",
  "resting_hr": 48,
  "body_weight": 72.4,
  "sleep_hours": 7.5,
  "stress": 3,
  "mood": 8,
  "hours": { "mon": 1.5, "tue": 2, "wed": 1, "thu": 2, "fri": 1, "sat": 3, "sun": 2.5 },
  "hours_total": 13
}
```

Liczby zdrowotne i godziny: `number` albo `null`.

### `list_availability`

```json
{ "action": "list_availability", "admin_secret": "…", "since": "2026-12-28T18:00:00+01:00" }
```

`since` jest opcjonalne. Gdy podane, wracają rekordy z `updated_at` **ściśle późniejszym** niż `since`.

```json
{
  "ok": true,
  "availability": [
    {
      "id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      "tp_id": "123456",
      "athlete_name": "Jan Kowalski",
      "from": "2027-01-07",
      "to": "2027-01-10",
      "status": "limited",
      "sports": "swim",
      "hours_per_day": 1.5,
      "note": "narty",
      "created_at": "2026-12-20T10:00:00+01:00",
      "updated_at": "2026-12-20T10:00:00+01:00",
      "deleted": false,
      "tp_synced_at": "",
      "tp_availability_id": "",
      "tp_sync_error": ""
    }
  ]
}
```

Uwagi:

- Zwraca **także** `deleted: true`, żeby coachOS skasował Availability w TP.
- **Bez** tokenu zawodnika.
- `sports` w odpowiedzi admina to string z arkusza (`"swim,bike"` albo `""`).
- `deleted` to boolean.
- coachOS powinien synchronizować rekordy, gdzie `tp_synced_at` jest puste albo `updated_at` > `tp_synced_at`.

### `mark_availability_synced`

Sukces:

```json
{
  "action": "mark_availability_synced",
  "admin_secret": "…",
  "id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "tp_availability_id": "987654"
}
```

→ `{ "ok": true, "id": "…", "tp_availability_id": "987654", "tp_synced_at": "…", "tp_sync_error": "" }`

Porażka zapisu w TP:

```json
{
  "action": "mark_availability_synced",
  "admin_secret": "…",
  "id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "error": "TP 409: conflict"
}
```

Ustawia `tp_sync_error`, nie rusza `tp_synced_at`.

Przy usunięciu w TP wyślij sukces z `tp_availability_id` dotychczasowego wpisu albo pustym stringiem.

## Zakładka `Dostepnosc`

Nagłówki (kolejność przy tworzeniu arkusza):

`id` | `tp_id` | `athlete_name` | `from` | `to` | `status` | `sports` | `hours_per_day` | `note` | `created_at` | `updated_at` | `deleted` | `tp_synced_at` | `tp_availability_id` | `tp_sync_error`

Skrypt tworzy zakładkę przy pierwszym zapisie okresu, jeśli jej nie ma.

## Offline

Okres dodany bez sieci zostaje na telefonie w kolejce `szala_checkin_period_queue_<token>` i wysyła się po powrocie online (`save_availability` / `delete_availability`), tak jak szkic check-inu. Nieudany POST check-inu zostawia formularz i kolejkę `szala_checkin_pending_<token>_<week>`.
