import ky from "ky";
import { readFile } from "fs/promises";
import { settings } from "./settings";
import { ProcessedResult, ProgressInfo, UploadInfo } from "./types";

export async function uploadFile$(filePath: string) {
  const fileBuffer = await readFile(filePath);

  // Post file using ky
  const uploadInfo = await ky
    .get(settings.buildsimpleBaseUrl + "uploadurl", {
      headers: {
        "customer-id": "ulqlgQkgtPvW4yAx",
        "x-api-key": "qSzhFmtQ0haOSWlAnBbYV74KtBgkRiQM1tjGYlM9",
        "profile-id": "PROD",
        "User-Agent": "{pta-files}",
      },
    })
    .json<UploadInfo>();

  const response = await ky.put(uploadInfo.uploadUrl, {
    headers: {
      "Content-Type": "application/pdf",
    },
    body: fileBuffer,
  });

  const formData = new FormData();
  formData.append("uploadId", uploadInfo.uploadId);
  formData.append("modelId", "{KI-Lösung}");

  const { jobId } = await ky
    .post(settings.buildsimpleBaseUrl + "document", {
      headers: {
        "customer-id": settings.customerId,
        "x-api-key": settings.apiKey,
        "profile-id": settings.profileId,
        "User-Agent": "{application_name}",
      },
      body: formData,
    })
    .json<{ jobId: string }>();

  return jobId;
}

export async function checkProgress$(jobId: string): Promise<ProgressInfo> {
  const response = await ky.get(
    `${settings.buildsimpleBaseUrl}entities/${jobId}`,
    {
      headers: {
        "customer-id": settings.customerId,
        "x-api-key": settings.apiKey,
        "profile-id": settings.profileId,
        "User-Agent": "{pta-files}",
      },
      throwHttpErrors: false,
    }
  );

  if (response.status === 202) {
    return {
      status: "processing",
    };
  } else if (response.status === 200) {
    const { entities } = await response.json<{ entities: ProcessedResult }>();
    return {
      status: "completed",
      result: entities,
      completedAt: new Date().toISOString(),
    };
  } else {
    return {
      status: "failed",
      error: statuscodeToMessage(response.status),
    };
  }
}

function statuscodeToMessage(code: number) {
  switch (code) {
    case 400:
      return "Fehlende oder ungültige Parameter.";
      break;
    case 401:
      return "Operation nicht erlaubt.";
      break;
    case 403:
      return "Autorisierung fehlgeschlagen.";
      break;
    case 422:
      return "Dokument kann nicht verarbeitet werden.";
      break;
    case 429:
      return "Zu viele Anfragen: Ein Job darf nur einmal alle 10 Sekunden abgefragt werden.";
      break;
    case -1:
      return "Unerwrteter Fehler";
      break;
    default:
      return `Unbekannter API-Fehler (${code})`;
      break;
  }
}
