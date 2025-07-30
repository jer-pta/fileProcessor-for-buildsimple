export const settings = {
  get env(): string | undefined {
    return process.env.ENV;
  },
  get isDev(): boolean {
    return this.env === "DEV";
  },
  get isProd(): boolean {
    return this.env === "Prod";
  },
  get buildsimpleBaseUrl(): string | undefined {
    return process.env.BUILDSIMPLE_BASE_URL;
  },
  get customerId(): string | undefined {
    return process.env.CUSTOMER_ID;
  },
  get apiKey(): string | undefined {
    return process.env.API_KEY;
  },
  get profileId(): string | undefined {
    return process.env.PROFILE_ID;
  },
  get modelId(): string | undefined {
    return process.env.MODEL_ID;
  },
};
