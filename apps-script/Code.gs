/**
 * Check-in tygodniowy · szala.coach — backend Google Apps Script dla huba /checkin/.
 * Powiązany z arkuszem „Check-in tygodniowy · szala.coach” (SpreadsheetApp.getActiveSpreadsheet()).
 * Wklej całość do Rozszerzenia → Apps Script (plik Code.gs) i wdróż NOWĄ WERSJĘ istniejącego wdrożenia
 * (Zarządzaj wdrożeniami → ołówek → Wersja: Nowa wersja). Adres /exec zostaje ten sam.
 * Pełny kontrakt JSON dla coachOS: docs/checkin-tp-sync.md w repozytorium szala-coach.
 *
 * Zakładki (kolumny rozpoznawane po nagłówku, kolejność nie ma znaczenia poza dopisywaniem nowych):
 *   Zawodnicy  : token | athlete_name | first_name | tp_id | active | checkin_link
 *   Odpowiedzi : updated_at | week_start | token | tp_id | athlete_name | feeling | legs |
 *                sleep_tp_status | sleep_quality | sleep_note | availability_mode |
 *                availability_json | availability_note | health_status | health_note | coach_note |
 *                coach_feedback  (komentarz trenera; zapis check-inu go NIE nadpisuje)
 *                NOWE kolumny dopisywane na końcu (istniejące A–Q bez zmian):
 *                resting_hr | body_weight | sleep_hours | stress | mood |
 *                hours_json | hours_total
 *                sleep_quality zostaje 1–10 (istniejące pole; coachOS mapuje na TP).
 *                legs zostaje 1–10 świeżość nóg (fatigue/soreness dla TP).
 *   Cele       : token | tp_id | athlete_name | race_a_name | race_a_date | race_a_distance |
 *                race_b_name | race_b_date | race_b_distance | race_c_name | race_c_date |
 *                race_c_distance | block_goal | zones_note | updated_at
 *   Partnerzy  : active | brand | category | discount_label | promo_code | url | notes
 *   Dostepnosc : id | tp_id | athlete_name | from | to | status | sports | hours_per_day | note |
 *                created_at | updated_at | deleted | tp_synced_at | tp_availability_id | tp_sync_error
 *                status: unavailable | limited
 *                sports: lista po przecinku, klucze swim,bike,run,strength; pusta = żadna dyscyplina
 *                deleted: TRUE | FALSE
 *   Przegląd   : (tylko dla trenera, formuły; skrypt jej nie czyta)
 *
 * GET  ?t=<token>&week=<YYYY-MM-DD poniedziałek>
 *   → { ok: true, athlete: { name, firstName }, week,
 *       existing: CheckinFields|null, previous: CheckinFields|null,
 *       goals: { raceA, raceB, raceC, blockGoal, zonesNote, updatedAt }|null,
 *       history: HistoryEntry[]  (maks. 8, od najnowszego tygodnia),
 *       partners: Partner[]  (tylko wiersze z active = TRUE z zakładki Partnerzy; brak zakładki → []),
 *       availability_periods: AvailabilityPeriod[]  (tylko deleted=FALSE tego zawodnika) }
 *   → { ok: false, error: "invalid_token" }
 *
 *   Partner = { brand, category, discountLabel, promoCode, url, notes }  (url tylko http:// lub https://, inaczej "")
 *
 *   CheckinFields = { feeling, legs, sleep_tp_status, sleep_quality, sleep_note, availability_mode,
 *                     availability: { mon..sun }, availability_note, health_status, health_note, coach_note,
 *                     resting_hr, body_weight, sleep_hours, stress, mood,
 *                     hours: { mon..sun }, hours_total }
 *     resting_hr, body_weight, sleep_hours, stress, mood, hours_total: number|null (puste = null)
 *     hours.mon..sun: number|null  (godziny dostępne danego dnia; null = nie podano)
 *   HistoryEntry  = { week, updatedAt, feeling, legs, sleep_tp_status, sleep_quality, sleep_note,
 *                     availability_mode, health_status, health_note, coach_note, coach_feedback }
 *   AvailabilityPeriod = { id, from, to, status, sports: ["swim"|"bike"|"run"|"strength", ...],
 *                          hours_per_day: number|null, note, created_at, updated_at }
 *
 * POST JSON, Content-Type: text/plain;charset=utf-8
 *   Zapis check-inu (bez pola action, jak dotychczas) plus nowe pola opcjonalne:
 *   { token, week, feeling, legs, sleep_tp_status, sleep_quality, sleep_note, availability_mode,
 *     availability: { mon..sun }, availability_note, health_status, health_note, coach_note,
 *     resting_hr?, body_weight?, sleep_hours?, stress?, mood?,
 *     hours?: { mon..sun }, hours_total? }
 *   → { ok: true, saved: true, week, updatedAt }
 *   → { ok: false, error: "invalid_token" | "bad_request" | "busy" | "server_error" }
 *
 *   Zapis okresu dostępności (token zawodnika, bez admin_secret):
 *   { action: "save_availability", token, id?, from, to, status, sports, hours_per_day?, note? }
 *     id pominięte → skrypt nadaje uuid. sports: tablica albo string "swim,bike".
 *     from/to mogą być poza bieżącym tygodniem.
 *     → { ok: true, saved: true, period: AvailabilityPeriod }
 *   { action: "delete_availability", token, id }
 *     → { ok: true, deleted: true, id }   (soft-delete: deleted=TRUE, wiersz zostaje dla coachOS)
 *
 * Wartości z kontraktu PR #3:
 *   dni: flex | limited | off | trip
 *   sleep_tp_status: matches | mismatch | no_data
 *   availability_mode: all_flex | all_trip | previous | custom | flexible
 *   health_status: ok | issue
 *
 * Endpointy trenera / coachOS (POST JSON z polem action):
 *   Konfiguracja sekretu: Apps Script → Ustawienia projektu → Właściwości skryptu (Script Properties),
 *   klucz CHECKIN_ADMIN_SECRET. Bez tej właściwości wszystkie akcje admina zwracają unauthorized.
 *   Każde żądanie admina: { action, admin_secret, ... }
 *   → { ok: false, error: "unauthorized" } gdy sekret nieustawiony/pusty albo admin_secret się nie zgadza.
 *
 *   { action: "sync_cele", admin_secret, athletes: [ { tp_id, race_a_name, race_a_date, race_a_distance,
 *       race_b_name, race_b_date, race_b_distance, race_c_name, race_c_date, race_c_distance,
 *       block_goal, zones_note }, ... ] }   (maks. 100 pozycji)
 *     → { ok: true, updated: <liczba>, skipped: [<tp_id>...], updatedAt }
 *     Dopasowanie po tp_id w zakładce Cele. Nie tworzy wierszy, nie rusza token / athlete_name / Zawodnicy.
 *     Pole pominięte w pozycji = kolumna bez zmian; pole puste "" = wyczyszczenie kolumny.
 *   { action: "list_responses", admin_secret, week?: "YYYY-MM-DD", limit?: 1..500 (domyślnie 100) }
 *     → { ok: true, responses: [ { updated_at, week_start, tp_id, athlete_name, feeling, legs,
 *         sleep_tp_status, sleep_quality, sleep_note, availability_mode, availability: { mon..sun },
 *         availability_note, health_status, health_note, coach_note, coach_feedback,
 *         resting_hr, body_weight, sleep_hours, stress, mood,
 *         hours: { mon..sun }, hours_total } ] }  (bez token!)
 *   { action: "set_feedback", admin_secret, tp_id, week: "YYYY-MM-DD", coach_feedback: string ≤ 2000 }
 *     → { ok: true, updated: true, tp_id, week } | { ok: false, error: "not_found" }
 *   { action: "list_availability", admin_secret, since?: "<updated_at ISO>" }
 *     → { ok: true, availability: [ { id, tp_id, athlete_name, from, to, status, sports,
 *         hours_per_day, note, created_at, updated_at, deleted, tp_synced_at,
 *         tp_availability_id, tp_sync_error } ] }
 *     Zwraca też wiersze z deleted=TRUE, żeby coachOS mógł usunąć wpis w TrainingPeaks.
 *     since: tylko rekordy z updated_at ściśle późniejszym niż since. Bez tokenu zawodnika.
 *     sports w odpowiedzi admina: string "swim,bike" (jak w arkuszu). hours_per_day: number|null.
 *     deleted: boolean.
 *   { action: "mark_availability_synced", admin_secret, id, tp_availability_id?: string, error?: string }
 *     sukces (brak error albo error=""): ustawia tp_availability_id, tp_synced_at=teraz, czyści tp_sync_error
 *     porażka (error niepusty): ustawia tp_sync_error, nie rusza tp_synced_at
 *     → { ok: true, id, tp_availability_id, tp_synced_at, tp_sync_error }
 *     → { ok: false, error: "not_found" }
 *   Błędy admina: unauthorized | bad_request | busy | server_error | not_found
 */

