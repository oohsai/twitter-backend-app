import { PrismaClient } from "@prisma/client";
import { NextFunction, Response } from "express";
import jwt from "jsonwebtoken";
import { AuthRequest } from "../http";

export function authenticateToken(prisma: PrismaClient, jwtSecret: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    const [scheme, jwtToken] = req.headers.authorization?.split(" ") ?? [];
    const unauthorized = () => res.status(401).json({ error: "Unauthorized" });
    if (scheme !== "Bearer" || !jwtToken) return unauthorized();

    let tokenId: unknown;
    try {
      const payload = jwt.verify(jwtToken, jwtSecret, { algorithms: ["HS256"] });
      tokenId = typeof payload === "object" ? payload.tokenId : undefined;
    } catch {
      return unauthorized();
    }
    if (typeof tokenId !== "number") return unauthorized();

    try {
      const dbToken = await prisma.token.findUnique({
        where: { id: tokenId },
        include: { user: true },
      });
      if (
        dbToken?.type !== "API" ||
        !dbToken.valid ||
        dbToken.expiration < new Date()
      ) {
        return unauthorized();
      }
      req.user = dbToken.user;
      req.tokenId = dbToken.id;
      next();
    } catch (error) {
      next(error);
    }
  };
}
