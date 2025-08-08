import { UploadResponse, StatusResponse } from "./backendSharedTypes";

// API Client
export class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = "/api") {
    this.baseUrl = baseUrl;
  }

  private async handleResponse<T>(
    response: Response,
    errorValue?: T
  ): Promise<T> {
    if (!response.ok) {
      if (errorValue) return errorValue;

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
    const errorValue = {
      status: "failed",
      jobId,
      createdAt: new Date().toISOString(),
      progress: {
        status: "failed",
        error: "Unerwarteter Serverfehler",
      },
    } as StatusResponse;
    try {
      const response = await fetch(`${this.baseUrl}/status/${jobId}`);
      return this.handleResponse<StatusResponse>(response, errorValue);
    } catch (error) {
      console.error(error);
      return errorValue;
    }
  }
}
