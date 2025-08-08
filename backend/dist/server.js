"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fastify_1 = __importDefault(require("fastify"));
const multipart_1 = __importDefault(require("@fastify/multipart"));
const cors_1 = __importDefault(require("@fastify/cors"));
const static_1 = __importDefault(require("@fastify/static"));
const path_1 = __importDefault(require("path"));
const fs_1 = require("fs");
const uuid_1 = require("uuid");
const promises_1 = require("stream/promises");
const fs_2 = require("fs");
const file_processing_service_1 = require("./file-processing-service");
const logger_1 = require("./logger");
const settings_1 = require("./settings");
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
const processJob = async (jobId) => {
    const job = jobs.get(jobId);
    if (!job) {
        console.error(`❌ Job ${jobId} not found`);
        return;
    }
    console.log(`🔄 Starting processing for job ${jobId} (${job.filename})`);
    try {
        job.status = "processing";
        const result = await (0, file_processing_service_1.uploadFile$)(job);
    }
    catch (error) {
        console.error(`Error processning job ${jobId}:`, error);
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
    (0, logger_1.initLogger)(fastify.log);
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
    fastify.register(static_1.default, {
        root: path_1.default.join(__dirname, "app"),
        prefix: "/",
    });
    const jobStatusSchema = {
        type: "object",
        properties: {
            jobId: { type: "string" },
            status: { type: "string" },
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
                status: "processing",
                createdAt: new Date(),
                progress: { status: "processing" },
            };
            jobs.set(jobId, job);
            await processJob(jobId).catch((error) => {
                (0, logger_1.logger)().error(`Failed to start processing for job ${jobId}:`, error);
            });
            (0, logger_1.logger)().info(`📤 File uploaded: ${data.filename} (Job: ${jobId})`);
            const response = {
                jobId,
                message: "File uploaded successfully, processing started",
                filename: data.filename,
            };
            return reply.code(201).send(response);
        }
        catch (error) {
            (0, logger_1.logger)().error("Upload error:", error);
            return reply.code(500).send({ error: "Upload failed" });
        }
    });
    fastify.get("/api/status/:jobId", {
        schema: {
            params: {
                type: "object",
                properties: {
                    jobId: { type: "string" },
                    status: { type: "string" },
                    filename: { type: "string" },
                    createdAt: { type: "string" },
                    progress: { type: "object" },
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
        try {
            const job = jobs.get(jobId);
            if (!job) {
                return reply.code(404).send({ error: "Job not found" });
            }
            const response = await getStatusUpdate$(jobId);
            if (response.status === "completed")
                await (0, file_processing_service_1.deleteExecution)(jobId);
            return reply.code(201).send(response);
        }
        catch (error) {
            console.error(error);
            (0, logger_1.logger)().error(`Failed to start processing for job ${jobId}:`, error);
            return reply.code(500).send({ error: "Status check failed" });
        }
    });
    fastify.get("/api/jobs", async (request, reply) => {
        const allJobs = Array.from(jobs.values()).map((job) => ({
            id: job.id,
            filename: job.filename,
            status: job.status,
            createdAt: job.createdAt.toISOString(),
            error: job.progress.status === "failed" ? job.progress.error : undefined,
        }));
        allJobs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return {
            jobs: allJobs,
            total: allJobs.length,
            byStatus: {
                processing: allJobs.filter((j) => j.status === "processing").length,
                completed: allJobs.filter((j) => j.status === "completed").length,
                failed: allJobs.filter((j) => j.status === "failed").length,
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
                (0, logger_1.logger)().warn(`Could not delete file ${job.filePath}:`, error);
            }
        }
        jobs.delete(jobId);
        (0, logger_1.logger)().info(`🗑️ Job ${jobId} deleted`);
        return { message: "Job deleted successfully" };
    });
    fastify.setErrorHandler((error, request, reply) => {
        (0, logger_1.logger)().error("❌ API Error:", error);
        const statusCode = error.statusCode || 500;
        const message = statusCode === 500 ? "Internal server error" : error.message;
        return reply.code(statusCode).send({
            error: message,
            statusCode,
            ...(process.env.NODE_ENV === "development" && { stack: error.stack }),
        });
    });
    if (settings_1.env.isDev) {
        fastify.setNotFoundHandler((request, reply) => {
            return reply.code(404).send({
                error: "Route not found",
                path: request.url,
                method: request.method,
            });
        });
    }
    else {
        fastify.setNotFoundHandler((request, reply) => {
            reply.sendFile("index.html");
        });
    }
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
        console.log("Settingd: " + JSON.stringify({ ...settings_1.pipelineSettings }, null, 2));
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
async function getStatusUpdate$(jobId) {
    const job = jobs.get(jobId);
    if (!job) {
        throw new Error(`No Job for id ${jobId}`);
    }
    const progressinfo = await (0, file_processing_service_1.checkProgress$)(job.id);
    job.status = progressinfo.status;
    job.progress = progressinfo;
    const response = {
        jobId: job.id,
        status: job.status,
        filename: job.filename,
        createdAt: job.createdAt.toISOString(),
        progress: job.progress,
    };
    return response;
}
//# sourceMappingURL=server.js.map