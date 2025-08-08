import { config } from "@dotenvx/dotenvx";

(function init() {
  const env = (process.env.NODE_ENV ?? "prod").toLowerCase();
  config({ path: [`.env.${env}.local`, `.env.${env}`, ".env.local", ".env"] });
})();

export const oauthSettings = {
  get baseUrl(): string {
    return process.env.OAUTH_ACCESS_TOKEN_URL!;
  },
  get classId(): string {
    return process.env.COAUTH_CLIENT_ID!;
  },
  get clientSecret(): string {
    return process.env.OAUTH_CLIENT_SECRET!;
  },
  get authorization(): string {
    return process.env.OAUTH_AUTHORIZATION!;
  },
}!;

export const pipelineSettings = {
  get pipelineName(): string {
    return process.env.PIPELINE_NAME!;
  },
  get baseUrl(): string {
    return process.env.PIPELINE_URL!;
  },
  get applicationName(): string {
    return process.env.PIPELINE_APP_NAME!;
  },
  get profile(): string {
    return process.env.PIPELINE_PROFILE!;
  },
}!;

export const env = {
  get env(): string {
    return process.env.ENV!;
  },
  get isDev(): boolean {
    return this.env === "DEV"!;
  },
  get isProd(): boolean {
    return this.env === "Prod"!;
  },
}!;
