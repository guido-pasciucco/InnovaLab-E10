import "server-only";

import {
  isHelpConfigurationValid,
  parseHelpConfig,
  type HelpConfig,
  type HelpEnv,
} from "./config-validation";

export type { HelpConfig } from "./config-validation";

export function readHelpConfig(env: HelpEnv = process.env): HelpConfig | null {
  return parseHelpConfig(env);
}

export function isHelpEnabled(env: HelpEnv = process.env): boolean {
  return isHelpConfigurationValid(env);
}

// Visual-only mode for local review. Requiring both the development runtime
// and an explicit loopback SITE_URL keeps it unavailable in deployments.
export function isHelpPreviewEnabled(env: HelpEnv = process.env): boolean {
  if (env.NODE_ENV !== "development" || env.HELP_PREVIEW !== "true") return false;

  try {
    const url = new URL(env.SITE_URL ?? "");
    return (
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    );
  } catch {
    return false;
  }
}