var TZ = 'Europe/Warsaw';
var ATHLETES_SHEET = 'Zawodnicy';
var ANSWERS_SHEET = 'Odpowiedzi';
var GOALS_SHEET = 'Cele';
var PARTNERS_SHEET = 'Partnerzy';
var AVAILABILITY_SHEET = 'Dostepnosc';
var HISTORY_LIMIT = 8;
var AVAILABILITY_STATUSES = ['unavailable', 'limited'];
var SPORT_KEYS = ['swim', 'bike', 'run', 'strength'];
var AVAILABILITY_HEADERS = [
  'id', 'tp_id', 'athlete_name', 'from', 'to', 'status', 'sports', 'hours_per_day', 'note',
  'created_at', 'updated_at', 'deleted', 'tp_synced_at', 'tp_availability_id', 'tp_sync_error'
];

var DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
var DAY_STATUSES = ['flex', 'limited', 'off', 'trip'];
// Starsze wartości z pierwszej wersji aplikacji → wartości kontraktu PR #3.
var LEGACY_DAY = { normalnie: 'flex', malo_czasu: 'limited', wolne: 'off', wyjazd: 'trip' };
var SLEEP_VALUES = ['matches', 'mismatch', 'no_data'];
var LEGACY_SLEEP = { match: 'matches', missing: 'no_data' };
var MODE_VALUES = ['all_flex', 'all_trip', 'previous', 'custom', 'flexible'];
var LEGACY_MODE = { flex: 'all_flex', away: 'all_trip' };

// Kolumny A–P zapisywane przez check-in. coach_feedback należy do trenera.
// Nowe kolumny zdrowotne i godzin dopisywane na końcu — nie wstawiamy ich w środek A–Q.
var ANSWER_HEADERS = [
  'updated_at', 'week_start', 'token', 'tp_id', 'athlete_name', 'feeling', 'legs',
  'sleep_tp_status', 'sleep_quality', 'sleep_note', 'availability_mode',
  'availability_json', 'availability_note', 'health_status', 'health_note', 'coach_note'
];
var ANSWER_HEADERS_EXTRA = [
  'resting_hr', 'body_weight', 'sleep_hours', 'stress', 'mood', 'hours_json', 'hours_total'
];

/* ---------------------------------------------------------------- HTTP */

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    var token = cleanToken_(params.t);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var athlete = token ? findAthlete_(ss, token) : null;
    if (!athlete) return json_({ ok: false, error: 'invalid_token' });

    var week = normalizeWeek_(params.week) || upcomingMonday_();
    var prevWeek = addDays_(week, -7);
    var answers = readAnswers_(ss);

    var existing = findAnswerRow_(answers, token, week);
    var previous = findAnswerRow_(answers, token, prevWeek);

    return json_({
      ok: true,
      athlete: { name: athlete.name, firstName: athlete.firstName },
      week: week,
      existing: existing ? serializeFields_(existing.record) : null,
      previous: previous ? serializeFields_(previous.record) : null,
      goals: readGoals_(ss, token, athlete.tpId),
      history: buildHistory_(answers, token, HISTORY_LIMIT),
      partners: readPartners_(ss),
      availability_periods: listAthleteAvailability_(ss, athlete)
    });
  } catch (err) {
    return json_({ ok: false, error: 'server_error' });
  }
}

