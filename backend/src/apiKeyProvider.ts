import ky from "ky";
import { oauthSettings } from "./settings";
import { logger } from "./logger";
import { error } from "console";

export interface AccessToken {
  readonly value: string;
  readonly isValid: boolean;
}

let accessToken = "";
let isTokenValid = false;

export const getAccessToken$ = async () => {
  if (!isTokenValid) {
    await loadNewToken$();
  }
  return {
    get value() {
      return accessToken;
    },
    get isValid() {
      return isTokenValid;
    },
  };
};

async function loadNewToken$() {
  {
    logger().debug("START - Creating new Acces Token");
    const authorization = oauthSettings.authorization.replace("Basic ", "");
    try {
      const { access_token, expires_in } = await ky
        .post<{ access_token: string; expires_in: number }>(
          oauthSettings.baseUrl,
          {
            headers: {
              Authorization: "Basic " + authorization,
              "Content-Type": "application/x-www-form-urlencoded",
              "User-Agent": "{application_name}",
            },

            body: new URLSearchParams({
              grant_type: "client_credentials",
              scope: "buildsimple-pipeline/*",
            }),
          }
        )

        .json();
      accessToken = access_token;
      isTokenValid = true;

      const timeTillInvalidationInMs = 1000 * (expires_in - 30);
      setTimeout(() => {
        isTokenValid = false;
        logger().debug("END - Creating new Acces Token");
      }, timeTillInvalidationInMs);
      logger().debug("Access Token was invalidated");
    } catch (error) {
      logger().error(
        "ERROR - Creating new Acces Token: " + (error as any).message,
        error
      );
      throw new Error("ERROR - Creating new Acces Token");
    }
  }
}
