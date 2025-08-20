import ky from "ky";
import { readFile } from "fs/promises";
import { pipelineSettings } from "./settings";
import { ProgressInfo } from "./sharedTypesypes";
import { AccessToken, getAccessToken$ } from "./apiKeyProvider";
import { Job } from "./server";
import { PipelineExecutionResult, PipelineExecutionStatus } from "./types";
import { get } from "http";

const supportedTypes: Record<string, string> = {
  pdf: "application/pdf",
  txt: "text/plain",
  tiff: 'image/tiff"',
  jpeg: "image/jpeg",
  png: "image/png",
  eml: "message/rfc822",
  xml: "application/xml;x-rechnung=true",
  // … add more as you need
};

function getFiltype(filename: string) {
  const ext = filename.split(".").at(-1) ?? "";

  const fileType = supportedTypes[ext];

  if (!fileType) {
    throw new Error("Not supported file type for: " + filename);
  }

  return fileType;
}

let accessToken: AccessToken = { value: "", isValid: false };
export async function uploadFile$(job: Job) {
  accessToken = accessToken.isValid ? accessToken : await getAccessToken$();

  var uploadUrl = await preparePipeline5(job, accessToken.value);

  const fileBuffer = await readFile(job.filePath);
  const filetType = getFiltype(job.filePath);

  const response = await ky.put(uploadUrl, {
    headers: {
      "Content-Type": filetType,
    },
    body: fileBuffer,
  });
}

export async function checkProgress$(jobId: string): Promise<ProgressInfo> {
  accessToken = accessToken.isValid ? accessToken : await getAccessToken$();
  const token = accessToken.value;
  const { status, documents } = await ky
    .get<PipelineExecutionStatus>(
      `${pipelineSettings.baseUrl}executions/${jobId}`,
      {
        headers: {
          Authorization: "Bearer " + token,
          "User-Agent": `{${pipelineSettings.applicationName}}`,
        },
      }
    )
    .json();

  if (status === "TERMINATED" || status === "MARKED_FOR_DELETION") {
    return {
      status: "failed",
      error: "Job has been terminated or marked for deletion",
    };
  } else if (status === "FINISHED") {
    const docId = documents[0]?.documentId;
    const result = await getResult$(jobId, docId);
    return result;
  } else if (status === "VERIFICATION") {
    return {
      status: "verification",
    };
  } else {
    return {
      status: "processing",
    };
  }
}

async function preparePipeline5(job: Job, token: string) {
  const { executionId, fileUploadUrl } = await ky
    .post<{ executionId: string; fileUploadUrl: string }>(
      pipelineSettings.baseUrl + "executions",
      {
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "User-Agent": `{${pipelineSettings.applicationName}}`,
        },
        json: {
          pipelineName: pipelineSettings.pipelineName,
          profileName: pipelineSettings.profile,
          // businessKey: "DOC-20250730095105",
          fileName: job.filename,
          fileContentType: getFiltype(job.filename),
        },
      }
    )
    .json();

  job.id = executionId;

  return fileUploadUrl;
}

async function getResult$(
  jobId: string,
  docId: string | undefined
): Promise<ProgressInfo> {
  accessToken = accessToken.isValid ? accessToken : await getAccessToken$();
  const token = accessToken.value;
  const { processingResult, extraction } = await ky
    .get<PipelineExecutionResult>(
      `${pipelineSettings.baseUrl}executions/${jobId}/documents/${docId}`,
      {
        headers: {
          Authorization: "Bearer " + token,
          "User-Agent": `{${pipelineSettings.applicationName}}`,
        },
      }
    )
    .json();
  if (processingResult === "SUCCEEDED") {
    const entitieGroups = extraction.entityGroups;
    return {
      status: "completed",
      result: entitieGroups,
    };
  } else {
    const error =
      processingResult === "DISCARDED"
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
// triggerPipeline();
export async function deleteExecution(jobId: string) {
  accessToken = accessToken.isValid ? accessToken : await getAccessToken$();
  const token = accessToken.value;
  try {
    await ky.delete(`${pipelineSettings.baseUrl}executions/${jobId}`, {
      headers: {
        Authorization: "Bearer " + token,
        "User-Agent": `{${pipelineSettings.applicationName}}`,
      },
    });
  } catch (error) {
    console.error(error);
  }
}
