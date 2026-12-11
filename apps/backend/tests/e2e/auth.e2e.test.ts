import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { User, RfTokens, ResetToken } from "../../generated/prisma/client.js";
import type { AuthRepository, UserCreateInput } from "../../src/modules/auth/auth.repository.js";

const {
  authControllerMock,
  passwordHashMock,
  generateTokensMock,
  validateTokensMock,
} = vi.hoisted(() => ({
  authControllerMock: {
    register: vi.fn(),
    login: vi.fn(),
    refresh: vi.fn(),
    forgetPassword: vi.fn(),
  },
  passwordHashMock: {
    hash: vi.fn(),
    compare: vi.fn(),
  },
  generateTokensMock: vi.fn(),
  validateTokensMock: vi.fn(),
}));

vi.mock("../../src/container.js", () => ({
  authController: authControllerMock,
}));
vi.mock("../../src/utils/hashing.js", () => ({
  PasswordHash: passwordHashMock,
}));
vi.mock("../../src/utils/tokenService.js", () => ({
  generateTokens: generateTokensMock,
  validateTokens: validateTokensMock,
}));

import app from "../../src/app.js";
import { AuthService } from "../../src/modules/auth/auth.service.js";
import { createAuthController } from "../../src/modules/auth/auth.controller.js";

const users = new Map<string, User>();
const refreshTokens = new Map<string, RfTokens>();
const resetTokens: ResetToken[] = [];
const outboxEvents: Array<Record<string, unknown>> = [];

const repository: AuthRepository = {
  findByEmail: vi.fn(async (email: string) =>
    [...users.values()].find((candidate) => candidate.email === email) ?? null,
  ),
  findById: vi.fn(async (id: string) => users.get(id) ?? null),
  isUsernameAvailable: vi.fn(async (username: string) =>
    ![...users.values()].some((candidate) => candidate.username === username),
  ),
  create: vi.fn(async (data: UserCreateInput) => {
    const now = new Date();
    const created = {
      ...data,
      role: "USER",
      isVerified: false,
      loginType: "DEFAULT",
      createdAt: now,
      updatedAt: now,
    } as unknown as User;
    users.set(created.id, created);
    return created;
  }),
  insertRfToken: vi.fn(async (
    userId: string,
    tokenId: string,
    tokenHash: string,
    metadata: { userIp: string | undefined; userAgent: string | undefined },
  ) => {
    const created = {
      id: tokenId,
      userId,
      tokenHash,
      userIp: metadata.userIp ?? null,
      userAgent: metadata.userAgent ?? null,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      revokedAt: null,
      createdAt: new Date(),
    } as RfTokens;
    refreshTokens.set(tokenId, created);
    return created;
  }),
  findTokenById: vi.fn(async (id: string) => refreshTokens.get(id) ?? null),
  updateTokenById: vi.fn(async (id: string, tokenHash: string) => {
    const existing = refreshTokens.get(id);
    if (!existing) return null;
    const updated = { ...existing, tokenHash };
    refreshTokens.set(id, updated);
    return updated;
  }),
  createWithAuthData: vi.fn(async (
    data: UserCreateInput,
    eventType: string,
    tokenId: string,
    tokenHash: string,
    metadata: { userIp: string | undefined; userAgent: string | undefined },
  ) => {
    const createdUser = await repository.create(data);
    const refreshToken = await repository.insertRfToken(
      createdUser.id,
      tokenId,
      tokenHash,
      metadata,
    );
    outboxEvents.push({
      eventType,
      username: createdUser.username,
      userEmail: createdUser.email,
      userIp: metadata.userIp,
      userAgent: metadata.userAgent,
    });
    return { user: createdUser, refreshToken };
  }),
  insertRestToken: vi.fn(async (userId: string, tokenHash: string) => {
    const created = {
      tokenId: "reset-" + String(resetTokens.length + 1),
      userId,
      tokenHash,
      createdAt: new Date(),
    } as ResetToken;
    resetTokens.push(created);
    return created;
  }),
};

const service = new AuthService(repository);
const controller = createAuthController(service);