function doPost(e) {
  var body;
  try {
    var raw = e && e.postData && e.postData.contents;
    if (!raw && e && e.parameter && e.parameter.payload) raw = e.parameter.payload;
    body = JSON.parse(raw || '');
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('bad body');
  } catch (err) {
    return json_({ ok: false, error: 'bad_request' });
  }

  // Akcje trenera / coachOS — osobna ścieżka; zapis check-inu zawodnika poniżej bez zmian.
  if (isAdminAction_(body.action)) return handleAdmin_(body);
  if (body.action === 'save_availability') return saveAvailability_(body);
  if (body.action === 'delete_availability') return deleteAvailability_(body);

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (err) {
    return json_({ ok: false, error: 'busy' });
  }

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var token = cleanToken_(body.token || body.t);
    var athlete = token ? findAthlete_(ss, token) : null;
    if (!athlete) return json_({ ok: false, error: 'invalid_token' });

    var week = normalizeWeek_(body.week || body.week_start) || upcomingMonday_();
    var sheet = ss.getSheetByName(ANSWERS_SHEET);
    if (!sheet) return json_({ ok: false, error: 'server_error' });
    ensureAnswerHeaders_(sheet);

    var answers = readAnswers_(ss);
    var existing = findAnswerRow_(answers, token, week);
    var updatedAt = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
    var values = buildAnswerValues_(body, athlete, token, week, updatedAt, existing ? existing.record : null);

    var targetRow = existing ? existing.rowNumber : Math.max(sheet.getLastRow(), 1) + 1;

    // Zapis po nazwach nagłówków, tylko kolumny A–P. coach_feedback (i każda inna kolumna
    // spoza ANSWER_HEADERS) zostaje przy nadpisaniu nietknięta.
    var header = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), ANSWER_HEADERS.length))
      .getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
    var writeKeys = ANSWER_HEADERS.concat(ANSWER_HEADERS_EXTRA);
    for (var i = 0; i < writeKeys.length; i++) {
      var key = writeKeys[i];
      var idx = header.indexOf(key);
      var col = idx >= 0 ? idx + 1 : (i < ANSWER_HEADERS.length ? i + 1 : 0);
      if (col < 1) continue; // brak nowej kolumny i ensure nie dopisał — pomiń
      if (header[col - 1] === 'coach_feedback') continue; // nigdy nie piszemy w kolumnę trenera
      var cell = sheet.getRange(targetRow, col);
      cell.setNumberFormat('@'); // tekst: daty i tokeny bez przekształceń
      cell.setValue(values[key]);
    }
    SpreadsheetApp.flush();

    return json_({ ok: true, saved: true, week: week, updatedAt: updatedAt });
  } catch (err) {
    return json_({ ok: false, error: 'server_error' });
  } finally {
    lock.releaseLock();
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------------------------------------------------------- admin (coachOS) */

var ADMIN_ACTIONS = ['sync_cele', 'list_responses', 'set_feedback', 'list_availability', 'mark_availability_synced'];
var ADMIN_SECRET_KEY = 'CHECKIN_ADMIN_SECRET';
var ADMIN_LOCK_MS = 15000;
var SYNC_CELE_MAX = 100;
var LIST_DEFAULT_LIMIT = 100;
var LIST_MAX_LIMIT = 500;

// Kolumny Cele, które wolno zmieniać przez sync_cele (nigdy token / tp_id / athlete_name).
var CELE_SYNC_FIELDS = [
  'race_a_name', 'race_a_date', 'race_a_distance', 'race_b_name', 'race_b_date', 'race_b_distance',
  'race_c_name', 'race_c_date', 'race_c_distance', 'block_goal', 'zones_note'
];

function isAdminAction_(action) {
  return typeof action === 'string' && ADMIN_ACTIONS.indexOf(action) >= 0;
}

// Porównanie bez wczesnego wyjścia (czas niezależny od miejsca pierwszej różnicy).
function constantTimeEqual_(a, b) {
  a = String(a == null ? '' : a);
  b = String(b == null ? '' : b);
  var diff = a.length ^ b.length;
  var n = Math.max(a.length, b.length);
  for (var i = 0; i < n; i++) {
    var ca = i < a.length ? a.charCodeAt(i) : 0;
    var cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function adminAuthorized_(body) {
  var expected = '';
  try {
    expected = PropertiesService.getScriptProperties().getProperty(ADMIN_SECRET_KEY);
  } catch (err) {
    expected = '';
  }
  expected = expected == null ? '' : String(expected);
  var given = body.admin_secret;
  if (!expected.trim()) return false; // sekret nieustawiony lub pusty → zawsze odmowa
  if (typeof given !== 'string' || !given) return false;
  return constantTimeEqual_(given, expected);
}

function handleAdmin_(body) {
  if (!adminAuthorized_(body)) return json_({ ok: false, error: 'unauthorized' });
  try {
    if (body.action === 'sync_cele') return syncCele_(body);
    if (body.action === 'list_responses') return listResponses_(body);
    if (body.action === 'set_feedback') return setFeedback_(body);
    if (body.action === 'list_availability') return listAvailability_(body);
    if (body.action === 'mark_availability_synced') return markAvailabilitySynced_(body);
  } catch (err) {
    return json_({ ok: false, error: 'server_error' });
  }
  return json_({ ok: false, error: 'bad_request' });
}

function adminNow_() {
  return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
}

// Tekst do komórki: przycięcie do max znaków, ochrona przed formułą (= + - @ oraz tab/CR na początku).
function adminCellText_(value, max, keepNewlines) {
  var s = String(value == null ? '' : value);
  if (s.charAt(0) === "'") s = s.slice(1); // nie dubluj apostrofu przy ponownym syncu
  s = keepNewlines ? s.replace(/\r\n?/g, '\n').trim() : s.replace(/\s+/g, ' ').trim();
  s = s.slice(0, max);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return s;
}

function adminDate_(value) {
  if (value == null) return '';
  var s = String(value).trim();
  if (!s) return '';
  var n = normalizeDateText_(s);
  return isValidIsoDate_(n) ? n : '';
}

function tpIdText_(value) {
  if (typeof value === 'number') return isFinite(value) ? idText_(String(value)) : '';
  if (typeof value !== 'string') return '';
  return idText_(value);
}

function writeTextCell_(sheet, row, col, value) {
  var cell = sheet.getRange(row, col);
  cell.setNumberFormat('@');
  cell.setValue(value);
}

/* ---- sync_cele */

function syncCele_(body) {
  var athletes = body.athletes;
  if (!Array.isArray(athletes) || athletes.length > SYNC_CELE_MAX) {
    return json_({ ok: false, error: 'bad_request' });
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(ADMIN_LOCK_MS)) return json_({ ok: false, error: 'busy' });
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(GOALS_SHEET);
    if (!sheet) return json_({ ok: false, error: 'server_error' });

    var lastRow = sheet.getLastRow();
    var width = Math.max(sheet.getLastColumn(), 1);
    var values = lastRow >= 1 ? sheet.getRange(1, 1, lastRow, width).getDisplayValues() : [];
    var header = values.length ? values[0].map(function (h) { return String(h).trim().toLowerCase(); }) : [];
    var tpIdx = header.indexOf('tp_id');
    if (tpIdx < 0) return json_({ ok: false, error: 'server_error' });

    var rowsByTp = {};
    for (var r = 1; r < values.length; r++) {
      var id = idText_(values[r][tpIdx]);
      if (!id) continue;
      if (!rowsByTp[id]) rowsByTp[id] = [];
      rowsByTp[id].push(r + 1);
    }

    var updatedAt = adminNow_();
    var updated = 0;
    var skipped = [];

    for (var i = 0; i < athletes.length; i++) {
      var item = athletes[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        skipped.push('');
        continue;
      }
      var tp = tpIdText_(item.tp_id);
      var targets = tp ? rowsByTp[tp] : null;
      if (!targets) {
        skipped.push(tp);
        continue; // nie tworzymy nowych wierszy
      }

      var patch = {};
      for (var f = 0; f < CELE_SYNC_FIELDS.length; f++) {
        var key = CELE_SYNC_FIELDS[f];
        if (!Object.prototype.hasOwnProperty.call(item, key) || item[key] === undefined || item[key] === null) continue;
        var v = item[key];
        if (/_date$/.test(key)) patch[key] = adminDate_(v);
        else if (/_name$/.test(key)) patch[key] = adminCellText_(v, 200, false);
        else if (/_distance$/.test(key)) patch[key] = adminCellText_(v, 80, false);
        else if (key === 'block_goal') patch[key] = adminCellText_(v, 1000, true);
        else if (key === 'zones_note') patch[key] = adminCellText_(v, 2000, true);
      }
      patch.updated_at = updatedAt;

      for (var t = 0; t < targets.length; t++) {
        for (var k in patch) {
          if (k === 'token' || k === 'tp_id' || k === 'athlete_name') continue; // zabezpieczenie
          var col = header.indexOf(k);
          if (col < 0) continue; // brak kolumny w arkuszu → nie dopisujemy nowych kolumn
          writeTextCell_(sheet, targets[t], col + 1, patch[k]);
        }
      }
      updated++;
    }
    SpreadsheetApp.flush();
    return json_({ ok: true, updated: updated, skipped: skipped, updatedAt: updatedAt });
  } catch (err) {
    return json_({ ok: false, error: 'server_error' });
  } finally {
    lock.releaseLock();
  }
}

/* ---- list_responses */

function parseLimit_(value) {
  if (value === undefined || value === null || value === '') return LIST_DEFAULT_LIMIT;
  var n = Number(value);
  if (!isFinite(n)) return LIST_DEFAULT_LIMIT;
  n = Math.floor(n);
  return Math.min(LIST_MAX_LIMIT, Math.max(1, n));
}

function listResponses_(body) {
  var week = null;
  if (body.week !== undefined && body.week !== null && body.week !== '') {
    if (typeof body.week !== 'string' || !isValidIsoDate_(body.week.trim())) {
      return json_({ ok: false, error: 'bad_request' });
    }
    week = body.week.trim();
  }
  var limit = parseLimit_(body.limit);

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var answers = readAnswers_(ss);
  var list = [];
  for (var i = 0; i < answers.rows.length; i++) {
    var row = answers.rows[i];
    if (row.every(function (c) { return c === '' || c == null; })) continue;
    var rec = rowToRecord_(answers, row);
    var wk = normalizeDateText_(rec.week_start);
    if (week && wk !== week) continue;
    list.push({
      order: i,
      item: {
        updated_at: rec.updated_at || '',
        week_start: wk,
        tp_id: idText_(rec.tp_id),
        athlete_name: rec.athlete_name || '',
        feeling: toScoreOrNull_(rec.feeling),
        legs: toScoreOrNull_(rec.legs),
        sleep_tp_status: rec.sleep_tp_status || '',
        sleep_quality: toScoreOrNull_(rec.sleep_quality),
        sleep_note: rec.sleep_note || '',
        availability_mode: rec.availability_mode || '',
        availability: parseAvailability_(rec.availability_json),
        availability_note: rec.availability_note || '',
        health_status: rec.health_status || '',
        health_note: rec.health_note || '',
        coach_note: rec.coach_note || '',
        coach_feedback: rec.coach_feedback || '',
        resting_hr: toNumberOrNull_(rec.resting_hr),
        body_weight: toNumberOrNull_(rec.body_weight),
        sleep_hours: toNumberOrNull_(rec.sleep_hours),
        stress: toNumberOrNull_(rec.stress),
        mood: toNumberOrNull_(rec.mood),
        hours: parseHours_(rec.hours_json),
        hours_total: toNumberOrNull_(rec.hours_total)
      }
    });
  }

  list.sort(function (a, b) {
    if (a.item.week_start !== b.item.week_start) return a.item.week_start < b.item.week_start ? 1 : -1;
    var ua = sortStamp_(a.item.updated_at);
    var ub = sortStamp_(b.item.updated_at);
    if (ua !== ub) return ua < ub ? 1 : -1;
    return b.order - a.order;
  });

  return json_({ ok: true, responses: list.slice(0, limit).map(function (x) { return x.item; }) });
}

// updated_at do sortowania: ISO z datą → epoch ms (porównywalne między offsetami); inne → tekst.
function sortStamp_(value) {
  var s = String(value || '').trim();
  var t = Date.parse(s);
  if (isFinite(t) && /^\d{4}-\d{2}-\d{2}T/.test(s)) return String(t + 1e15);
  return s;
}

/* ---- set_feedback */

function setFeedback_(body) {
  var tp = tpIdText_(body.tp_id);
  if (!tp) return json_({ ok: false, error: 'bad_request' });
  if (typeof body.week !== 'string' || !isValidIsoDate_(body.week.trim())) {
    return json_({ ok: false, error: 'bad_request' });
  }
  var week = body.week.trim();
  if (typeof body.coach_feedback !== 'string' || body.coach_feedback.length > 2000) {
    return json_({ ok: false, error: 'bad_request' });
  }
  var feedback = adminCellText_(body.coach_feedback, 2000, true);

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(ADMIN_LOCK_MS)) return json_({ ok: false, error: 'busy' });
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(ANSWERS_SHEET);
    if (!sheet) return json_({ ok: false, error: 'server_error' });
    ensureAnswerHeaders_(sheet);

    var answers = readAnswers_(ss);
    var tpIdx = answers.header.indexOf('tp_id');
    var wkIdx = answers.header.indexOf('week_start');
    var fbIdx = answers.header.indexOf('coach_feedback');
    if (tpIdx < 0) tpIdx = 3;
    if (wkIdx < 0) wkIdx = 1;
    if (fbIdx < 0) return json_({ ok: false, error: 'server_error' });

    var target = -1;
    for (var i = 0; i < answers.rows.length; i++) {
      var row = answers.rows[i];
      if (idText_(row[tpIdx]) !== tp) continue;
      if (normalizeDateText_(row[wkIdx]) !== week) continue;
      target = i + 2; // przy duplikacie wygrywa ostatni (jak w findAnswerRow_)
    }
    if (target < 0) return json_({ ok: false, error: 'not_found' });

    writeTextCell_(sheet, target, fbIdx + 1, feedback);
    SpreadsheetApp.flush();
    return json_({ ok: true, updated: true, tp_id: tp, week: week });
  } catch (err) {
    return json_({ ok: false, error: 'server_error' });
  } finally {
    lock.releaseLock();
  }
}

