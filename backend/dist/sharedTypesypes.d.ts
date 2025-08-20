export type JobStatus = "processing" | "verification" | "completed" | "failed";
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
export interface EntityGroup {
    entities: Record<string, DataField>;
}
export interface DataField {
    isValid: boolean;
    confidence: null;
    value: string;
    normalizedValue: string;
}
export type ProcessedResult = Record<string, EntityGroup>;
export type ProgressInfo = {
    status: "processing" | "verification";
} | {
    status: "completed";
    result: ProcessedResult;
} | {
    status: "failed";
    error: string;
};
//# sourceMappingURL=sharedTypesypes.d.ts.map