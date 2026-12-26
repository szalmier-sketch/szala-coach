/**
 * Public check-in API endpoint (Google Apps Script Web App).
 * PUBLIC_CHECKIN_API_URL overrides the fallback when set at build time.
 * Never put athlete tokens, names, or sheet IDs in this file.
 */
export const CHECKIN_API_FALLBACK =
  'https://script.google.com/macros/s/AKfycbzGxURuavxmTZaUhE1eO0BhLtHDxQpQyhNlFuFXH3opwKvL2G9kI32uvuL07lE_yj-L/exec';

export const checkinApiUrl =
  String(import.meta.env.PUBLIC_CHECKIN_API_URL || '')
    .trim() || CHECKIN_API_FALLBACK;
