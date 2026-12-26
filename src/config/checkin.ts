/**
 * Public check-in API endpoint (Google Apps Script Web App).
 * Set PUBLIC_CHECKIN_API_URL at build time. Leave the fallback empty until
 * the owner provides the deployed Web App URL. Never put tokens or athlete
 * data in this file.
 */
export const CHECKIN_API_FALLBACK = '';

export const checkinApiUrl = String(
  import.meta.env.PUBLIC_CHECKIN_API_URL || CHECKIN_API_FALLBACK,
).trim();
