/// <reference types="vite/client" />

// Types for the `import.meta.env` values this app reads.
// Only variables prefixed with VITE_ are exposed to browser code by Vite.
interface ImportMetaEnv {
  /** Optional absolute API base URL. Leave unset to use the dev-server proxy (same origin). */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
