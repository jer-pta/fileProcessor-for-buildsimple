import { FastifyBaseLogger } from "fastify/types/logger";

let _logger: FastifyBaseLogger | undefined;

export const logger = () => _logger!;
export const initLogger = (logger: FastifyBaseLogger) => (_logger = logger!);
