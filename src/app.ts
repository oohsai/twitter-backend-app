import { Prisma, PrismaClient } from "@prisma/client";
import express, { ErrorRequestHandler } from "express";
import { HttpError } from "./http";
import { authenticateToken } from "./midllewares/authMiddlewares";
import authRoutes from "./routes/authRoutes";
import tweetRoutes from "./routes/tweetRoutes";
import userRoutes from "./routes/userRoutes";
import { SendEmailToken } from "./services/emailService";

export interface AppDeps {
  prisma: PrismaClient;
  jwtSecret: string;
  sendEmailToken: SendEmailToken;
  trustProxy?: number;
}

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return res.status(409).json({ error: "Value is already in use" });
    }
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Not found" });
    }
  }
  // body-parser errors carry a 4xx status.
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: "Invalid request body" });
  }
  console.error(error);
  res.status(500).json({ error: "Internal server error" });
};

export function createApp(deps: AppDeps) {
  const { prisma, jwtSecret } = deps;
  const app = express();
  const authenticate = authenticateToken(prisma, jwtSecret);

  app.disable("x-powered-by");
  app.set("trust proxy", deps.trustProxy ?? 0);
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: "16kb" }));

  app.get("/", (_req, res) => {
    res.send("Hello from the server");
  });
  app.get("/health", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: "ok" });
    } catch (error) {
      console.error(error);
      res.status(503).json({ status: "unavailable" });
    }
  });

  app.use("/auth", authRoutes({ ...deps, authenticate }));
  app.use("/user", authenticate, userRoutes(prisma));
  app.use("/tweet", authenticate, tweetRoutes(prisma));
  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  app.use(errorHandler);

  return app;
}
