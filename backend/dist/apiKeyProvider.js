"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAccessToken$ = void 0;
const ky_1 = __importDefault(require("ky"));
const settings_1 = require("./settings");
const logger_1 = require("./logger");
let accessToken = "";
let isTokenValid = false;
const getAccessToken$ = async () => {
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
exports.getAccessToken$ = getAccessToken$;
async function loadNewToken$() {
    {
        (0, logger_1.logger)().debug("START - Creating new Acces Token");
        const authorization = settings_1.oauthSettings.authorization.replace("Basic ", "");
        try {
            const { access_token, expires_in } = await ky_1.default
                .post(settings_1.oauthSettings.baseUrl, {
                headers: {
                    Authorization: "Basic " + authorization,
                    "Content-Type": "application/x-www-form-urlencoded",
                    "User-Agent": "{application_name}",
                },
                body: new URLSearchParams({
                    grant_type: "client_credentials",
                    scope: "buildsimple-pipeline/*",
                }),
            })
                .json();
            accessToken = access_token;
            isTokenValid = true;
            const timeTillInvalidationInMs = 1000 * (expires_in - 30);
            setTimeout(() => {
                isTokenValid = false;
                (0, logger_1.logger)().debug("END - Creating new Acces Token");
            }, timeTillInvalidationInMs);
            (0, logger_1.logger)().debug("Access Token was invalidated");
        }
        catch (error) {
            (0, logger_1.logger)().error("ERROR - Creating new Acces Token: " + error.message, error);
            throw new Error("ERROR - Creating new Acces Token");
        }
    }
}
//# sourceMappingURL=apiKeyProvider.js.map