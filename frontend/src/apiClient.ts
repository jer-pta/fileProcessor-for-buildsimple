import { UploadResponse, StatusResponse } from "./frontendTypes";

// API Client
export class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = "/api") {
    this.baseUrl = baseUrl;
  }

  private async handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      const errorData = await response
        .json()
        .catch(() => ({ error: "Network error" }));
      throw new Error(errorData.error || `HTTP ${response.status}`);
    }
    return response.json();
  }

  async uploadFile(file: File): Promise<UploadResponse> {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(`${this.baseUrl}/upload`, {
      method: "POST",
      body: formData,
    });

    return this.handleResponse<UploadResponse>(response);
  }

  async getJobStatus$(jobId: string): Promise<StatusResponse> {
    const response = await fetch(`${this.baseUrl}/status/${jobId}`);
    return this.handleResponse<StatusResponse>(response);
  }
}
