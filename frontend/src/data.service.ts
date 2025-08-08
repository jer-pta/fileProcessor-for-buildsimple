import { ApiClient } from "./apiClient";
import { broadcast } from "./eventBus";
import { FileObject } from "./types";

// API Client
export class DataService {
  schedulePolling(file: FileObject) {
    setTimeout(async () => {
      await this.pollForUpdate$(file);
    }, 12000);
  }

  constructor(private apiClient: ApiClient) {}

  private async pollForUpdate$(file: FileObject): Promise<void> {
    if (!file.jobId) {
      throw new Error("Job-Id missung.");
    }

    const { progress } = await this.apiClient.getJobStatus$(file.jobId);

    switch (progress.status) {
      case "completed":
        file.status = "completed";
        broadcast("JobSucceeded", file);
        file.result = progress.result;
        break;
      case "failed":
        file.status = "failed";
        broadcast("JobFailed", file);
        file.error = progress.error;
        break;
      case "processing":
        if (file.status !== "processing") {
          file.status = "processing";
          broadcast("JobRunning", file);
        }
        this.schedulePolling(file);
        break;

      default:
        break;
    }
  }

  async uploadFile$(file: FileObject) {
    const { jobId } = await this.apiClient.uploadFile(file.file);
    file.jobId = jobId;

    this.schedulePolling(file);
  }
}