/* ---------------------------------------------------------------- Zawodnicy */

function cleanToken_(value) {
  var t = String(value == null ? '' : value).trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(t)) return '';
  return t;
}

function isActive_(value) {
  if (value === true) return true;
  var s = String(value == null ? '' : value).trim().toUpperCase();
  return s === 'TRUE' || s === 'PRAWDA' || s === 'TAK' || s === 'YES' || s === '1';
}

function findAthlete_(ss, token) {
  var sheet = ss.getSheetByName(ATHLETES_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var values = sheet.getRange(1, 1, sheet.getLastRow(), Math.max(sheet.getLastColumn(), 5)).getValues();
  var header = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
  var col = {
    token: indexOr_(header, 'token', 0),
    name: indexOr_(header, 'athlete_name', 1),
    first: indexOr_(header, 'first_name', 2),
    tp: indexOr_(header, 'tp_id', 3),
    active: indexOr_(header, 'active', 4)
  };
  for (var i = 1; i < values.length; i++) {
    var stored = String(values[i][col.token] == null ? '' : values[i][col.token]).trim();
    if (stored !== token) continue;
    if (!isActive_(values[i][col.active])) return null;
    var name = String(values[i][col.name] || '').trim();
    var first = String(values[i][col.first] || '').trim() || name.split(/\s+/)[0] || '';
    return { name: name, firstName: first, tpId: idText_(values[i][col.tp]) };
  }
  return null;
}

function indexOr_(header, name, fallback) {
  var i = header.indexOf(name);
  return i >= 0 ? i : fallback;
}

function idText_(value) {
  var s = String(value == null ? '' : value).trim();
  if (s.charAt(0) === "'") s = s.slice(1);
  if (/^\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, '');
  return s;
}

/* ---------------------------------------------------------------- Odpowiedzi */

function ensureAnswerHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    var initial = ANSWER_HEADERS.concat(['coach_feedback']).concat(ANSWER_HEADERS_EXTRA);
    sheet.getRange(1, 1, 1, initial.length).setValues([initial]);
    return;
  }
  var header = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0]
    .map(function (h) { return String(h).trim().toLowerCase(); });
  if (header.indexOf('coach_feedback') < 0 && header.indexOf('coach_note') >= 0) {
    sheet.getRange(1, header.indexOf('coach_note') + 2).setValue('coach_feedback');
    header = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0]
      .map(function (h) { return String(h).trim().toLowerCase(); });
  }
  var lastCol = Math.max(sheet.getLastColumn(), header.length);
  for (var i = 0; i < ANSWER_HEADERS_EXTRA.length; i++) {
    var extra = ANSWER_HEADERS_EXTRA[i];
    if (header.indexOf(extra) >= 0) continue;
    lastCol += 1;
    sheet.getRange(1, lastCol).setValue(extra);
    header.push(extra);
  }
}

function readAnswers_(ss) {
  var sheet = ss.getSheetByName(ANSWERS_SHEET);
  if (!sheet || sheet.getLastRow() < 2) {
    return { header: ANSWER_HEADERS.concat(['coach_feedback']).concat(ANSWER_HEADERS_EXTRA), rows: [] };
  }
  var width = Math.max(sheet.getLastColumn(), ANSWER_HEADERS.length + 1 + ANSWER_HEADERS_EXTRA.length);
  // getDisplayValues: daty zostają tekstem, bez przesunięć strefy czasowej.
  var values = sheet.getRange(1, 1, sheet.getLastRow(), width).getDisplayValues();
  var header = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
  return { header: header, rows: values.slice(1) };
}

function cell_(answers, row, key, fallbackIdx) {
  var idx = answers.header.indexOf(key);
  if (idx < 0) idx = fallbackIdx;
  if (idx === undefined || idx < 0 || idx >= row.length) return '';
  var v = row[idx];
  if (v == null) return '';
  var s = String(v);
  return s.charAt(0) === "'" ? s.slice(1) : s;
}

function rowToRecord_(answers, row) {
  var rec = {};
  for (var i = 0; i < ANSWER_HEADERS.length; i++) {
    rec[ANSWER_HEADERS[i]] = cell_(answers, row, ANSWER_HEADERS[i], i);
  }
  rec.coach_feedback = cell_(answers, row, 'coach_feedback', 16);
  for (var e = 0; e < ANSWER_HEADERS_EXTRA.length; e++) {
    rec[ANSWER_HEADERS_EXTRA[e]] = cell_(answers, row, ANSWER_HEADERS_EXTRA[e], -1);
  }
  return rec;
}

function findAnswerRow_(answers, token, week) {
  var found = null;
  for (var i = 0; i < answers.rows.length; i++) {
    var row = answers.rows[i];
    if (cell_(answers, row, 'token', 2).trim() !== token) continue;
    if (normalizeDateText_(cell_(answers, row, 'week_start', 1)) !== week) continue;
    found = { rowNumber: i + 2, record: rowToRecord_(answers, row) }; // przy duplikacie wygrywa ostatni
  }
  return found;
}

function normDay_(value) {
  var v = String(value == null ? '' : value).trim();
  if (DAY_STATUSES.indexOf(v) >= 0) return v;
  if (LEGACY_DAY[v]) return LEGACY_DAY[v];
  return 'flex';
}

function normSleep_(value) {
  var v = String(value == null ? '' : value).trim();
  if (SLEEP_VALUES.indexOf(v) >= 0) return v;
  if (LEGACY_SLEEP[v]) return LEGACY_SLEEP[v];
  return 'matches';
}

