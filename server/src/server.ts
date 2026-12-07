import { createApp } from "./app.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { logger } from "./utils/logger.js";
import { startJobs } from "./services/jobs.service.js";

async function main() {
  await connectDB();
  const server = createApp().listen(env.PORT, () => logger.info(`Cyantra API listening on :${env.PORT}`));

  const stopJobs = startJobs();

  const shutdown = (signal: string) => {
    stopJobs();
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err) => {
  logger.error("Failed to start", { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
