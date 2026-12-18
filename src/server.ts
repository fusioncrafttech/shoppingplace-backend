import express from "express";

function startupErrorApp(error: unknown) {
  const app = express();
  const message = error instanceof Error ? error.message : "Startup failed";
  console.error(error);
  app.use((_req, res) => {
    res.status(500).json({
      error: {
        code: "STARTUP_FAILED",
        message,
      },
    });
  });
  return app;
}

function boot() {
  try {
    const { createApp } = require("./app") as typeof import("./app");
    const { env } = require("./config/env") as typeof import("./config/env");
    const { prisma } = require("./lib/prisma") as typeof import("./lib/prisma");
    const app = createApp();

    if (!process.env.VERCEL) {
      const server = app.listen(env.PORT, () => {
        console.log(`ShoppingPlace API listening on http://localhost:${env.PORT}/api`);
        console.log(`Swagger docs at http://localhost:${env.PORT}/api/docs`);
      });

      async function shutdown() {
        server.close();
        await prisma.$disconnect();
      }

      process.on("SIGINT", () => {
        void shutdown().finally(() => process.exit(0));
      });

      process.on("SIGTERM", () => {
        void shutdown().finally(() => process.exit(0));
      });
    }

    return app;
  } catch (error) {
    return startupErrorApp(error);
  }
}

const app = boot();

module.exports = app;
export default app;
