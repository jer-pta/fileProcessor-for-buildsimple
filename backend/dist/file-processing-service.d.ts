import { ProgressInfo } from "./sharedTypesypes";
import { Job } from "./server";
export declare function uploadFile$(job: Job): Promise<void>;
export declare function checkProgress$(jobId: string): Promise<ProgressInfo>;
export declare function deleteExecution(jobId: string): Promise<void>;
//# sourceMappingURL=file-processing-service.d.ts.map