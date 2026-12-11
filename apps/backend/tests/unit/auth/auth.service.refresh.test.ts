
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Mocked } from "vitest";

import type { AuthRepository } from "../../../src/modules/auth/auth.repository.js";
import type { RfTokens } from "../../../generated/prisma/client.js";
import { AuthService } from "../../../src/modules/auth/auth.service.js";
import { PasswordHash } from "../../../src/utils/hashing.js";
import { generateTokens } from "../../../src/utils/tokenService.js";

vi.mock("../../../src/utils/hashing.js", () => ({
  PasswordHash: {
    hash: vi.fn(),
    compare: vi.fn(),
  },
}));

vi.mock("../../../src/utils/tokenService.js", () => ({
  generateTokens: vi.fn(),
}));

const mockTokens = {
  accessToken: "new-access-token",
  rfToken: "new-refresh-token",
};

const mockRefreshToken = {
  id: "token-123",
  userId: "user-123",
  tokenHash: "old-refresh-token-hash",
  revokedAt: null,
} as unknown as RfTokens;

const metadata = {
  userIp: "127.0.0.1",
  userAgent: "Mozilla/5.0",
};

const mockAuthRepository: Mocked<AuthRepository> = {
  findByEmail: vi.fn(),
  findById: vi.fn(),
  isUsernameAvailable: vi.fn(),
  create: vi.fn(),
  insertRfToken: vi.fn(),
  findTokenById: vi.fn(),
  updateTokenById: vi.fn(),
  createWithAuthData: vi.fn(),
  insertRestToken: vi.fn(),
};

