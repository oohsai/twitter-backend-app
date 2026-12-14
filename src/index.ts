import { config } from "./config";
import { createApp } from "./app";
import { prisma } from "./db";
import { sesSender } from "./services/emailService";

const app = createApp({
  prisma,
  jwtSecret: config.jwtSecret,
  trustProxy: config.trustProxy,
  sendEmailToken: sesSender(config.emailFrom),
});

const server = app.listen(config.port, () => {
  console.log(`Server ready on port ${config.port}`);
});

function shutdown() {
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
