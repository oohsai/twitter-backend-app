import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

const jwtSecret = required("JWT_SECRET");
if (jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must have at least 32 characters");
}
required("DATABASE_URL");

export const config = {
  jwtSecret,
  emailFrom: required("EMAIL_FROM"),
  port: Number(process.env.PORT) || 3000,
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
};
