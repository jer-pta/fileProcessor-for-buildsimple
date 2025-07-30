"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fastify_1 = __importDefault(require("fastify"));
const multipart_1 = __importDefault(require("@fastify/multipart"));
const cors_1 = __importDefault(require("@fastify/cors"));
const path_1 = __importDefault(require("path"));
const fs_1 = require("fs");
const uuid_1 = require("uuid");
const promises_1 = require("stream/promises");
const fs_2 = require("fs");
var JobStatus;
(function (JobStatus) {
    JobStatus["PENDING"] = "pending";
    JobStatus["PROCESSING"] = "processing";
    JobStatus["COMPLETED"] = "completed";
    JobStatus["FAILED"] = "failed";
})(JobStatus || (JobStatus = {}));
const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || "0.0.0.0";
const UPLOAD_DIR = "./uploads";
const RESULTS_DIR = "./results";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const CLEANUP_INTERVAL = 60 * 60 * 1000;
const JOB_RETENTION_TIME = 60 * 60 * 1000;
const jobs = new Map();
const ensureDirectories = async () => {
    try {
        await fs_1.promises.mkdir(UPLOAD_DIR, { recursive: true });
        await fs_1.promises.mkdir(RESULTS_DIR, { recursive: true });
        console.log("📁 Directories created/verified");
    }
    catch (error) {
        console.error("❌ Error creating directories:", error);
        throw error;
    }
};
const allowedMimeTypes = new Set([
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "text/csv",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "image/jpeg",
    "image/png",
    "image/gif",
]);
const processFileWithExternalAPI = async (filePath, originalName) => {
    return new Promise((resolve, reject) => {
        const processingTime = Math.random() * 8000 + 2000;
        setTimeout(async () => {
            try {
                const fileStats = await fs_1.promises.stat(filePath);
                const mockApiResponse = {
                    filename: originalName,
                    processedAt: new Date().toISOString(),
                    fileSize: fileStats.size,
                    data: [
                        {
                            id: 1,
                            name: "Sample Data 1",
                            value: Math.random() * 100,
                            timestamp: new Date().toISOString(),
                            category: "A",
                        },
                        {
                            id: 2,
                            name: "Sample Data 2",
                            value: Math.random() * 100,
                            timestamp: new Date().toISOString(),
                            category: "B",
                        },
                        {
                            id: 3,
                            name: "Sample Data 3",
                            value: Math.random() * 100,
                            timestamp: new Date().toISOString(),
                            category: "C",
                        },
                    ],
                    metadata: {
                        originalFile: originalName,
                        processingDuration: processingTime,
                        recordCount: 3,
                    },
                };
                if (Math.random() < 0.1) {
                    throw new Error("Random API processing failure - please retry");
                }
                resolve(mockApiResponse);
            }
            catch (error) {
                reject(error instanceof Error ? error : new Error("Unknown processing error"));
            }
        }, processingTime);
    });
};
const processJob = async (jobId) => {
    const job = jobs.get(jobId);
    if (!job) {
        console.error(`❌ Job ${jobId} not found`);
        return;
    }
    console.log(`🔄 Starting processing for job ${jobId} (${job.filename})`);
    try {
        job.status = JobStatus.PROCESSING;
        job.progress = 10;
        const progressInterval = setInterval(() => {
            if (job.status === JobStatus.PROCESSING && job.progress < 90) {
                job.progress += Math.random() * 20;
                job.progress = Math.min(job.progress, 90);
            }
        }, 1000);
        const result = await processFileWithExternalAPI(job.filePath, job.filename);
        clearInterval(progressInterval);
        job.status = JobStatus.COMPLETED;
        job.progress = 100;
        job.result = result;
        job.completedAt = new Date();
        console.log(`✅ Job ${jobId} completed successfully`);
    }
    catch (error) {
        console.error(`❌ Job ${jobId} failed:`, error);
        job.status = JobStatus.FAILED;
        job.error =
            error instanceof Error ? error.message : "Unknown error occurred";
        job.progress = 0;
    }
};
const cleanupOldJobs = async () => {
    const cutoffTime = new Date(Date.now() - JOB_RETENTION_TIME);
    let cleanedCount = 0;
    for (const [jobId, job] of jobs.entries()) {
        if (job.createdAt < cutoffTime) {
            try {
                if (job.filePath) {
                    await fs_1.promises.unlink(job.filePath).catch(() => { });
                }
                jobs.delete(jobId);
                cleanedCount++;
            }
            catch (error) {
                console.error(`Error cleaning up job ${jobId}:`, error);
            }
        }
    }
    if (cleanedCount > 0) {
        console.log(`🧹 Cleaned up ${cleanedCount} old jobs`);
    }
};
const createServer = async () => {
    const fastify = (0, fastify_1.default)({
        logger: {
            level: process.env.NODE_ENV === "production" ? "info" : "debug",
            transport: process.env.NODE_ENV === "development"
                ? {
                    target: "pino-pretty",
                    options: {
                        colorize: true,
                        translateTime: "HH:MM:ss Z",
                        ignore: "pid,hostname",
                    },
                }
                : undefined,
        },
        bodyLimit: MAX_FILE_SIZE,
        maxParamLength: 100,
    });
    await fastify.register(cors_1.default, {
        origin: process.env.NODE_ENV === "production"
            ? ["https://your-frontend-domain.com"]
            : ["http://localhost:3000", "http://localhost:5173"],
        credentials: true,
    });
    await fastify.register(multipart_1.default, {
        limits: {
            fileSize: MAX_FILE_SIZE,
            files: 1,
        },
    });
    const jobStatusSchema = {
        type: "object",
        properties: {
            jobId: { type: "string" },
            status: { type: "string", enum: Object.values(JobStatus) },
            progress: { type: "number", minimum: 0, maximum: 100 },
            filename: { type: "string" },
            createdAt: { type: "string" },
            error: { type: "string", nullable: true },
        },
    };
    const healthSchema = {
        response: {
            200: {
                type: "object",
                properties: {
                    status: { type: "string" },
                    timestamp: { type: "string" },
                    uptime: { type: "number" },
                    memory: {
                        type: "object",
                        properties: {
                            used: { type: "number" },
                            total: { type: "number" },
                        },
                    },
                    activeJobs: { type: "number" },
                },
            },
        },
    };
    fastify.get("/api/health", {
        schema: healthSchema,
    }, async (request, reply) => {
        const uptime = process.uptime();
        const memory = process.memoryUsage();
        return {
            status: "OK",
            timestamp: new Date().toISOString(),
            uptime: Math.floor(uptime),
            memory: {
                used: Math.round(memory.heapUsed / 1024 / 1024),
                total: Math.round(memory.heapTotal / 1024 / 1024),
            },
            activeJobs: jobs.size,
        };
    });
    fastify.post("/api/upload", async (request, reply) => {
        try {
            const data = await request.file();
            if (!data) {
                return reply.code(400).send({ error: "No file uploaded" });
            }
            if (!allowedMimeTypes.has(data.mimetype)) {
                return reply.code(400).send({
                    error: `File type not allowed: ${data.mimetype}. Allowed types: ${Array.from(allowedMimeTypes).join(", ")}`,
                });
            }
            const jobId = (0, uuid_1.v4)();
            const extension = path_1.default.extname(data.filename);
            const baseName = path_1.default.basename(data.filename, extension);
            const uniqueFilename = `${(0, uuid_1.v4)()}-${Date.now()}-${baseName}${extension}`;
            const filePath = path_1.default.join(UPLOAD_DIR, uniqueFilename);
            const file = await (0, promises_1.pipeline)(data.file, (0, fs_2.createWriteStream)(filePath));
            const job = {
                id: jobId,
                filename: data.filename,
                filePath: filePath,
                status: JobStatus.PENDING,
                progress: 0,
                createdAt: new Date(),
                result: null,
                error: null,
            };
            jobs.set(jobId, job);
            processJob(jobId).catch((error) => {
                fastify.log.error(`Failed to start processing for job ${jobId}:`, error);
            });
            fastify.log.info(`📤 File uploaded: ${data.filename} (Job: ${jobId})`);
            return reply.code(201).send({
                jobId,
                message: "File uploaded successfully, processing started",
                filename: data.filename,
            });
        }
        catch (error) {
            fastify.log.error("Upload error:", error);
            return reply.code(500).send({ error: "Upload failed" });
        }
    });
    fastify.get("/api/status/:jobId", {
        schema: {
            params: {
                type: "object",
                properties: {
                    jobId: { type: "string" },
                },
                required: ["jobId"],
            },
            response: {
                200: jobStatusSchema,
                404: {
                    type: "object",
                    properties: {
                        error: { type: "string" },
                    },
                },
            },
        },
    }, async (request, reply) => {
        const { jobId } = request.params;
        const job = jobs.get(jobId);
        if (!job) {
            return reply.code(404).send({ error: "Job not found" });
        }
        return {
            jobId: job.id,
            status: job.status,
            progress: Math.round(job.progress),
            filename: job.filename,
            createdAt: job.createdAt.toISOString(),
            error: job.error,
        };
    });
    fastify.get("/api/results/:jobId", {
        schema: {
            params: {
                type: "object",
                properties: {
                    jobId: { type: "string" },
                },
                required: ["jobId"],
            },
        },
    }, async (request, reply) => {
        const { jobId } = request.params;
        const job = jobs.get(jobId);
        if (!job) {
            return reply.code(404).send({ error: "Job not found" });
        }
        if (job.status !== JobStatus.COMPLETED) {
            return reply
                .code(400)
                .send({ error: `Job not completed yet (Status: ${job.status})` });
        }
        if (!job.result) {
            return reply.code(500).send({ error: "No results available" });
        }
        return {
            jobId: job.id,
            filename: job.filename,
            data: job.result.data,
            metadata: job.result.metadata,
            completedAt: job.completedAt?.toISOString(),
        };
    });
    fastify.get("/api/jobs", async (request, reply) => {
        const allJobs = Array.from(jobs.values()).map((job) => ({
            id: job.id,
            filename: job.filename,
            status: job.status,
            progress: Math.round(job.progress),
            createdAt: job.createdAt.toISOString(),
            completedAt: job.completedAt?.toISOString(),
            error: job.error,
        }));
        allJobs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return {
            jobs: allJobs,
            total: allJobs.length,
            byStatus: {
                pending: allJobs.filter((j) => j.status === JobStatus.PENDING).length,
                processing: allJobs.filter((j) => j.status === JobStatus.PROCESSING)
                    .length,
                completed: allJobs.filter((j) => j.status === JobStatus.COMPLETED)
                    .length,
                failed: allJobs.filter((j) => j.status === JobStatus.FAILED).length,
            },
        };
    });
    fastify.delete("/api/jobs/:jobId", {
        schema: {
            params: {
                type: "object",
                properties: {
                    jobId: { type: "string" },
                },
                required: ["jobId"],
            },
        },
    }, async (request, reply) => {
        const { jobId } = request.params;
        const job = jobs.get(jobId);
        if (!job) {
            return reply.code(404).send({ error: "Job not found" });
        }
        if (job.filePath) {
            try {
                await fs_1.promises.unlink(job.filePath);
            }
            catch (error) {
                fastify.log.warn(`Could not delete file ${job.filePath}:`, error);
            }
        }
        jobs.delete(jobId);
        fastify.log.info(`🗑️ Job ${jobId} deleted`);
        return { message: "Job deleted successfully" };
    });
    fastify.setErrorHandler((error, request, reply) => {
        fastify.log.error("❌ API Error:", error);
        const statusCode = error.statusCode || 500;
        const message = statusCode === 500 ? "Internal server error" : error.message;
        return reply.code(statusCode).send({
            error: message,
            statusCode,
            ...(process.env.NODE_ENV === "development" && { stack: error.stack }),
        });
    });
    fastify.setNotFoundHandler((request, reply) => {
        return reply.code(404).send({
            error: "Route not found",
            path: request.url,
            method: request.method,
        });
    });
    return fastify;
};
const startServer = async () => {
    try {
        await ensureDirectories();
        const fastify = await createServer();
        setInterval(cleanupOldJobs, CLEANUP_INTERVAL);
        await fastify.listen({ port: PORT, host: HOST });
        console.log(`🚀 Fastify TypeScript Server running on http://${HOST}:${PORT}`);
        console.log(`📂 Upload directory: ${UPLOAD_DIR}`);
        console.log(`📊 Health check: http://${HOST}:${PORT}/api/health`);
        console.log(`🔧 Debug endpoint: http://${HOST}:${PORT}/api/jobs`);
        console.log(`🌍 Environment: ${process.env.NODE_ENV || "development"}`);
        console.log(`⚡ Framework: Fastify (much faster than Express!)`);
    }
    catch (error) {
        console.error("❌ Failed to start server:", error);
        process.exit(1);
    }
};
const gracefulShutdown = (signal) => {
    console.log(`\n📴 Received ${signal}, shutting down gracefully...`);
    console.log("🧹 Cleaning up resources...");
    process.exit(0);
};
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("uncaughtException", (error) => {
    console.error("💥 Uncaught Exception:", error);
    process.exit(1);
});
process.on("unhandledRejection", (reason, promise) => {
    console.error("💥 Unhandled Rejection at:", promise, "reason:", reason);
    process.exit(1);
});
startServer();
//# sourceMappingURL=server.js.map