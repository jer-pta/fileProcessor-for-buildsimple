"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.settings = void 0;
exports.settings = {
    get buildsimpleBaseUrl() {
        return process.env.BUILDSIMPLE_BASE_URL;
    },
    get customerId() {
        return process.env.CUSTOMER_ID;
    },
    get apiKey() {
        return process.env.API_KEY;
    },
    get profileId() {
        return process.env.PROFILE_ID;
    },
    get modelId() {
        return process.env.MODEL_ID;
    },
};
//# sourceMappingURL=settings.js.map