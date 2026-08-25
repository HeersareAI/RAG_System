import { getEnv } from "@/lib/env";

const { NODE_ENV, ENABLE_PRODUCTION_LOGS } = getEnv();

const isDev = NODE_ENV === "development";
const forceLogs = ENABLE_PRODUCTION_LOGS;

export const logger = {
  /**
   * Log an error. Errors are always emitted so they are visible in production
   * logs (e.g., Vercel Runtime Logs) and can be alerted on.
   */
  error: (message: string, ...args: unknown[]) => {
    console.error(`[error] ${message}`, ...args);
  },

  /**
   * Log a warning. Warnings are suppressed in production unless
   * ENABLE_PRODUCTION_LOGS is explicitly set to "true".
   */
  warn: (message: string, ...args: unknown[]) => {
    if (isDev || forceLogs) {
      console.warn(`[warn] ${message}`, ...args);
    }
  },

  /**
   * Log an informational message. Suppressed in production unless
   * ENABLE_PRODUCTION_LOGS is explicitly set to "true".
   */
  info: (message: string, ...args: unknown[]) => {
    if (isDev || forceLogs) {
      console.info(`[info] ${message}`, ...args);
    }
  },

  /**
   * Log a debug message. Only visible in development.
   */
  debug: (message: string, ...args: unknown[]) => {
    if (isDev) {
      console.debug(`[debug] ${message}`, ...args);
    }
  },
};
