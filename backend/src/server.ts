import { JobStatus, ProcessedResult, ProgressInfo } from "./sharedTypesypes";
import Fastify, { FastifyInstance } from "fastify";
import fastifyMultipart from "@fastify/multipart";
import fastifyCors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import path from "path";
import { promises as fs } from "fs";
import { v4 as uuidv4 } from "uuid";
import { pipeline } from "stream/promises";
import { createWriteStream } from "fs";
import {
  checkProgress$,
  deleteExecution,
  uploadFile$,
} from "./file-processing-service";
import { initLogger, logger } from "./logger";
import { env, pipelineSettings } from "./settings";
import { UploadResponse, StatusResponse } from "./sharedTypesypes";

// Types

export interface Job {
  id: string;
  filename: string;
  filePath: string;
  status: JobStatus;
  progress: ProgressInfo;
  createdAt: Date;
}

interface UploadBody {
  file?: any;
}

interface JobParams {
  jobId: string;
}

interface HealthResponse {
  status: string;
  timestamp: string;
  uptime: number;
  memory: {
    used: number;
    total: number;
  };
  activeJobs: number;
}

interface ApiErrorResponse {
  name: string;
  message: string;
  statusCode: number;
  stack?: string;
}

// Configuration
const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || "0.0.0.0";
const UPLOAD_DIR = "./uploads";
const RESULTS_DIR = "./results";
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
const CLEANUP_INTERVAL = 60 * 60 * 1000; // 1 hour
const JOB_RETENTION_TIME = 60 * 60 * 1000; // 1 hour

// In-memory job storage (use Redis/Database in production)
const jobs = new Map<string, Job>();

// Utility functions
const ensureDirectories = async (): Promise<void> => {
  try {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    await fs.mkdir(RESULTS_DIR, { recursive: true });
    console.log("📁 Directories created/verified");
  } catch (error) {
    console.error("❌ Error creating directories:", error);
    throw error;
  }
};

// Allowed MIME types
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

// Process job function
const processJob = async (jobId: string): Promise<void> => {
  const job = jobs.get(jobId);
  if (!job) {
    console.error(`❌ Job ${jobId} not found`);
    return;
  }

  console.log(`🔄 Starting processing for job ${jobId} (${job.filename})`);

  try {
    job.status = "processing";
    const result = await uploadFile$(job);
  } catch (error) {
    console.error(`Error processning job ${jobId}:`, error);
  }
};

// Cleanup old jobs
const cleanupOldJobs = async (): Promise<void> => {
  const cutoffTime = new Date(Date.now() - JOB_RETENTION_TIME);
  let cleanedCount = 0;

  for (const [jobId, job] of jobs.entries()) {
    if (job.createdAt < cutoffTime) {
      try {
        if (job.filePath) {
          await fs.unlink(job.filePath).catch(() => {});
        }
        jobs.delete(jobId);
        cleanedCount++;
      } catch (error) {
        console.error(`Error cleaning up job ${jobId}:`, error);
      }
    }
  }

  if (cleanedCount > 0) {
    console.log(`🧹 Cleaned up ${cleanedCount} old jobs`);
  }
};