describe("AuthService - tokenRefreshUseCase", () => {
  let authService: AuthService;

  const oldRefreshToken = "old-refresh-token";
  const tokenId = "token-123";

  beforeEach(() => {
    vi.resetAllMocks();

    authService = new AuthService(mockAuthRepository);

    mockAuthRepository.findTokenById.mockResolvedValue(
      mockRefreshToken,
    );

    vi.mocked(PasswordHash.compare).mockResolvedValue(true);

    vi.mocked(PasswordHash.hash).mockResolvedValue(
      "new-refresh-token-hash",
    );

    vi.mocked(generateTokens).mockReturnValue(mockTokens);

    mockAuthRepository.updateTokenById.mockResolvedValue(
      {
        ...mockRefreshToken,
        tokenHash: "new-refresh-token-hash",
      } as RfTokens,
    );
  });

  // 1. Successful refresh

  it("should refresh tokens successfully", async () => {
    const result = await authService.tokenRefreshUseCase(
      oldRefreshToken,
      tokenId,
      metadata,
    );

    expect(result).toEqual({
      data: {
        tokenType: "Bearer",
        accessToken: mockTokens.accessToken,
        expiresIn: 900,
      },
      rfToken: mockTokens.rfToken,
    });

    expect(mockAuthRepository.findTokenById).toHaveBeenCalledWith(
      tokenId,
    );
  });

  // 2. Token does not exist

  it("should reject when refresh token does not exist", async () => {
    mockAuthRepository.findTokenById.mockResolvedValue(null);

    await expect(
      authService.tokenRefreshUseCase(
        oldRefreshToken,
        tokenId,
        metadata,
      ),
    ).rejects.toThrow("Token error");

    expect(PasswordHash.compare).not.toHaveBeenCalled();
  });

  // 3. Revoked token

  it("should reject revoked refresh tokens", async () => {
    mockAuthRepository.findTokenById.mockResolvedValue({
      ...mockRefreshToken,
      revokedAt: new Date(),
    } as RfTokens);

    await expect(
      authService.tokenRefreshUseCase(
        oldRefreshToken,
        tokenId,
        metadata,
      ),
    ).rejects.toThrow("Token error");

    expect(PasswordHash.compare).not.toHaveBeenCalled();
  });

  // 4. Invalid token hash

  it("should reject when refresh token does not match stored hash", async () => {
    vi.mocked(PasswordHash.compare).mockResolvedValue(false);

    await expect(
      authService.tokenRefreshUseCase(
        oldRefreshToken,
        tokenId,
        metadata,
      ),
    ).rejects.toThrow("Token error");

    expect(generateTokens).not.toHaveBeenCalled();
  });

  // 5. Compare raw token against stored hash

  it("should compare the supplied refresh token with stored hash", async () => {
    await authService.tokenRefreshUseCase(
      oldRefreshToken,
      tokenId,
      metadata,
    );

    expect(PasswordHash.compare).toHaveBeenCalledWith(
      oldRefreshToken,
      mockRefreshToken.tokenHash,
    );
  });

  // 6. Generate new tokens

  it("should generate new tokens using the existing user ID and token ID", async () => {
    await authService.tokenRefreshUseCase(
      oldRefreshToken,
      tokenId,
      metadata,
    );

    expect(generateTokens).toHaveBeenCalledWith(
      mockRefreshToken.userId,
      tokenId,
    );
  });

  // 7. Hash new refresh token

  it("should hash the newly generated refresh token", async () => {
    await authService.tokenRefreshUseCase(
      oldRefreshToken,
      tokenId,
      metadata,
    );

    expect(PasswordHash.hash).toHaveBeenCalledWith(
      mockTokens.rfToken,
    );
  });

  // 8. Update stored refresh token

  it("should update the stored refresh token hash", async () => {
    await authService.tokenRefreshUseCase(
      oldRefreshToken,
      tokenId,
      metadata,
    );

    expect(mockAuthRepository.updateTokenById).toHaveBeenCalledWith(
      tokenId,
      "new-refresh-token-hash",
    );
  });

  // 9. Repository update failure

  it("should reject when refresh token update returns null", async () => {
    mockAuthRepository.updateTokenById.mockResolvedValue(null);

    await expect(
      authService.tokenRefreshUseCase(
        oldRefreshToken,
        tokenId,
        metadata,
      ),
    ).rejects.toThrow("Token insertion failed");
  });

  // 10. Repository lookup error

  it("should propagate errors from findTokenById", async () => {
    const error = new Error("Database lookup failed");

    mockAuthRepository.findTokenById.mockRejectedValue(error);

    await expect(
      authService.tokenRefreshUseCase(
        oldRefreshToken,
        tokenId,
        metadata,
      ),
    ).rejects.toBe(error);
  });

  // 11. Password comparison error

  it("should propagate password comparison errors", async () => {
    const error = new Error("Token comparison failed");

    vi.mocked(PasswordHash.compare).mockRejectedValue(error);

    await expect(
      authService.tokenRefreshUseCase(
        oldRefreshToken,
        tokenId,
        metadata,
      ),
    ).rejects.toBe(error);
  });

  // 12. Token generation error

  it("should propagate token generation errors", async () => {
    const error = new Error("Token generation failed");

    vi.mocked(generateTokens).mockImplementation(() => {
      throw error;
    });

    await expect(
      authService.tokenRefreshUseCase(
        oldRefreshToken,
        tokenId,
        metadata,
      ),
    ).rejects.toBe(error);
  });

  // 13. New token hashing error

  it("should propagate new refresh token hashing errors", async () => {
    const error = new Error("Hashing failed");

    vi.mocked(PasswordHash.hash).mockRejectedValue(error);

    await expect(
      authService.tokenRefreshUseCase(
        oldRefreshToken,
        tokenId,
        metadata,
      ),
    ).rejects.toBe(error);

    expect(
      mockAuthRepository.updateTokenById,
    ).not.toHaveBeenCalled();
  });

  // 14. Repository update error

  it("should propagate errors from updateTokenById", async () => {
    const error = new Error("Database update failed");

    mockAuthRepository.updateTokenById.mockRejectedValue(error);

    await expect(
      authService.tokenRefreshUseCase(
        oldRefreshToken,
        tokenId,
        metadata,
      ),
    ).rejects.toBe(error);
  });
});
