import { JobStatus, ProcessedResult } from "./backendSharedTypes";

export interface FileObject {
  id: string;
  file: File;
  name: string;
  status?: JobStatus;
  jobId?: string;
  error?: string;
  result?: ProcessedResult;
}
