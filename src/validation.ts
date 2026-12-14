import { HttpError } from "./http";

const MAX_INT = 2147483647;

export function parseId(value: unknown): number {
  const id = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : 0;
  if (id < 1 || id > MAX_INT) throw new HttpError(400, "Invalid id");
  return id;
}

export function text(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new HttpError(400, `${field} must be 1 to ${max} characters`);
  }
  return value;
}

export function email(value: unknown): string {
  const address = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    throw new HttpError(400, "Invalid email");
  }
  return address;
}

export function url(value: unknown, field: string): string {
  const link = text(value, field, 2048);
  if (!/^https?:\/\/\S+$/i.test(link)) {
    throw new HttpError(400, `${field} must be an http or https URL`);
  }
  return link;
}

export function username(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_]{3,30}$/.test(value)) {
    throw new HttpError(400, "username must be 3 to 30 letters, digits or _");
  }
  return value;
}

export function optional<T>(
  value: unknown,
  parse: (value: unknown) => T
): T | null | undefined {
  if (value === undefined || value === null) return value;
  return parse(value);
}

export function page(query: Record<string, unknown>) {
  const take = query.limit === undefined ? 20 : parseId(query.limit);
  return {
    take: Math.min(take, 100),
    orderBy: { id: "desc" as const },
    ...(query.cursor !== undefined && {
      where: { id: { lt: parseId(query.cursor) } },
    }),
  };
}