describe("Authentication API end-to-end (in-memory persistence)", () => {
  beforeEach(() => {
    users.clear();
    refreshTokens.clear();
    resetTokens.length = 0;
    outboxEvents.length = 0;
    vi.clearAllMocks();

    passwordHashMock.hash.mockImplementation(async (plain: string) => "hash:" + plain);
    passwordHashMock.compare.mockImplementation(
      async (plain: string, hash: string) => hash === "hash:" + plain,
    );
    generateTokensMock.mockImplementation((userId: string, tokenId: string) => ({
      accessToken: "access." + userId,
      rfToken: "refresh." + tokenId,
    }));
    validateTokensMock.mockImplementation((token: string) => {
      const prefix = "refresh.";
      if (!token.startsWith(prefix)) throw new Error("Invalid refresh token");
      return { jti: token.slice(prefix.length) };
    });

    authControllerMock.register.mockImplementation(controller.register);
    authControllerMock.login.mockImplementation(controller.login);
    authControllerMock.refresh.mockImplementation(controller.refresh);
    authControllerMock.forgetPassword.mockImplementation(controller.forgetPassword);
  });

  it("registers a user through validation, controller, service, and response middleware", async () => {
    const response = await request(app)
      .post("/auth/register")
      .send({
        email: "reader@example.com",
        username: "reader",
        password: "Password123!",
        role: "ADMIN",
      });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      username: "reader",
      email: "reader@example.com",
      authentication: {
        tokenType: "Bearer",
        accessToken: "access." + response.body.data.id,
        expiresIn: 900,
      },
    });
    expect(response.body.data).not.toHaveProperty("passwordHash");
    expect(response.body.data).not.toHaveProperty("password");
    expect(users.size).toBe(1);
    expect(refreshTokens.size).toBe(1);
    expect(outboxEvents).toHaveLength(1);
    expect(outboxEvents[0]).toMatchObject({ eventType: "REGISTER" });
    expect(response.headers["set-cookie"][0]).toContain("rfToken=refresh.");
    expect(response.headers["set-cookie"][0]).toContain("HttpOnly");
    expect(response.headers["x-request-id"]).toBe(response.body.meta.requestId);
  });

  it("rejects duplicate email registrations with the application error response", async () => {
    const payload = {
      email: "duplicate@example.com",
      username: "first-reader",
      password: "Password123!",
    };

    await request(app).post("/auth/register").send(payload);
    const response = await request(app)
      .post("/auth/register")
      .send({ ...payload, username: "second-reader" });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      message: "Email alredy exists",
      error: { code: "CRED_ERR" },
    });
    expect(users.size).toBe(1);
  });

  it("rejects invalid request bodies before the service is invoked", async () => {
    const response = await request(app)
      .post("/auth/register")
      .send({ email: "invalid-email", password: "short" });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Validation failed");
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "email" }),
        expect.objectContaining({ field: "password" }),
      ]),
    );
    expect(repository.createWithAuthData).not.toHaveBeenCalled();
  });

  it("logs a user in and persists a separately hashed refresh token", async () => {
    await request(app)
      .post("/auth/register")
      .send({
        email: "login@example.com",
        username: "login-reader",
        password: "Password123!",
      });

    const response = await request(app)
      .post("/auth/login")
      .send({
        email: "login@example.com",
        password: "Password123!",
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.email).toBe("login@example.com");
    expect(response.body.data.authentication.accessToken).toContain("access.");
    expect(response.headers["set-cookie"][0]).toContain("rfToken=refresh.");
    expect(refreshTokens.size).toBe(2);
  });

  it("returns 401 for incorrect credentials without exposing whether the password was wrong", async () => {
    await request(app)
      .post("/auth/register")
      .send({
        email: "secure@example.com",
        username: "secure-reader",
        password: "Password123!",
      });

    const response = await request(app)
      .post("/auth/login")
      .send({
        email: "secure@example.com",
        password: "WrongPassword123!",
      });

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({
      success: false,
      message: "Invalid credentials",
      error: { code: "INVALID_CRED" },
    });
  });

  it("rotates the refresh-token hash and returns a new cookie", async () => {
    const registered = await request(app)
      .post("/auth/register")
      .send({
        email: "refresh@example.com",
        username: "refresh-reader",
        password: "Password123!",
      });

    const cookie = (registered.headers["set-cookie"][0] as string).split(";")[0];
    const originalTokenCount = refreshTokens.size;

    const refreshed = await request(app)
      .post("/auth/refresh")
      .set("Cookie", cookie);

    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data).toMatchObject({
      tokenType: "Bearer",
      accessToken: "access." + registered.body.data.id,
      expiresIn: 900,
    });
    expect(validateTokensMock).toHaveBeenCalledWith(cookie.split("=")[1]);
    expect(refreshTokens.size).toBe(originalTokenCount);
    expect(refreshTokens.values().next().value?.tokenHash).toContain("hash:refresh.");
    expect(refreshed.headers["set-cookie"][0]).toContain("HttpOnly");
  });

  it("returns the same forgot-password response for known and unknown emails", async () => {
    await request(app)
      .post("/auth/register")
      .send({
        email: "recovery@example.com",
        username: "recovery-reader",
        password: "Password123!",
      });

    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const known = await request(app)
      .post("/auth/forgot-password")
      .send({ email: "recovery@example.com" });
    const unknown = await request(app)
      .post("/auth/forgot-password")
      .send({ email: "nobody@example.com" });

    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    const { meta: knownMeta, ...knownPublicResponse } = known.body;
    const { meta: unknownMeta, ...unknownPublicResponse } = unknown.body;
    expect(knownPublicResponse).toEqual(unknownPublicResponse);
    expect(known.body.message).toBe("If have account recovery email will sent");
    expect(knownMeta.requestId).toEqual(expect.any(String));
    expect(unknownMeta.requestId).toEqual(expect.any(String));
    expect(knownMeta.requestId).not.toBe(unknownMeta.requestId);
    expect(resetTokens).toHaveLength(1);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("returns a request ID and standard security headers for API requests", async () => {
    const response = await request(app).post("/auth/login").send({
      email: "missing@example.com",
      password: "Password123!",
    });

    expect(response.headers["x-request-id"]).toEqual(expect.any(String));
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("returns a standard 404 payload for an unknown route", async () => {
    const response = await request(app).get("/api/not-a-route");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "Route not found",
    });
  });

  it("does not reveal unexpected repository errors to clients", async () => {
    vi.mocked(repository.findByEmail).mockRejectedValueOnce(
      new Error("private database diagnostic"),
    );

    const response = await request(app)
      .post("/auth/login")
      .send({
        email: "reader@example.com",
        password: "Password123!",
      });

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({
      success: false,
      message: "Internal server error",
      error: { code: "INTERNAL_ERR" },
    });
    expect(JSON.stringify(response.body)).not.toContain("private database diagnostic");
  });
});
