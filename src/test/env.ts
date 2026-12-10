// Runs before every other setup file: modules such as the API client read the runtime
// config when they are first imported.
window.__GF_CONFIG__ = { apiUrl: 'http://api.test' };
