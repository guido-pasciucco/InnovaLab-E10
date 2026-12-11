// Pure validation shared by the server configuration and Playwright.
// It reads values supplied by the caller and never exposes them to client code.

const INFERENCE_PROFILE_ARN =
  /^arn:aws:bedrock:[a-z0-9-]+:\d{12}:application-inference-profile\/[A-Za-z0-9]+$/;

export type HelpConfig = {
  provider: "bedrock";
  region: string;
  modelId: string;
  accessKeyId: string;
  secretAccessKey: string;
};

export type HelpEnv = Record<string, string | undefined>;

export function parseHelpConfig(env: HelpEnv): HelpConfig | null {
  if (env.HELP_ENABLED !== "true") return null;
  if ((env.HELP_PROVIDER ?? "bedrock") !== "bedrock") return null;

  const region = env.AWS_REGION?.trim() ?? "";
  const modelId = env.HELP_MODEL?.trim() ?? "";
  const accessKeyId = env.AWS_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = env.AWS_SECRET_ACCESS_KEY?.trim() ?? "";

  if (!region || !accessKeyId || !secretAccessKey) return null;
  if (!INFERENCE_PROFILE_ARN.test(modelId)) return null;

  return {
    provider: "bedrock",
    region,
    modelId,
    accessKeyId,
    secretAccessKey,
  };
}

export function isHelpConfigurationValid(env: HelpEnv): boolean {
  return parseHelpConfig(env) !== null;
}