function parseAvailability_(text) {
  var obj = null;
  if (text) {
    try { obj = typeof text === 'string' ? JSON.parse(text) : text; } catch (err) { obj = null; }
  }
  var out = {};
  for (var j = 0; j < DAYS.length; j++) {
    out[DAYS[j]] = obj && typeof obj === 'object' ? normDay_(obj[DAYS[j]]) : 'flex';
  }
  return out;
}

function inferMode_(availability) {
  var values = DAYS.map(function (d) { return availability[d]; });
  if (values.every(function (v) { return v === 'flex'; })) return 'all_flex';
  if (values.every(function (v) { return v === 'trip'; })) return 'all_trip';
  return 'custom';
}

function normMode_(value, availability) {
  var v = String(value == null ? '' : value).trim();
  if (MODE_VALUES.indexOf(v) >= 0) return v === 'flexible' ? 'all_flex' : v;
  if (LEGACY_MODE[v]) return LEGACY_MODE[v];
  return inferMode_(availability);
}

function normHealth_(value) {
  return String(value == null ? '' : value).trim() === 'issue' ? 'issue' : 'ok';
}

// existing / previous w kształcie CheckinFields z PR #3.
function serializeFields_(rec) {
  var availability = parseAvailability_(rec.availability_json);
  return {
    feeling: toScoreOrNull_(rec.feeling),
    legs: toScoreOrNull_(rec.legs),
    sleep_tp_status: normSleep_(rec.sleep_tp_status),
    sleep_quality: toScoreOrNull_(rec.sleep_quality),
    sleep_note: rec.sleep_note || '',
    availability_mode: normMode_(rec.availability_mode, availability),
    availability: availability,
    availability_note: rec.availability_note || '',
    health_status: normHealth_(rec.health_status),
    health_note: rec.health_note || '',
    coach_note: rec.coach_note || '',
    resting_hr: toNumberOrNull_(rec.resting_hr),
    body_weight: toNumberOrNull_(rec.body_weight),
    sleep_hours: toNumberOrNull_(rec.sleep_hours),
    stress: toNumberOrNull_(rec.stress),
    mood: toNumberOrNull_(rec.mood),
    hours: parseHours_(rec.hours_json),
    hours_total: toNumberOrNull_(rec.hours_total),
    updated_at: rec.updated_at || '',
    week: normalizeDateText_(rec.week_start)
  };
}

function extractAvailability_(body) {
  var src = body.availability;
  if (typeof src === 'string') {
    try { src = JSON.parse(src); } catch (err) { src = null; }
  }
  if (!src || typeof src !== 'object') {
    if (body.availability_json) {
      try { src = typeof body.availability_json === 'string' ? JSON.parse(body.availability_json) : body.availability_json; } catch (err) { src = null; }
    }
  }
  if (!src || typeof src !== 'object') {
    var hasDay = DAYS.some(function (d) { return body[d] !== undefined && body[d] !== null && body[d] !== ''; });
    src = hasDay ? body : null;
  }
  var out = {};
  for (var j = 0; j < DAYS.length; j++) out[DAYS[j]] = src ? normDay_(src[DAYS[j]]) : 'flex';
  return out;
}

function buildAnswerValues_(body, athlete, token, week, updatedAt, previousRecord) {
  var feeling = pickScore_(body, ['feeling', 'wellbeing']);
  var legs = pickScore_(body, ['legs']);
  if (legs === null) legs = feeling;

  var sleepStatus = normSleep_(pickString_(body, ['sleep_tp_status', 'sleep_tp']));
  var sleepQuality = pickScore_(body, ['sleep_quality']);
  var sleepNote = sleepStatus === 'matches' ? '' : clip_(pickString_(body, ['sleep_note']), 300);

  var availability = extractAvailability_(body);
  var mode = normMode_(pickString_(body, ['availability_mode']), availability);

  var health = normHealth_(pickString_(body, ['health_status', 'health']));
  var healthNote = health === 'issue' ? clip_(pickString_(body, ['health_note']), 300) : '';

  // coach_note to notatka zawodnika do trenera (pole w formularzu PR #3) — zapisujemy to, co przyszło.
  var coachNote = hasKey_(body, ['coach_note'])
    ? clip_(pickString_(body, ['coach_note']), 500)
    : (previousRecord ? previousRecord.coach_note : '');

  var hours = extractHours_(body, previousRecord);
  var hoursTotal = hasKey_(body, ['hours_total'])
    ? optionalNumberText_(body.hours_total, 0, 80)
    : (previousRecord ? previousRecord.hours_total || '' : '');

  var out = {
    updated_at: updatedAt,
    week_start: week,
    token: token,
    tp_id: athlete.tpId,
    athlete_name: athlete.name,
    feeling: feeling === null ? '' : String(feeling),
    legs: legs === null ? '' : String(legs),
    sleep_tp_status: sleepStatus,
    sleep_quality: sleepQuality === null ? '' : String(sleepQuality),
    sleep_note: sleepNote,
    availability_mode: mode,
    availability_json: JSON.stringify(availability),
    availability_note: clip_(pickString_(body, ['availability_note']), 300),
    health_status: health,
    health_note: healthNote,
    coach_note: coachNote,
    resting_hr: optionalField_(body, previousRecord, 'resting_hr', 30, 220, true),
    body_weight: optionalField_(body, previousRecord, 'body_weight', 30, 250, false),
    sleep_hours: optionalField_(body, previousRecord, 'sleep_hours', 0, 16, false),
    stress: optionalField_(body, previousRecord, 'stress', 1, 10, true),
    mood: optionalField_(body, previousRecord, 'mood', 1, 10, true),
    hours_json: JSON.stringify(hours),
    hours_total: hoursTotal
  };
  for (var k in out) out[k] = safeText_(out[k]);
  return out;
}

/* ---------------------------------------------------------------- historia */

// Wpisy tego zawodnika (po tokenie), jeden na tydzień (najświeższy), od najnowszego tygodnia, maks. limit.
function buildHistory_(answers, token, limit) {
  var byWeek = {};
  for (var i = 0; i < answers.rows.length; i++) {
    var row = answers.rows[i];
    if (cell_(answers, row, 'token', 2).trim() !== token) continue;
    var rec = rowToRecord_(answers, row);
    var week = normalizeDateText_(rec.week_start);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) continue;
    byWeek[week] = rec; // późniejszy wiersz nadpisuje wcześniejszy
  }
  var weeks = Object.keys(byWeek).sort().reverse().slice(0, limit);
  return weeks.map(function (week) {
    var rec = byWeek[week];
    var availability = parseAvailability_(rec.availability_json);
    return {
      week: week,
      updatedAt: rec.updated_at || '',
      feeling: toScoreOrNull_(rec.feeling) || 0,
      legs: toScoreOrNull_(rec.legs) || 0,
      sleep_tp_status: normSleep_(rec.sleep_tp_status),
      sleep_quality: toScoreOrNull_(rec.sleep_quality) || 0,
      sleep_note: rec.sleep_note || '',
      availability_mode: normMode_(rec.availability_mode, availability),
      health_status: normHealth_(rec.health_status),
      health_note: rec.health_note || '',
      coach_note: rec.coach_note || '',
      coach_feedback: rec.coach_feedback || ''
    };
  });
}

/* ---------------------------------------------------------------- Cele */

function goalDate_(value) {
  var s = String(value == null ? '' : value).trim();
  if (!s) return '';
  var n = normalizeDateText_(s);
  return /^\d{4}-\d{2}-\d{2}$/.test(n) ? n : s;
}

function race_(name, date, distance) {
  name = String(name || '').trim();
  if (!name) return null; // PR #3: start bez nazwy = brak startu
  var race = { name: name, date: goalDate_(date) };
  distance = String(distance || '').trim();
  if (distance) race.distance = distance;
  return race;
}

