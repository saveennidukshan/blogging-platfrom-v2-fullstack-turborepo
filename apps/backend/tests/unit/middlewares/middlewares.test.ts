import { describe, expect, it, vi } from "vitest";
import Joi from "joi";
import type { Request, Response } from "express";
import { validate } from "../../../src/middlewares/validation.middleware.js";
import { requestId } from "../../../src/middlewares/requestTracker.middleware.js";
import { notFound } from "../../../src/middlewares/notfound.middleware.js";
import { globalErrorHandler } from "../../../src/middlewares/error-handler.middleware.js";
import { ApplicatioError } from "../../../src/shared/application-errors.js";
import { authValidate } from "../../../src/middlewares/auth.middleware.js";

const { validateTokensMock } = vi.hoisted(() => ({
  validateTokensMock: vi.fn(),
}));

vi.mock("../../../src/utils/tokenService.js", () => ({
  validateTokens: validateTokensMock,
  generateTokens: vi.fn(),
}));

function mockResponse() {
  return {
    locals: {} as Record<string, unknown>,
    setHeader: vi.fn(),
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response & {
    locals: Record<string, unknown>;
    setHeader: ReturnType<typeof vi.fn>;
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

describe("validation middleware", () => {
  const schema = Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().min(8).required(),
  });

  it("replaces req.body with validated data and strips unknown fields", () => {
    const req = {
      body: {
        email: "reader@example.com",
        password: "Password123!",
        role: "ADMIN",
      },
    } as Request;
    const res = mockResponse();
    const next = vi.fn();

    validate(schema)(req, res, next);

    expect(req.body).toEqual({
      email: "reader@example.com",
      password: "Password123!",
    });
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it("returns all validation errors and does not continue", () => {
    const req = { body: { email: "not-an-email", password: "short" } } as Request;
    const res = mockResponse();
    const next = vi.fn();

    validate(schema)(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        message: "Validation failed",
        errors: expect.arrayContaining([
          expect.objectContaining({ field: "email" }),
          expect.objectContaining({ field: "password" }),
        ]),
      }),
    );
    expect(next).not.toHaveBeenCalled();
  });
});

describe("request ID middleware", () => {
  it("sets a UUID response header and stores the same value in locals", () => {
    const req = {} as Request;
    const res = mockResponse();
    const next = vi.fn();

    requestId(req, res, next);

    const id = res.locals.requestId;
    expect(id).toEqual(expect.any(String));
    expect(id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(res.setHeader).toHaveBeenCalledWith("X-Request-Id", id);
    expect(next).toHaveBeenCalledOnce();
  });
});

describe("not-found middleware", () => {
  it("returns the standard 404 payload", () => {
    const res = mockResponse();

    notFound({} as Request, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Route not found",
    });
  });
});

describe("global error handler", () => {
  it("serializes application errors including code, details, and request ID", () => {
    const res = mockResponse();
    res.locals.requestId = "request-123";
    const error = new ApplicatioError({
      code: "CRED_ERR",
      message: "Email already exists",
      statusCode: 409,
      details: { field: "email" },
    });

    globalErrorHandler(error, {} as Request, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Email already exists",
      error: {
        code: "CRED_ERR",
        details: { field: "email" },
      },
      meta: { requestId: "request-123" },
    });
  });

  it("maps TypeError instances to the invalid-request response", () => {
    const res = mockResponse();
    res.locals.requestId = "request-456";

    globalErrorHandler(new TypeError("bad body"), {} as Request, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Invalid JSON request body",
      error: { code: "INVALID_JSON" },
      meta: { requestId: "request-456" },
    });
  });

  it("does not expose unexpected error messages", () => {
    const res = mockResponse();
    res.locals.requestId = "request-789";

    globalErrorHandler(
      new Error("database password must not be exposed"),
      {} as Request,
      res,
      vi.fn(),
    );

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Internal server error",
      error: { code: "INTERNAL_ERR" },
      meta: { requestId: "request-789" },
    });
  });
});

describe("auth refresh middleware", () => {
  it("rejects requests without a refresh cookie", () => {
    const res = mockResponse();

    expect(() =>
      authValidate()(
        { cookies: {} } as Request,
        res,
        vi.fn(),
      ),
    ).toThrow("Token error");
  });

  it("validates the cookie, stores its JWT ID, and continues", () => {
    const res = mockResponse();
    const next = vi.fn();
    validateTokensMock.mockReturnValue({ jti: "refresh-123" });

    authValidate()(
      { cookies: { rfToken: "signed-refresh-token" } } as Request,
      res,
      next,
    );

    expect(validateTokensMock).toHaveBeenCalledWith("signed-refresh-token");
    expect(res.locals.tokenId).toBe("refresh-123");
    expect(next).toHaveBeenCalledOnce();
  });

  it("propagates token verification failures", () => {
    const res = mockResponse();
    validateTokensMock.mockImplementation(() => {
      throw new Error("Invalid JWT");
    });

    expect(() =>
      authValidate()(
        { cookies: { rfToken: "invalid-token" } } as Request,
        res,
        vi.fn(),
      ),
    ).toThrow("Invalid JWT");
  });
});