// Create Fastify instance
const createServer = async (): Promise<FastifyInstance> => {
  const fastify = Fastify({
    logger: {
      level: process.env.NODE_ENV === "production" ? "info" : "debug",
      transport:
        process.env.NODE_ENV === "development"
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

  initLogger(fastify.log);

  // Register plugins
  await fastify.register(fastifyCors, {
    origin:
      process.env.NODE_ENV === "production"
        ? ["https://your-frontend-domain.com"]
        : ["http://localhost:3000", "http://localhost:5173"],
    credentials: true,
  });

  await fastify.register(fastifyMultipart, {
    limits: {
      fileSize: MAX_FILE_SIZE,
      files: 1,
    },
  });

  fastify.register(fastifyStatic, {
    root: path.join(__dirname, "app"),
    prefix: "/", // optional: default '/'
  });

  // Add schemas for better validation and documentation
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

  // Health check route
  fastify.get<{ Reply: HealthResponse }>(
    "/api/health",
    {
      schema: healthSchema,
    },
    async (request, reply) => {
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
    }
  );

  // Upload route
  fastify.post<{ Body: UploadBody }>("/api/upload", async (request, reply) => {
    try {
      const data = await request.file();

      if (!data) {
        return reply.code(400).send({ error: "No file uploaded" });
      }

      // Validate file type
      if (!allowedMimeTypes.has(data.mimetype)) {
        return reply.code(400).send({
          error: `File type not allowed: ${
            data.mimetype
          }. Allowed types: ${Array.from(allowedMimeTypes).join(", ")}`,
        });
      }

      // Generate unique filename
      const jobId = uuidv4();
      const extension = path.extname(data.filename);
      const baseName = path.basename(data.filename, extension);
      const uniqueFilename = `${uuidv4()}-${Date.now()}-${baseName}${extension}`;
      const filePath = path.join(UPLOAD_DIR, uniqueFilename);

      // Save file
      const file = await pipeline(data.file, createWriteStream(filePath));

      // Create job
      const job: Job = {
        id: jobId,
        filename: data.filename,
        filePath: filePath,
        status: "processing",
        createdAt: new Date(),
        progress: { status: "processing" },
      };

      jobs.set(jobId, job);

      // Start processing asynchronously
      await processJob(jobId).catch((error) => {
        logger().error(`Failed to start processing for job ${jobId}:`, error);
      });

      logger().info(`📤 File uploaded: ${data.filename} (Job: ${jobId})`);

      const response: UploadResponse = {
        jobId,
        message: "File uploaded successfully, processing started",
        filename: data.filename,
      };
      return reply.code(201).send(response);
    } catch (error) {
      logger().error("Upload error:", error);
      return reply.code(500).send({ error: "Upload failed" });
    }
  });

  // Get job status
  fastify.get<{ Params: JobParams }>(
    "/api/status/:jobId",
    {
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
    },

    async (request, reply) => {
      const { jobId } = request.params;
      try {
        const job = jobs.get(jobId);
        if (!job) {
          return reply.code(404).send({ error: "Job not found" });
        }

        const response: StatusResponse = await getStatusUpdate$(jobId);
        if (response.status === "completed") await deleteExecution(jobId);
        return reply.code(201).send(response);
      } catch (error) {
        console.error(error);
        logger().error(`Failed to start processing for job ${jobId}:`, error);
        return reply.code(500).send({ error: "Status check failed" });
      }
    }
  );

  // Get all jobs (debugging/monitoring)
  fastify.get("/api/jobs", async (request, reply) => {
    const allJobs = Array.from(jobs.values()).map((job) => ({
      id: job.id,
      filename: job.filename,
      status: job.status,
      createdAt: job.createdAt.toISOString(),
      error: job.progress.status === "failed" ? job.progress.error : undefined,
    }));

    // Sort by creation date (newest first)
    allJobs.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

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

  // Delete job
  fastify.delete<{ Params: JobParams }>(
    "/api/jobs/:jobId",
    {
      schema: {
        params: {
          type: "object",
          properties: {
            jobId: { type: "string" },
          },
          required: ["jobId"],
        },
      },
    },
    async (request, reply) => {
      const { jobId } = request.params;

      const job = jobs.get(jobId);
      if (!job) {
        return reply.code(404).send({ error: "Job not found" });
      }

      // Delete uploaded file
      if (job.filePath) {
        try {
          await fs.unlink(job.filePath);
        } catch (error) {
          logger().warn(`Could not delete file ${job.filePath}:`, error);
        }
      }

      // Remove from memory
      jobs.delete(jobId);

      logger().info(`🗑️ Job ${jobId} deleted`);
      return { message: "Job deleted successfully" };
    }
  );

  // Global error handler
  fastify.setErrorHandler<ApiErrorResponse>((error, request, reply) => {
    logger().error("❌ API Error:", error);

    const statusCode = error.statusCode || 500;
    const message =
      statusCode === 500 ? "Internal server error" : error.message;

    return reply.code(statusCode).send({
      error: message,
      statusCode,
      ...(process.env.NODE_ENV === "development" && { stack: error.stack }),
    });
  });

  if (env.isDev) {
    // 404 handler
    fastify.setNotFoundHandler((request, reply) => {
      return reply.code(404).send({
        error: "Route not found",
        path: request.url,
        method: request.method,
      });
    });
  } else {
    fastify.setNotFoundHandler((request, reply) => {
      reply.sendFile("index.html"); // serving build/index.html
    });
  }

  return fastify;
};

// Start server
const startServer = async (): Promise<void> => {
  try {
    await ensureDirectories();

    const fastify = await createServer();

    // Start cleanup interval
    setInterval(cleanupOldJobs, CLEANUP_INTERVAL);

    await fastify.listen({ port: PORT, host: HOST });

    console.log(
      `🚀 Fastify TypeScript Server running on http://${HOST}:${PORT}`
    );
    console.log(`📂 Upload directory: ${UPLOAD_DIR}`);
    console.log(`📊 Health check: http://${HOST}:${PORT}/api/health`);
    console.log(`🔧 Debug endpoint: http://${HOST}:${PORT}/api/jobs`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV || "development"}`);
    console.log(
      "Settingd: " + JSON.stringify({ ...pipelineSettings }, null, 2)
    );
    console.log(`⚡ Framework: Fastify (much faster than Express!)`);
  } catch (error) {
    console.error("❌ Failed to start server:", error);
    process.exit(1);
  }
};

// Graceful shutdown
const gracefulShutdown = (signal: string) => {
  console.log(`\n📴 Received ${signal}, shutting down gracefully...`);
  console.log("🧹 Cleaning up resources...");
  process.exit(0);
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

// Handle uncaught exceptions
process.on("uncaughtException", (error) => {
  console.error("💥 Uncaught Exception:", error);
  process.exit(1);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("💥 Unhandled Rejection at:", promise, "reason:", reason);
  process.exit(1);
});

// Start the server
startServer();
async function getStatusUpdate$(jobId: string) {
  const job = jobs.get(jobId);

  if (!job) {
    throw new Error(`No Job for id ${jobId}`);
  }

  const progressinfo = await checkProgress$(job.id);
  job.status = progressinfo.status;
  job.progress = progressinfo;

  const response: StatusResponse = {
    jobId: job.id,
    status: job.status,
    filename: job.filename,
    createdAt: job.createdAt.toISOString(),
    progress: job.progress,
  };
  return response;
}
