/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

// Stamped in at build time so a running app can say which build it is.
declare const __BUILD_ID__: string;
/** VITE_ACADEMY === 'true' at build time; see src/lib/features.ts. */
declare const __ACADEMY__: boolean;

interface ImportMetaEnv {
  /** The address Matchday has moved to; the old site shows a banner. See src/lib/moved.ts. */
  readonly VITE_MOVED_TO?: string;
}
