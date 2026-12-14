import { Request, Response, NextFunction, RequestHandler } from "express";
import { User } from "@prisma/client";

export type AuthRequest = Request & { user?: User; tokenId?: number };

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Express 4 does not forward rejected promises to the error handler.
export function handle(
  fn: (req: AuthRequest, res: Response) => Promise<unknown>
): RequestHandler {
  return (req, res, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}
