import Fastify, {
  FastifyInstance,
  FastifyRequest,
  FastifyReply,
} from "fastify";
import fastifyMultipart from "@fastify/multipart";
import fastifyCors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import path from "path";
import { promises as fs } from "fs";
import { v4 as uuidv4 } from "uuid";
import { pipeline } from "stream/promises";
import { createWriteStream } from "fs";

// Types
interface ProcessedResult {
  filename: string;
  processedAt: string;
  fileSize: number;
  data: Record<string, any>[];
  metadata: {
    originalFile: string;
    processingDuration: number;
    recordCount: number;
  };
}

interface Job {
  id: string;
  filename: string;
  filePath: string;
  status: JobStatus;
  progress: number;
  createdAt: Date;
  completedAt?: Date;
  result: ProcessedResult | null;
  error: string | null;
}

enum JobStatus {
  PENDING = "pending",
  PROCESSING = "processing",
  COMPLETED = "completed",
  FAILED = "failed",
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

// Simulate external API processing
const processFileWithExternalAPI = async (
  filePath: string,
  originalName: string
): Promise<ProcessedResult> => {
  return new Promise((resolve, reject) => {
    const processingTime = Math.random() * 8000 + 2000;

    setTimeout(async () => {
      try {
        const fileStats = await fs.stat(filePath);

        const mockApiResponse: ProcessedResult = {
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

        // Simulate occasional failures (10% chance)
        if (Math.random() < 0.1) {
          throw new Error("Random API processing failure - please retry");
        }

        resolve(mockApiResponse);
      } catch (error) {
        reject(
          error instanceof Error ? error : new Error("Unknown processing error")
        );
      }
    }, processingTime);
  });
};

// Process job function
const processJob = async (jobId: string): Promise<void> => {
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
  } catch (error) {
    console.error(`❌ Job ${jobId} failed:`, error);

    job.status = JobStatus.FAILED;
    job.error =
      error instanceof Error ? error.message : "Unknown error occurred";
    job.progress = 0;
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

  // Add schemas for better validation and documentation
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
      await pipeline(data.file, createWriteStream(filePath));

      // Create job
      const job: Job = {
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

      // Start processing asynchronously
      processJob(jobId).catch((error) => {
        fastify.log.error(
          `Failed to start processing for job ${jobId}:`,
          error
        );
      });

      fastify.log.info(`📤 File uploaded: ${data.filename} (Job: ${jobId})`);

      return reply.code(201).send({
        jobId,
        message: "File uploaded successfully, processing started",
        filename: data.filename,
      });
    } catch (error) {
      fastify.log.error("Upload error:", error);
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
    }
  );

  // Get job results
  fastify.get<{ Params: JobParams }>(
    "/api/results/:jobId",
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
    }
  );

  // Get all jobs (debugging/monitoring)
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

    // Sort by creation date (newest first)
    allJobs.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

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
          fastify.log.warn(`Could not delete file ${job.filePath}:`, error);
        }
      }

      // Remove from memory
      jobs.delete(jobId);

      fastify.log.info(`🗑️ Job ${jobId} deleted`);
      return { message: "Job deleted successfully" };
    }
  );

  // Global error handler
  fastify.setErrorHandler<ApiErrorResponse>((error, request, reply) => {
    fastify.log.error("❌ API Error:", error);

    const statusCode = error.statusCode || 500;
    const message =
      statusCode === 500 ? "Internal server error" : error.message;

    return reply.code(statusCode).send({
      error: message,
      statusCode,
      ...(process.env.NODE_ENV === "development" && { stack: error.stack }),
    });
  });

  // 404 handler
  fastify.setNotFoundHandler((request, reply) => {
    return reply.code(404).send({
      error: "Route not found",
      path: request.url,
      method: request.method,
    });
  });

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
