"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const ky_1 = __importDefault(require("ky"));
const promises_1 = require("fs/promises");
async function upload(filePath) {
    const fileBuffer = await (0, promises_1.readFile)(filePath);
    const uploadInfo = await ky_1.default
        .get("https://api.buildsimple.com/extraction/v1.1/uploadurl", {
        headers: {
            "customer-id": "ulqlgQkgtPvW4yAx",
            "x-api-key": "qSzhFmtQ0haOSWlAnBbYV74KtBgkRiQM1tjGYlM9",
            "profile-id": "PROD",
            "User-Agent": "{pta-files}",
        },
    })
        .json();
    const response = await ky_1.default.put(uploadInfo.uploadUrl, {
        headers: {
            "Content-Type": "application/pdf",
        },
        body: fileBuffer,
    });
    const formData = new FormData();
    formData.append("uploadId", uploadInfo.uploadId);
    formData.append("modelId", "{KI-Lösung}");
    const { jobId } = await ky_1.default
        .post("https://api.buildsimple.com/splitting/v1.1/document", {
        headers: {
            "customer-id": "ulqlgQkgtPvW4yAx",
            "x-api-key": "qSzhFmtQ0haOSWlAnBbYV74KtBgkRiQM1tjGYlM9",
            "profile-id": "PROD",
            "User-Agent": "{application_name}",
        },
        body: formData,
    })
        .json();
    return jobId;
}
async function checkProgress$(jobId) {
    const response = await ky_1.default.get("https://api.buildsimple.com/extraction/v1.1/entities/" + jobId, {
        headers: {
            "customer-id": "ulqlgQkgtPvW4yAx",
            "x-api-key": "qSzhFmtQ0haOSWlAnBbYV74KtBgkRiQM1tjGYlM9",
            "profile-id": "PROD",
            "User-Agent": "{pta-files}",
        },
        throwHttpErrors: false,
    });
    if (response.status === 202) {
        return {
            status: "processing",
        };
    }
    else if (response.status === 200) {
        const { entities } = await response.json();
        return {
            status: "success",
            result: entities,
        };
    }
    else {
        return {
            status: "error",
            errorCode: response.status,
        };
    }
}
//# sourceMappingURL=file-processing-service.js.map