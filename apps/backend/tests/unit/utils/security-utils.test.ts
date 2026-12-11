import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { generateResetToken } from "../../../src/utils/tokenGenerator.js";
import { PasswordHash } from "../../../src/utils/hashing.js";
import {
  clearAuthCookies,
  setAuthCookies,
} from "../../../src/utils/cookiesHandler.js";

describe("generateResetToken", () => {
  it("creates a cryptographically random 32-byte hex token", () => {
    const result = generateResetToken();

    expect(result.token).toMatch(/^[0-9a-f]{64}$/);
    expect(result.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("stores a SHA-256 digest rather than the raw token", () => {
    const result = generateResetToken();
    const expectedHash = createHash("sha256")
      .update(result.token)
      .digest("hex");

    expect(result.tokenHash).toBe(expectedHash);
    expect(result.tokenHash).not.toBe(result.token);
  });

  it("generates a different token for each invocation", () => {
    expect(generateResetToken().token).not.toBe(generateResetToken().token);
  });
});

describe("PasswordHash", () => {
  it("hashes a password without storing the plaintext", async () => {
    const password = "StrongPassword123!";
    const hash = await PasswordHash.hash(password);

    expect(hash).not.toBe(password);
    expect(hash).toMatch(/^\$2[aby]\$/);
    await expect(PasswordHash.compare(password, hash)).resolves.toBe(true);
  });

  it("returns false for an incorrect password", async () => {
    const hash = await PasswordHash.hash("CorrectPassword123!");

    await expect(
      PasswordHash.compare("WrongPassword123!", hash),
    ).resolves.toBe(false);
  });
});

describe("authentication cookie helpers", () => {
  it("sets an HTTP-only, same-site refresh cookie scoped to refresh", () => {
    const response = {
      cookie: vi.fn(),
    };

    setAuthCookies(response as never, "refresh-token");

    expect(response.cookie).toHaveBeenCalledWith(
      "rfToken",
      "refresh-token",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "strict",
        path: "/auth/refresh",
        maxAge: 7 * 24 * 60 * 60 * 1000,
        secure: process.env.NODE_ENV === "production",
      }),
    );
  });

  it("clears the refresh cookie using the same path and security attributes", () => {
    const response = {
      clearCookie: vi.fn(),
    };

    clearAuthCookies(response as never);

    expect(response.clearCookie).toHaveBeenCalledWith(
      "rfToken",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "strict",
        path: "/auth/refresh",
      }),
    );
  });
});
