export type WebDevFlags = {
  llmSettingsEnabled: boolean;
  placeholderApiEnabled: boolean;
  showDevBanner: boolean;
  // The static demo (`vite build --mode demo`): the page answers /v1 itself (src/demo).
  demo: boolean;
  // Start signed in with the dev mock session (#122). Only under the Vite dev server,
  // or in the demo.
  devAutoLogin: boolean;
  // dev-shell's DEV_PROFILE=chat: one process that parks the services some pages need.
  chatProfile: boolean;
};

// Vite's import.meta.env: string VITE_* vars plus boolean DEV/PROD/SSR.
type ViteEnv = Record<string, string | boolean | undefined>;

export function readWebDevFlags(env: ViteEnv): WebDevFlags {
  const demo = env.MODE === "demo";
  return {
    llmSettingsEnabled: parseBoolean(env.VITE_MA_FLAG_LLM_SETTINGS, false),
    placeholderApiEnabled: parseBoolean(env.VITE_MA_FLAG_PLACEHOLDER_API, true),
    showDevBanner: parseBoolean(env.VITE_MA_FLAG_SHOW_DEV_BANNER, false),
    demo,
    // DEV is true only under `vite` (dev server). Any `vite build`, including a custom
    // --mode like staging, has DEV=false. The demo build is the exception: main.tsx
    // installs its in-page replay on the same MODE, and the replay answers every /v1
    // request. So no build with a backend can skip sign-in.
    devAutoLogin: (env.DEV === true && parseBoolean(env.VITE_MA_FLAG_DEV_AUTO_LOGIN, false)) || demo,
    chatProfile: env.VITE_MA_DEV_PROFILE === "chat",
  };
}

// Their /v1 services are parked under DEV_PROFILE=chat and answer 503 (services/app/src/routes.ts).
const CHAT_PROFILE_PARKED_PAGES = new Set(["/home", "/review", "/screener"]);

export function pageAvailable(flags: WebDevFlags, path: string): boolean {
  return !(flags.chatProfile && CHAT_PROFILE_PARKED_PAGES.has(path));
}

// The demo has recordings only for Chat, and the chat profile parks Home, so both land on Chat.
export function landingPath(flags: WebDevFlags): string {
  return flags.demo || flags.chatProfile ? "/chat" : "/home";
}

const importMetaEnv = (import.meta as ImportMeta & { env?: ViteEnv }).env ?? {};

export const webDevFlags = readWebDevFlags(importMetaEnv);

function parseBoolean(raw: string | boolean | undefined, fallback: boolean): boolean {
  if (typeof raw === "boolean") {
    return raw;
  }
  if (raw == null || raw.trim() === "") {
    return fallback;
  }

  switch (raw.trim().toLowerCase()) {
    case "1":
    case "true":
    case "on":
    case "yes":
      return true;
    case "0":
    case "false":
    case "off":
    case "no":
      return false;
    default:
      return fallback;
  }
}
