export type JobStatus = "processing" | "completed" | "failed";
// Types
export interface FileObject {
  id: string;
  file: File;
  name: string;
  status?: JobStatus;
  progress: number;
  jobId: string | null;
  result: ProcessedResult | null;
  error?: string;
}
// interface ApiResponse<T = any> {
//   success: boolean;
//   data?: T;
//   error?: string;
// }

export interface UploadResponse {
  jobId: string;
  message: string;
  filename: string;
}

export interface StatusResponse {
  jobId: string;
  status: JobStatus;
  filename: string;
  createdAt: string;
  progress: ProgressInfo;
}
export interface UploadInfo {
  uploadUrl: string;
  uploadId: string;
}

export interface DataField {
  isValid: boolean;
  confidence: null;
  value: string;
  normalizedValue: string;
}

export type ProcessedResult = Record<string, DataField>;

export type ProgressInfo =
  | {
      status: "processing";
    }
  | {
      status: "completed";
      result: ProcessedResult;
      completedAt: string;
    }
  | {
      status: "failed";
      error: string;
    };
