"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadFile$ = uploadFile$;
exports.checkProgress$ = checkProgress$;
exports.deleteExecution = deleteExecution;
const ky_1 = __importDefault(require("ky"));
const promises_1 = require("fs/promises");
const settings_1 = require("./settings");
const apiKeyProvider_1 = require("./apiKeyProvider");
const supportedTypes = {
    pdf: "application/pdf",
    txt: "text/plain",
    tiff: 'image/tiff"',
    jpeg: "image/jpeg",
    png: "image/png",
    eml: "message/rfc822",
    xml: "application/xml;x-rechnung=true",
};
function getFiltype(filename) {
    const ext = filename.split(".").at(-1) ?? "";
    const fileType = supportedTypes[ext];
    if (!fileType) {
        throw new Error("Not supported file type for: " + filename);
    }
    return fileType;
}
let accessToken = { value: "", isValid: false };
async function uploadFile$(job) {
    accessToken = accessToken.isValid ? accessToken : await (0, apiKeyProvider_1.getAccessToken$)();
    var uploadUrl = await preparePipeline5(job, accessToken.value);
    const fileBuffer = await (0, promises_1.readFile)(job.filePath);
    const filetType = getFiltype(job.filePath);
    const response = await ky_1.default.put(uploadUrl, {
        headers: {
            "Content-Type": filetType,
        },
        body: fileBuffer,
    });
}
async function checkProgress$(jobId) {
    accessToken = accessToken.isValid ? accessToken : await (0, apiKeyProvider_1.getAccessToken$)();
    const token = accessToken.value;
    const { status, documents } = await ky_1.default
        .get(`${settings_1.pipelineSettings.baseUrl}executions/${jobId}`, {
        headers: {
            Authorization: "Bearer " + token,
            "User-Agent": `{${settings_1.pipelineSettings.applicationName}}`,
        },
    })
        .json();
    if (status === "TERMINATED" || status === "MARKED_FOR_DELETION") {
        return {
            status: "failed",
            error: "Job has been terminated or marked for deletion",
        };
    }
    else if (status === "FINISHED") {
        const docId = documents[0]?.documentId;
        const result = await getResult$(jobId, docId);
        return result;
    }
    else if (status === "VERIFICATION") {
        return {
            status: "verification",
        };
    }
    else {
        return {
            status: "processing",
        };
    }
}
async function preparePipeline5(job, token) {
    const { executionId, fileUploadUrl } = await ky_1.default
        .post(settings_1.pipelineSettings.baseUrl + "executions", {
        headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
            "User-Agent": `{${settings_1.pipelineSettings.applicationName}}`,
        },
        json: {
            pipelineName: settings_1.pipelineSettings.pipelineName,
            profileName: settings_1.pipelineSettings.profile,
            fileName: job.filename,
            fileContentType: getFiltype(job.filename),
        },
    })
        .json();
    job.id = executionId;
    return fileUploadUrl;
}
async function getResult$(jobId, docId) {
    accessToken = accessToken.isValid ? accessToken : await (0, apiKeyProvider_1.getAccessToken$)();
    const token = accessToken.value;
    const { processingResult, extraction } = await ky_1.default
        .get(`${settings_1.pipelineSettings.baseUrl}executions/${jobId}/documents/${docId}`, {
        headers: {
            Authorization: "Bearer " + token,
            "User-Agent": `{${settings_1.pipelineSettings.applicationName}}`,
        },
    })
        .json();
    if (processingResult === "SUCCEEDED") {
        const entitieGroups = extraction.entityGroups;
        return {
            status: "completed",
            result: entitieGroups,
        };
    }
    else {
        const error = processingResult === "DISCARDED"
            ? "Dokument wurde nicht verarbeitet"
            : processingResult === "FAILED"
                ? "Dokument wurde nicht erfolgreich verarbeitet"
                : processingResult === "EXPIRED"
                    ? "Die Nachkontrolle wurde innerhalb der vorgegebenen Zeit nicht durchgeführt."
                    : "Unbekannter Fehler";
        return {
            status: "failed",
            error,
        };
    }
}
async function deleteExecution(jobId) {
    accessToken = accessToken.isValid ? accessToken : await (0, apiKeyProvider_1.getAccessToken$)();
    const token = accessToken.value;
    try {
        await ky_1.default.delete(`${settings_1.pipelineSettings.baseUrl}executions/${jobId}`, {
            headers: {
                Authorization: "Bearer " + token,
                "User-Agent": `{${settings_1.pipelineSettings.applicationName}}`,
            },
        });
    }
    catch (error) {
        console.error(error);
    }
}
//# sourceMappingURL=file-processing-service.js.map