// Cele zawodnika: dopasowanie po tokenie, a gdy w Cele nie ma kolumny token — po tp_id.
function readGoals_(ss, token, tpId) {
  var sheet = ss.getSheetByName(GOALS_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var values = sheet.getRange(1, 1, sheet.getLastRow(), Math.max(sheet.getLastColumn(), 1)).getDisplayValues();
  var header = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
  var tokenIdx = header.indexOf('token');
  var tpIdx = header.indexOf('tp_id');
  var id = idText_(tpId);

  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    var match = false;
    if (tokenIdx >= 0 && String(row[tokenIdx] || '').trim()) {
      match = String(row[tokenIdx]).trim() === token;
    } else if (tpIdx >= 0 && id) {
      match = idText_(row[tpIdx]) === id;
    }
    if (!match) continue;

    var f = {};
    var keys = ['race_a_name', 'race_a_date', 'race_a_distance', 'race_b_name', 'race_b_date', 'race_b_distance',
      'race_c_name', 'race_c_date', 'race_c_distance', 'block_goal', 'zones_note', 'updated_at'];
    for (var k = 0; k < keys.length; k++) {
      var idx = header.indexOf(keys[k]);
      f[keys[k]] = idx >= 0 && row[idx] != null ? String(row[idx]).trim() : '';
    }
    var goals = {
      raceA: race_(f.race_a_name, f.race_a_date, f.race_a_distance),
      raceB: race_(f.race_b_name, f.race_b_date, f.race_b_distance),
      raceC: race_(f.race_c_name, f.race_c_date, f.race_c_distance),
      blockGoal: f.block_goal,
      zonesNote: f.zones_note,
      updatedAt: f.updated_at ? (goalDate_(f.updated_at) || f.updated_at) : ''
    };
    if (!goals.raceA && !goals.raceB && !goals.raceC && !goals.blockGoal && !goals.zonesNote) return null;
    return goals;
  }
  return null;
}

/* ---------------------------------------------------------------- Partnerzy */

var PARTNER_LIMITS = { brand: 120, category: 80, discountLabel: 120, promoCode: 80, notes: 1000 };
var PARTNERS_MAX = 50;

// active: boolean TRUE albo tekst TRUE / PRAWDA (checkbox lub wpis ręczny). Wszystko inne = nieaktywny.
function isPartnerActive_(value) {
  if (value === true) return true;
  var s = String(value == null ? '' : value).trim().toUpperCase();
  return s === 'TRUE' || s === 'PRAWDA';
}

// Tekst partnera: bez znaków sterujących, białe znaki zwinięte, przycięte, maks. długość.
function partnerText_(value, max) {
  var s = String(value == null ? '' : value);
  if (s.charAt(0) === "'") s = s.slice(1);
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
  return s.slice(0, max);
}

// URL: wyłącznie http:// lub https://, bez spacji i znaków < > " ' oraz \ . Inaczej "".
function partnerUrl_(value) {
  var s = String(value == null ? '' : value).trim();
  if (!/^https?:\/\/[^\s]+$/i.test(s)) return '';
  if (/[<>"'\u005C\u0000-\u001F]/.test(s)) return '';
  return s.slice(0, 500);
}

// Aktywni partnerzy z zakładki Partnerzy. Brak zakładki / błąd odczytu → [] (check-in działa dalej).
function readPartners_(ss) {
  try {
    var sheet = ss.getSheetByName(PARTNERS_SHEET);
    if (!sheet || sheet.getLastRow() < 2) return [];
    var values = sheet.getRange(1, 1, sheet.getLastRow(), Math.max(sheet.getLastColumn(), 1)).getValues();
    var header = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
    var col = {
      active: header.indexOf('active'),
      brand: header.indexOf('brand'),
      category: header.indexOf('category'),
      discountLabel: header.indexOf('discount_label'),
      promoCode: header.indexOf('promo_code'),
      url: header.indexOf('url'),
      notes: header.indexOf('notes')
    };
    if (col.active < 0 || col.brand < 0) return [];
    var get = function (row, key) {
      var i = col[key];
      return i >= 0 && i < row.length ? row[i] : '';
    };
    var out = [];
    for (var r = 1; r < values.length && out.length < PARTNERS_MAX; r++) {
      var row = values[r];
      if (!isPartnerActive_(get(row, 'active'))) continue;
      var brand = partnerText_(get(row, 'brand'), PARTNER_LIMITS.brand);
      if (!brand) continue; // wiersz bez marki pomijamy
      out.push({
        brand: brand,
        category: partnerText_(get(row, 'category'), PARTNER_LIMITS.category),
        discountLabel: partnerText_(get(row, 'discountLabel'), PARTNER_LIMITS.discountLabel),
        promoCode: partnerText_(get(row, 'promoCode'), PARTNER_LIMITS.promoCode),
        url: partnerUrl_(get(row, 'url')),
        notes: partnerText_(get(row, 'notes'), PARTNER_LIMITS.notes)
      });
    }
    return out;
  } catch (err) {
    return [];
  }
}

/* ---------------------------------------------------------------- Dostepnosc */

function isDeleted_(value) {
  if (value === true) return true;
  var s = String(value == null ? '' : value).trim().toUpperCase();
  return s === 'TRUE' || s === 'PRAWDA' || s === '1' || s === 'YES' || s === 'TAK';
}

function boolText_(value) {
  return isDeleted_(value) ? 'TRUE' : 'FALSE';
}

function sportsList_(value) {
  var raw = [];
  if (Array.isArray(value)) raw = value;
  else raw = String(value == null ? '' : value).split(/[,\s]+/);
  var seen = {};
  var out = [];
  for (var i = 0; i < raw.length; i++) {
    var key = String(raw[i] == null ? '' : raw[i]).trim().toLowerCase();
    if (SPORT_KEYS.indexOf(key) < 0 || seen[key]) continue;
    seen[key] = true;
    out.push(key);
  }
  return out;
}

function sportsText_(value) {
  return sportsList_(value).join(',');
}

function periodStatus_(value) {
  var v = String(value == null ? '' : value).trim().toLowerCase();
  if (v === 'niedostepny' || v === 'niedostępny' || v === 'off' || v === 'unavailable') return 'unavailable';
  if (v === 'limited' || v === 'ograniczona' || v === 'ograniczona dostepnosc' || v === 'ograniczona dostępność') return 'limited';
  return '';
}

function uuidText_(value) {
  var s = String(value == null ? '' : value).trim();
  if (s.charAt(0) === "'") s = s.slice(1);
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(s)) return '';
  return s;
}

function ensureAvailabilitySheet_(ss) {
  var sheet = ss.getSheetByName(AVAILABILITY_SHEET);
  if (!sheet) sheet = ss.insertSheet(AVAILABILITY_SHEET);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, AVAILABILITY_HEADERS.length).setValues([AVAILABILITY_HEADERS]);
    return sheet;
  }
  var header = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0]
    .map(function (h) { return String(h).trim().toLowerCase(); });
  var lastCol = Math.max(sheet.getLastColumn(), header.length);
  for (var i = 0; i < AVAILABILITY_HEADERS.length; i++) {
    if (header.indexOf(AVAILABILITY_HEADERS[i]) >= 0) continue;
    lastCol += 1;
    sheet.getRange(1, lastCol).setValue(AVAILABILITY_HEADERS[i]);
    header.push(AVAILABILITY_HEADERS[i]);
  }
  return sheet;
}

