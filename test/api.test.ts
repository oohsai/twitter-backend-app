import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { AddressInfo } from "node:net";
import { Server } from "node:http";
import { PrismaClient } from "@prisma/client";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app";

const prisma = new PrismaClient();
const jwtSecret = "test-secret-that-is-at-least-32-characters";
const codes = new Map<string, string>();
const run = Date.now();
const alice = `alice-${run}@example.com`;
const bob = `bob-${run}@example.com`;

let server: Server;
let base: string;

before(async () => {
  server = createApp({
    prisma,
    jwtSecret,
    sendEmailToken: async (email, code) => void codes.set(email, code),
  }).listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  const mine = { user: { email: { in: [alice, bob] } } };
  await prisma.tweet.deleteMany({ where: mine });
  await prisma.token.deleteMany({ where: mine });
  await prisma.user.deleteMany({ where: { email: { in: [alice, bob] } } });
  await prisma.$disconnect();
  server.close();
});

async function call(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(base + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const raw = await res.text();
  const isJson = res.headers.get("content-type")?.includes("json");
  return { status: res.status, body: isJson ? JSON.parse(raw) : raw };
}

async function login(email: string) {
  assert.equal((await call("POST", "/auth/login", { email })).status, 200);
  const emailToken = codes.get(email)!;
  const res = await call("POST", "/auth/authenticate", { email, emailToken });
  assert.equal(res.status, 200);
  return { token: res.body.authToken as string, emailToken };
}

test("health check reaches the database", async () => {
  assert.equal((await call("GET", "/health")).status, 200);
});

test("protected routes reject missing, forged and malformed tokens", async () => {
  const forged = jwt.sign({ tokenId: 1 }, "secretcode");
  for (const token of [undefined, "junk", forged]) {
    assert.equal((await call("GET", "/tweet", undefined, token)).status, 401);
  }
});

test("bad input returns 400", async () => {
  assert.equal((await call("POST", "/auth/login", { email: "x" })).status, 400);
  assert.equal((await call("POST", "/auth/login", "{")).status, 400);
});

test("login codes are single use and logout revokes the token", async () => {
  const { token, emailToken } = await login(alice);
  const again = { email: alice, emailToken };
  assert.equal((await call("POST", "/auth/authenticate", again)).status, 401);
  assert.equal((await call("POST", "/auth/logout", undefined, token)).status, 204);
  assert.equal((await call("GET", "/tweet", undefined, token)).status, 401);
});

test("only the owner can change tweets and accounts", async () => {
  const a = (await login(alice)).token;
  const b = (await login(bob)).token;

  const created = await call("POST", "/tweet", { content: "hi" }, a);
  assert.equal(created.status, 201);
  assert.equal(created.body.user.email, undefined);
  const tweet = `/tweet/${created.body.id}`;
  const owner = `/user/${created.body.userId}`;

  assert.equal((await call("PUT", tweet, { content: "no" }, b)).status, 403);
  assert.equal((await call("DELETE", tweet, undefined, b)).status, 403);
  assert.equal((await call("PUT", owner, { bio: "no" }, b)).status, 403);
  assert.equal((await call("DELETE", owner, undefined, b)).status, 403);
  assert.equal((await call("GET", owner, undefined, b)).body.email, undefined);
  assert.equal((await call("GET", owner, undefined, a)).body.email, alice);

  const long = { content: "x".repeat(281) };
  assert.equal((await call("PUT", tweet, long, a)).status, 400);
  assert.equal((await call("GET", "/tweet/abc", undefined, a)).status, 400);
  assert.equal((await call("PUT", tweet, { content: "new" }, a)).body.content, "new");

  const username = `u${run}`.slice(0, 30);
  assert.equal((await call("PUT", owner, { username }, a)).status, 200);
  const bobId = (await prisma.user.findUniqueOrThrow({ where: { email: bob } })).id;
  assert.equal((await call("PUT", `/user/${bobId}`, { username }, b)).status, 409);

  assert.equal((await call("DELETE", owner, undefined, a)).status, 204);
  assert.equal((await call("GET", tweet, undefined, b)).status, 404);
  assert.equal((await call("GET", "/tweet", undefined, a)).status, 401);
});

test("login is rate limited for each email", async () => {
  const email = `limit-${run}@example.com`;
  const statuses: number[] = [];
  for (let i = 0; i < 6; i++) {
    statuses.push((await call("POST", "/auth/login", { email })).status);
  }
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);
  await prisma.token.deleteMany({ where: { user: { email } } });
  await prisma.user.delete({ where: { email } });
});
