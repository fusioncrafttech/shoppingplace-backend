import "express";
import { createApp } from "./app";
import { env } from "./config/env";
import { prisma } from "./lib/prisma";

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

export default app;