function readAvailability_(ss) {
  var sheet = ss.getSheetByName(AVAILABILITY_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return { header: AVAILABILITY_HEADERS.slice(), rows: [] };
  var width = Math.max(sheet.getLastColumn(), AVAILABILITY_HEADERS.length);
  var values = sheet.getRange(1, 1, sheet.getLastRow(), width).getDisplayValues();
  var header = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
  return { header: header, rows: values.slice(1), sheet: sheet };
}

function availCell_(table, row, key) {
  var idx = table.header.indexOf(key);
  if (idx < 0 || idx >= row.length) return '';
  var v = row[idx];
  if (v == null) return '';
  var s = String(v);
  return s.charAt(0) === "'" ? s.slice(1) : s;
}

function rowToPeriod_(table, row) {
  return {
    id: uuidText_(availCell_(table, row, 'id')),
    tp_id: idText_(availCell_(table, row, 'tp_id')),
    athlete_name: availCell_(table, row, 'athlete_name'),
    from: normalizeDateText_(availCell_(table, row, 'from')),
    to: normalizeDateText_(availCell_(table, row, 'to')),
    status: periodStatus_(availCell_(table, row, 'status')) || 'limited',
    sports: sportsText_(availCell_(table, row, 'sports')),
    hours_per_day: toNumberOrNull_(availCell_(table, row, 'hours_per_day')),
    note: availCell_(table, row, 'note'),
    created_at: availCell_(table, row, 'created_at'),
    updated_at: availCell_(table, row, 'updated_at'),
    deleted: isDeleted_(availCell_(table, row, 'deleted')),
    tp_synced_at: availCell_(table, row, 'tp_synced_at'),
    tp_availability_id: availCell_(table, row, 'tp_availability_id'),
    tp_sync_error: availCell_(table, row, 'tp_sync_error')
  };
}

function athleteOwnsPeriod_(period, athlete) {
  if (athlete.tpId && period.tp_id) return period.tp_id === athlete.tpId;
  return period.athlete_name && athlete.name && period.athlete_name === athlete.name;
}

function serializeAthletePeriod_(period) {
  return {
    id: period.id,
    from: period.from,
    to: period.to,
    status: period.status,
    sports: sportsList_(period.sports),
    hours_per_day: period.hours_per_day,
    note: period.note || '',
    created_at: period.created_at || '',
    updated_at: period.updated_at || ''
  };
}

function listAthleteAvailability_(ss, athlete) {
  try {
    var table = readAvailability_(ss);
    var out = [];
    for (var i = 0; i < table.rows.length; i++) {
      var period = rowToPeriod_(table, table.rows[i]);
      if (!period.id || period.deleted) continue;
      if (!athleteOwnsPeriod_(period, athlete)) continue;
      if (!isValidIsoDate_(period.from) || !isValidIsoDate_(period.to)) continue;
      out.push(serializeAthletePeriod_(period));
    }
    out.sort(function (a, b) {
      if (a.from !== b.from) return a.from < b.from ? -1 : 1;
      return a.id < b.id ? -1 : 1;
    });
    return out;
  } catch (err) {
    return [];
  }
}

function findPeriodRow_(table, id) {
  var found = -1;
  for (var i = 0; i < table.rows.length; i++) {
    if (uuidText_(availCell_(table, table.rows[i], 'id')) === id) found = i;
  }
  return found;
}

function writePeriodRow_(sheet, table, rowNumber, values) {
  var header = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), AVAILABILITY_HEADERS.length))
    .getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
  for (var i = 0; i < AVAILABILITY_HEADERS.length; i++) {
    var key = AVAILABILITY_HEADERS[i];
    var idx = header.indexOf(key);
    var col = idx >= 0 ? idx + 1 : i + 1;
    writeTextCell_(sheet, rowNumber, col, values[key] == null ? '' : String(values[key]));
  }
}

function parsePeriodInput_(body) {
  var from = adminDate_(body.from);
  var to = adminDate_(body.to);
  if (!from || !to || from > to) return null;
  var status = periodStatus_(body.status);
  if (!status) return null;
  var hours = '';
  if (body.hours_per_day !== undefined && body.hours_per_day !== null && body.hours_per_day !== '') {
    hours = optionalNumberText_(body.hours_per_day, 0, 24);
    if (hours === '' && String(body.hours_per_day).trim() !== '') return null;
  }
  return {
    from: from,
    to: to,
    status: status,
    sports: sportsText_(body.sports),
    hours_per_day: hours,
    note: clip_(body.note, 300)
  };
}

function saveAvailability_(body) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (err) {
    return json_({ ok: false, error: 'busy' });
  }
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var token = cleanToken_(body.token || body.t);
    var athlete = token ? findAthlete_(ss, token) : null;
    if (!athlete) return json_({ ok: false, error: 'invalid_token' });

    var parsed = parsePeriodInput_(body);
    if (!parsed) return json_({ ok: false, error: 'bad_request' });

    var sheet = ensureAvailabilitySheet_(ss);
    var table = readAvailability_(ss);
    table.sheet = sheet;
    var id = uuidText_(body.id) || Utilities.getUuid();
    var now = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
    var existingIdx = findPeriodRow_(table, id);
    var createdAt = now;
    var targetRow = Math.max(sheet.getLastRow(), 1) + 1;

    if (existingIdx >= 0) {
      var existing = rowToPeriod_(table, table.rows[existingIdx]);
      if (!athleteOwnsPeriod_(existing, athlete)) return json_({ ok: false, error: 'bad_request' });
      createdAt = existing.created_at || now;
      targetRow = existingIdx + 2;
    }

    var values = {
      id: id,
      tp_id: athlete.tpId,
      athlete_name: athlete.name,
      from: parsed.from,
      to: parsed.to,
      status: parsed.status,
      sports: parsed.sports,
      hours_per_day: parsed.hours_per_day,
      note: parsed.note,
      created_at: createdAt,
      updated_at: now,
      deleted: 'FALSE',
      tp_synced_at: '',
      tp_availability_id: existingIdx >= 0 ? rowToPeriod_(table, table.rows[existingIdx]).tp_availability_id : '',
      tp_sync_error: ''
    };
    writePeriodRow_(sheet, table, targetRow, values);
    SpreadsheetApp.flush();
    return json_({
      ok: true,
      saved: true,
      period: serializeAthletePeriod_({
        id: id,
        from: parsed.from,
        to: parsed.to,
        status: parsed.status,
        sports: parsed.sports,
        hours_per_day: toNumberOrNull_(parsed.hours_per_day),
        note: parsed.note,
        created_at: createdAt,
        updated_at: now
      })
    });
  } catch (err) {
    return json_({ ok: false, error: 'server_error' });
  } finally {
    lock.releaseLock();
  }
}

function deleteAvailability_(body) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (err) {
    return json_({ ok: false, error: 'busy' });
  }
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var token = cleanToken_(body.token || body.t);
    var athlete = token ? findAthlete_(ss, token) : null;
    if (!athlete) return json_({ ok: false, error: 'invalid_token' });
    var id = uuidText_(body.id);
    if (!id) return json_({ ok: false, error: 'bad_request' });

    var sheet = ss.getSheetByName(AVAILABILITY_SHEET);
    if (!sheet) return json_({ ok: false, error: 'not_found' });
    var table = readAvailability_(ss);
    var idx = findPeriodRow_(table, id);
    if (idx < 0) return json_({ ok: false, error: 'not_found' });
    var existing = rowToPeriod_(table, table.rows[idx]);
    if (!athleteOwnsPeriod_(existing, athlete)) return json_({ ok: false, error: 'not_found' });

    var now = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
    writePeriodRow_(sheet, table, idx + 2, {
      id: existing.id,
      tp_id: existing.tp_id,
      athlete_name: existing.athlete_name,
      from: existing.from,
      to: existing.to,
      status: existing.status,
      sports: existing.sports,
      hours_per_day: existing.hours_per_day == null ? '' : String(existing.hours_per_day),
      note: existing.note,
      created_at: existing.created_at,
      updated_at: now,
      deleted: 'TRUE',
      tp_synced_at: '',
      tp_availability_id: existing.tp_availability_id,
      tp_sync_error: ''
    });
    SpreadsheetApp.flush();
    return json_({ ok: true, deleted: true, id: id });
  } catch (err) {
    return json_({ ok: false, error: 'server_error' });
  } finally {
    lock.releaseLock();
  }
}

