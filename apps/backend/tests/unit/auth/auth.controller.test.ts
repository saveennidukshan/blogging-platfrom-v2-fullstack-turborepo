import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import type { AuthService } from "../../../src/modules/auth/auth.service.js";
import { createAuthController } from "../../../src/modules/auth/auth.controller.js";
import type { AuthUserOutput, RefreshUserOutput } from "../../../src/modules/auth/auth.types.js";

const authData = {
  id: "user-123",
  username: "reader",
  email: "reader@example.com",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  authentication: {
    tokenType: "Bearer" as const,
    accessToken: "access-token",
    expiresIn: 900,
  },
};

const authResult: AuthUserOutput = {
  data: authData,
  rfToken: "refresh-token",
};

const refreshResult: RefreshUserOutput = {
  data: {
    tokenType: "Bearer",
    accessToken: "new-access-token",
    expiresIn: 900,
  },
  rfToken: "new-refresh-token",
};

const service = {
  registerUseCase: vi.fn(),
  loginUseCase: vi.fn(),
  tokenRefreshUseCase: vi.fn(),
  forgotPasswordUseCase: vi.fn(),
};

const request = (body: unknown = {}) => ({
  body,
  ip: "192.0.2.10",
  get: vi.fn().mockReturnValue("Test-Agent/1.0"),
  cookies: { rfToken: "incoming-refresh-token" },
});

const response = () => ({
  locals: {
    requestId: "request-123",
    tokenId: "token-123",
  },
  status: vi.fn().mockReturnThis(),
  json: vi.fn().mockReturnThis(),
  cookie: vi.fn().mockReturnThis(),
});

describe("Auth controller", () => {
  let controller: ReturnType<typeof createAuthController>;

  beforeEach(() => {
    vi.resetAllMocks();
    controller = createAuthController(service as unknown as AuthService);
    service.registerUseCase.mockResolvedValue(authResult);
    service.loginUseCase.mockResolvedValue(authResult);
    service.tokenRefreshUseCase.mockResolvedValue(refreshResult);
    service.forgotPasswordUseCase.mockResolvedValue(undefined);
  });

  it("passes registration data and request metadata to the service", async () => {
    const req = request({ email: "reader@example.com", username: "reader", password: "Password123!" });
    const res = response();

    await controller.register(req as unknown as Request, res as unknown as Response, vi.fn());

    expect(service.registerUseCase).toHaveBeenCalledWith(req.body, {
      userIp: req.ip,
      userAgent: "Test-Agent/1.0",
    });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.cookie).toHaveBeenCalledWith(
      "rfToken",
      "refresh-token",
      expect.objectContaining({ httpOnly: true, path: "/auth/refresh" }),
    );
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: "User registered successfully",
      data: authData,
      meta: { requestId: "request-123" },
    });
  });

  it("returns the login response and sets the refresh cookie", async () => {
    const req = request({ email: "reader@example.com", password: "Password123!" });
    const res = response();

    await controller.login(req as unknown as Request, res as unknown as Response, vi.fn());

    expect(service.loginUseCase).toHaveBeenCalledWith(req.body, {
      userIp: req.ip,
      userAgent: "Test-Agent/1.0",
    });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.cookie).toHaveBeenCalledWith(
      "rfToken",
      "refresh-token",
      expect.objectContaining({ httpOnly: true }),
    );
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        message: "User logged successfully",
        data: authData,
        meta: { requestId: "request-123" },
      }),
    );
  });

  it("passes the refresh cookie and validated token ID to the refresh use case", async () => {
    const req = request();
    const res = response();

    await controller.refresh(req as unknown as Request, res as unknown as Response, vi.fn());

    expect(service.tokenRefreshUseCase).toHaveBeenCalledWith(
      "incoming-refresh-token",
      "token-123",
      { userIp: req.ip, userAgent: "Test-Agent/1.0" },
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.cookie).toHaveBeenCalledWith(
      "rfToken",
      "new-refresh-token",
      expect.objectContaining({ httpOnly: true }),
    );
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: refreshResult.data,
        meta: { requestId: "request-123" },
      }),
    );
  });

  it("returns a generic response for forgot-password requests", async () => {
    const req = request({ email: "reader@example.com" });
    const res = response();

    await controller.forgetPassword(
      req as unknown as Request,
      res as unknown as Response,
      vi.fn(),
    );

    expect(service.forgotPasswordUseCase).toHaveBeenCalledWith(
      "reader@example.com",
      { userIp: req.ip, userAgent: "Test-Agent/1.0" },
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: "If have account recovery email will sent",
      meta: { requestId: "request-123" },
    });
  });

  it("propagates service errors to Express error handling", async () => {
    const error = new Error("Authentication service unavailable");
    service.loginUseCase.mockRejectedValue(error);

    await expect(
      controller.login(
        request({ email: "reader@example.com", password: "Password123!" }) as unknown as Request,
        response() as unknown as Response,
        vi.fn(),
      ),
    ).rejects.toBe(error);
  });

  it("supports missing user-agent metadata", async () => {
    const req = {
      ...request({ email: "reader@example.com" }),
      get: vi.fn().mockReturnValue(undefined),
    };
    const res = response();

    await controller.forgetPassword(
      req as unknown as Request,
      res as unknown as Response,
      vi.fn(),
    );

    expect(service.forgotPasswordUseCase).toHaveBeenCalledWith(
      "reader@example.com",
      { userIp: req.ip, userAgent: undefined },
    );
  });
});
