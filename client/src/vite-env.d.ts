/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_CURRENCY?: string;
  readonly VITE_LOCALE?: string;
  readonly VITE_MAX_RESUME_MB?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
