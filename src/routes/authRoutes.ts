import { PrismaClient } from "@prisma/client";
import { createHmac, randomInt } from "crypto";
import { RequestHandler, Router } from "express";
import jwt from "jsonwebtoken";
import { handle, HttpError } from "../http";
import { rateLimit } from "../rateLimit";
import { SendEmailToken } from "../services/emailService";
import { email as parseEmail, text } from "../validation";

const API_TOKEN_EXPIRATION_HOURS = 12;
const EMAIL_TOKEN_EXPIRATION_MINUTES = 10;
const WINDOW_MS = EMAIL_TOKEN_EXPIRATION_MINUTES * 60 * 1000;

interface AuthDeps {
  prisma: PrismaClient;
  jwtSecret: string;
  sendEmailToken: SendEmailToken;
  authenticate: RequestHandler;
}

export default function authRoutes({
  prisma,
  jwtSecret,
  sendEmailToken,
  authenticate,
}: AuthDeps) {
  const router = Router();

  // The database holds only this hash, so a database leak does not leak codes.
  const hashCode = (email: string, code: string) =>
    createHmac("sha256", jwtSecret).update(`${email}:${code}`).digest("hex");

  const perIp = rateLimit(30, WINDOW_MS, (req) => req.ip ?? "");
  const perEmail = () =>
    rateLimit(5, WINDOW_MS, (req) =>
      String(req.body?.email).trim().toLowerCase()
    );

  router.post(
    "/login",
    perIp,
    perEmail(),
    handle(async (req, res) => {
      const email = parseEmail(req.body?.email);
      const code = randomInt(10000000, 100000000).toString();

      await prisma.token.updateMany({
        where: { type: "EMAIL", user: { email } },
        data: { valid: false },
      });
      await prisma.token.create({
        data: {
          type: "EMAIL",
          emailToken: hashCode(email, code),
          expiration: new Date(Date.now() + WINDOW_MS),
          user: {
            connectOrCreate: { where: { email }, create: { email } },
          },
        },
      });
      await sendEmailToken(email, code);
      res.sendStatus(200);
    })
  );

  router.post(
    "/authenticate",
    perIp,
    perEmail(),
    handle(async (req, res) => {
      const email = parseEmail(req.body?.email);
      const code = text(req.body?.emailToken, "emailToken", 8);

      const apiToken = await prisma.$transaction(async (tx) => {
        // One conditional update, so two requests cannot use the same code.
        const used = await tx.token.updateMany({
          where: {
            type: "EMAIL",
            emailToken: hashCode(email, code),
            valid: true,
            expiration: { gt: new Date() },
          },
          data: { valid: false },
        });
        if (used.count !== 1) throw new HttpError(401, "Invalid or expired code");

        const user = await tx.user.update({
          where: { email },
          data: { isVerified: true },
        });
        return tx.token.create({
          data: {
            type: "API",
            userId: user.id,
            expiration: new Date(
              Date.now() + API_TOKEN_EXPIRATION_HOURS * 60 * 60 * 1000
            ),
          },
        });
      });

      const authToken = jwt.sign({ tokenId: apiToken.id }, jwtSecret, {
        algorithm: "HS256",
        expiresIn: `${API_TOKEN_EXPIRATION_HOURS}h`,
      });
      res.json({ authToken });
    })
  );

  router.post(
    "/logout",
    authenticate,
    handle(async (req, res) => {
      await prisma.token.update({
        where: { id: req.tokenId },
        data: { valid: false },
      });
      res.sendStatus(204);
    })
  );

  return router;
}