function listAvailability_(body) {
  var since = '';
  if (body.since !== undefined && body.since !== null && body.since !== '') {
    if (typeof body.since !== 'string' || !String(body.since).trim()) {
      return json_({ ok: false, error: 'bad_request' });
    }
    since = String(body.since).trim();
  }
  var sinceMs = since ? Date.parse(since) : NaN;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var table = readAvailability_(ss);
  var list = [];
  for (var i = 0; i < table.rows.length; i++) {
    var period = rowToPeriod_(table, table.rows[i]);
    if (!period.id) continue;
    if (since) {
      var stamp = Date.parse(period.updated_at);
      if (isFinite(sinceMs) && isFinite(stamp)) {
        if (stamp <= sinceMs) continue;
      } else if (String(period.updated_at) <= since) {
        continue;
      }
    }
    list.push({
      id: period.id,
      tp_id: period.tp_id,
      athlete_name: period.athlete_name,
      from: period.from,
      to: period.to,
      status: period.status,
      sports: period.sports,
      hours_per_day: period.hours_per_day,
      note: period.note || '',
      created_at: period.created_at || '',
      updated_at: period.updated_at || '',
      deleted: period.deleted,
      tp_synced_at: period.tp_synced_at || '',
      tp_availability_id: period.tp_availability_id || '',
      tp_sync_error: period.tp_sync_error || ''
    });
  }
  list.sort(function (a, b) {
    var ua = sortStamp_(a.updated_at);
    var ub = sortStamp_(b.updated_at);
    if (ua !== ub) return ua < ub ? -1 : 1;
    return a.id < b.id ? -1 : 1;
  });
  return json_({ ok: true, availability: list });
}

function markAvailabilitySynced_(body) {
  var id = uuidText_(body.id);
  if (!id) return json_({ ok: false, error: 'bad_request' });
  var errorText = '';
  if (body.error !== undefined && body.error !== null && body.error !== '') {
    if (typeof body.error !== 'string') return json_({ ok: false, error: 'bad_request' });
    errorText = adminCellText_(body.error, 500, false);
  }
  var tpAvailId = '';
  if (body.tp_availability_id !== undefined && body.tp_availability_id !== null) {
    tpAvailId = adminCellText_(body.tp_availability_id, 80, false);
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(ADMIN_LOCK_MS)) return json_({ ok: false, error: 'busy' });
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(AVAILABILITY_SHEET);
    if (!sheet) return json_({ ok: false, error: 'not_found' });
    var table = readAvailability_(ss);
    var idx = findPeriodRow_(table, id);
    if (idx < 0) return json_({ ok: false, error: 'not_found' });
    var existing = rowToPeriod_(table, table.rows[idx]);
    var now = adminNow_();
    var next = {
      id: existing.id,
      tp_id: existing.tp_id,
      athlete_name: existing.athlete_name,
      from: existing.from,
      to: existing.to,
      status: existing.status,
      sports: existing.sports,
      hours_per_day: existing.hours_per_day == null ? '' : String(existing.hours_per_day),
      note: existing.note,
      created_at: existing.created_at,
      updated_at: existing.updated_at,
      deleted: existing.deleted ? 'TRUE' : 'FALSE',
      tp_synced_at: existing.tp_synced_at,
      tp_availability_id: existing.tp_availability_id,
      tp_sync_error: existing.tp_sync_error
    };
    if (errorText) {
      next.tp_sync_error = errorText;
    } else {
      next.tp_availability_id = tpAvailId;
      next.tp_synced_at = now;
      next.tp_sync_error = '';
    }
    writePeriodRow_(sheet, table, idx + 2, next);
    SpreadsheetApp.flush();
    return json_({
      ok: true,
      id: id,
      tp_availability_id: next.tp_availability_id || '',
      tp_synced_at: next.tp_synced_at || '',
      tp_sync_error: next.tp_sync_error || ''
    });
  } catch (err) {
    return json_({ ok: false, error: 'server_error' });
  } finally {
    lock.releaseLock();
  }
}

/* ---------------------------------------------------------------- helpers */

function hasKey_(obj, keys) {
  return keys.some(function (k) { return Object.prototype.hasOwnProperty.call(obj, k); });
}

function pickString_(obj, keys) {
  for (var i = 0; i < keys.length; i++) {
    var v = obj[keys[i]];
    if (v !== undefined && v !== null) return String(v).trim();
  }
  return '';
}

function pickScore_(obj, keys) {
  for (var i = 0; i < keys.length; i++) {
    var v = obj[keys[i]];
    if (v === undefined || v === null || v === '') continue;
    var n = Number(v);
    if (isFinite(n)) return Math.min(10, Math.max(1, Math.round(n)));
  }
  return null;
}

function toScoreOrNull_(v) {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  var n = Number(String(v).replace(',', '.'));
  return isFinite(n) ? n : null;
}

function toNumberOrNull_(v) {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  var n = Number(String(v).replace(',', '.'));
  return isFinite(n) ? n : null;
}

function optionalNumberText_(value, min, max) {
  if (value === undefined || value === null || String(value).trim() === '') return '';
  var n = Number(String(value).replace(',', '.'));
  if (!isFinite(n)) return '';
  if (n < min || n > max) return '';
  return String(Math.round(n * 10) / 10);
}

function optionalField_(body, previousRecord, key, min, max, asInt) {
  if (!hasKey_(body, [key])) return previousRecord ? previousRecord[key] || '' : '';
  var text = optionalNumberText_(body[key], min, max);
  if (!text) return '';
  if (asInt) return String(Math.round(Number(text)));
  return text;
}

function emptyHours_() {
  var out = {};
  for (var i = 0; i < DAYS.length; i++) out[DAYS[i]] = null;
  return out;
}

function parseHours_(text) {
  var obj = null;
  if (text) {
    try { obj = typeof text === 'string' ? JSON.parse(text) : text; } catch (err) { obj = null; }
  }
  var out = emptyHours_();
  if (!obj || typeof obj !== 'object') return out;
  for (var j = 0; j < DAYS.length; j++) {
    var n = toNumberOrNull_(obj[DAYS[j]]);
    out[DAYS[j]] = n === null ? null : Math.min(24, Math.max(0, n));
  }
  return out;
}

function extractHours_(body, previousRecord) {
  var src = body.hours;
  if (typeof src === 'string') {
    try { src = JSON.parse(src); } catch (err) { src = null; }
  }
  if (!src || typeof src !== 'object') {
    if (body.hours_json) {
      try { src = typeof body.hours_json === 'string' ? JSON.parse(body.hours_json) : body.hours_json; } catch (err) { src = null; }
    }
  }
  if (!src || typeof src !== 'object') {
    return previousRecord ? parseHours_(previousRecord.hours_json) : emptyHours_();
  }
  return parseHours_(src);
}

function clip_(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
}

// Zapobiega interpretacji tekstu zaczynającego się od = + - @ jako formuły.
function safeText_(value) {
  var s = String(value == null ? '' : value);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/* ---------------------------------------------------------------- daty */

function normalizeDateText_(value) {
  var s = String(value == null ? '' : value).trim();
  if (s.charAt(0) === "'") s = s.slice(1);
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = s.match(/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})/); // format wyświetlania dd.mm.yyyy
  if (m) return m[3] + '-' + pad_(m[2]) + '-' + pad_(m[1]);
  return s;
}

function pad_(n) {
  n = String(n);
  return n.length < 2 ? '0' + n : n;
}

function isValidIsoDate_(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var p = s.split('-').map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return d.toISOString().slice(0, 10) === s;
}

function addDays_(iso, days) {
  var p = iso.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2] + days)).toISOString().slice(0, 10);
}

function weekdayOf_(iso) {
  var p = iso.split('-').map(Number);
  var js = new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
  return js === 0 ? 7 : js;
}

function mondayOf_(iso) {
  return addDays_(iso, 1 - weekdayOf_(iso));
}

function normalizeWeek_(value) {
  if (typeof value !== 'string') return null;
  var s = value.trim();
  if (!isValidIsoDate_(s)) return null;
  return mondayOf_(s);
}

// Domyślny tydzień jak w PR #3 (weekChoice = 'upcoming'): poniedziałek bieżącego tygodnia + 7 dni, Europe/Warsaw.
function upcomingMonday_() {
  var today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  return addDays_(mondayOf_(today), 7);
}
