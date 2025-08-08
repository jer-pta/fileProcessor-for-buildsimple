"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = exports.pipelineSettings = exports.oauthSettings = void 0;
const dotenvx_1 = require("@dotenvx/dotenvx");
(function init() {
    const env = (process.env.NODE_ENV ?? "prod").toLowerCase();
    (0, dotenvx_1.config)({ path: [`.env.${env}.local`, `.env.${env}`, ".env.local", ".env"] });
})();
exports.oauthSettings = {
    get baseUrl() {
        return process.env.OAUTH_ACCESS_TOKEN_URL;
    },
    get classId() {
        return process.env.COAUTH_CLIENT_ID;
    },
    get clientSecret() {
        return process.env.OAUTH_CLIENT_SECRET;
    },
    get authorization() {
        return process.env.OAUTH_AUTHORIZATION;
    },
};
exports.pipelineSettings = {
    get pipelineName() {
        return process.env.PIPELINE_NAME;
    },
    get baseUrl() {
        return process.env.PIPELINE_URL;
    },
    get applicationName() {
        return process.env.PIPELINE_APP_NAME;
    },
    get profile() {
        return process.env.PIPELINE_PROFILE;
    },
};
exports.env = {
    get env() {
        return process.env.ENV;
    },
    get isDev() {
        return this.env === "DEV";
    },
    get isProd() {
        return this.env === "Prod";
    },
};
//# sourceMappingURL=settings.js.map