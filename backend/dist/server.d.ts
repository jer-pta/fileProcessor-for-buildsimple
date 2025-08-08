import { JobStatus, ProgressInfo } from "./sharedTypesypes";
export interface Job {
    id: string;
    filename: string;
    filePath: string;
    status: JobStatus;
    progress: ProgressInfo;
    createdAt: Date;
}
//# sourceMappingURL=server.d.ts.map