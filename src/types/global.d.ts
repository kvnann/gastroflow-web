interface GfRuntimeConfig {
  apiUrl: string;
}

interface Window {
  __GF_CONFIG__?: GfRuntimeConfig;
}
