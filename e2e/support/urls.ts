// The app and API must share the host name `localhost`: the refresh cookie is SameSite=Strict.
export const WEB_URL = 'http://localhost:5173';
export const API_URL = process.env.API_URL ?? 'http://localhost:3000';
export const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:8025';
