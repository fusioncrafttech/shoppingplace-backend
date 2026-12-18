import cors from "cors";
import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";

export function createApp() {
  const { corsOrigins } = require("./config/env") as typeof import("./config/env");
  const { openApiDocument } = require("./docs/openapi") as typeof import("./docs/openapi");
  const { errorHandler } = require("./middleware/error-handler") as typeof import("./middleware/error-handler");
  const { notFound } = require("./middleware/not-found") as typeof import("./middleware/not-found");
  const { apiRouter } = require("./routes") as typeof import("./routes");

  const app = express();
  app.disable("x-powered-by");

  app.get("/", (_req, res) => {
    res.json({ data: { service: "shoppingplace-backend", health: "/api/health", docs: "/api/docs" } });
  });

  app.get("/api/docs.json", (_req, res) => {
    res.json(openApiDocument);
  });
  app.use(
    "/api/docs",
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument, {
      customSiteTitle: "ShoppingPlace API",
      swaggerOptions: { persistAuthorization: true },
    }),
  );

  app.use(helmet());
  app.use(
    cors({
      origin: corsOrigins,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use("/api", apiRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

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

const app = (() => {
  try {
    return createApp();
  } catch (error) {
    return startupErrorApp(error);
  }
})();

export default app;
module.exports = app;
