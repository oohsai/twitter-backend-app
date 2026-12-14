import { Request, RequestHandler } from "express";

// Counts are per process. Use a shared store if you run more than one instance.
export function rateLimit(
  max: number,
  windowMs: number,
  key: (req: Request) => string
): RequestHandler {
  const hits = new Map<string, { count: number; reset: number }>();

  setInterval(() => {
    const now = Date.now();
    hits.forEach((hit, id) => hit.reset <= now && hits.delete(id));
  }, windowMs).unref();

  return (req, res, next) => {
    const id = key(req);
    const now = Date.now();
    let hit = hits.get(id);
    if (!hit || hit.reset <= now) {
      hit = { count: 0, reset: now + windowMs };
      hits.set(id, hit);
    }
    if (++hit.count > max) {
      res.setHeader("Retry-After", Math.ceil((hit.reset - now) / 1000));
      return res.status(429).json({ error: "Too many requests" });
    }
    next();
  };
}
