import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";

let generateTokens: typeof import("../../../src/utils/tokenService.js").generateTokens;
let validateTokens: typeof import("../../../src/utils/tokenService.js").validateTokens;

describe("JWT token service", () => {
  beforeAll(async () => {
    vi.stubEnv("JWT_AUTH_SECRET", "unit-test-access-secret");
    vi.stubEnv("JWT_REFRESH_SECRET", "unit-test-refresh-secret");
    vi.stubEnv("JWT_ISS", "unit-test-issuer");
    vi.resetModules();

    const tokenService = await import("../../../src/utils/tokenService.js");
    generateTokens = tokenService.generateTokens;
    validateTokens = tokenService.validateTokens;
  });

  afterAll(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("creates separately signed access and refresh JWTs", () => {
    const tokens = generateTokens("user-123", "refresh-123");

    expect(tokens.accessToken).toEqual(expect.any(String));
    expect(tokens.rfToken).toEqual(expect.any(String));
    expect(tokens.accessToken).not.toBe(tokens.rfToken);

    const access = jwt.verify(tokens.accessToken, "unit-test-access-secret", {
      issuer: "unit-test-issuer",
      audience: "auth-service",
    }) as jwt.JwtPayload;

    expect(access.sub).toBe("user-123");
    expect(access.type).toBe("auth");
    expect(access.iss).toBe("unit-test-issuer");
  });

  it("verifies refresh tokens and exposes their subject and JWT ID", () => {
    const tokens = generateTokens("user-456", "refresh-456");
    const payload = validateTokens(tokens.rfToken) as jwt.JwtPayload;

    expect(payload.sub).toBe("user-456");
    expect(payload.jti).toBe("refresh-456");
    expect(payload.type).toBe("refresh");
    expect(payload.aud).toBe("auth-service");
  });

  it("rejects an invalid refresh token", () => {
    expect(() => validateTokens("not-a-jwt")).toThrow();
  });
});
