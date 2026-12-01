
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Mocked } from "vitest";

import type { AuthRepository } from "../../../src/modules/auth/auth.repository.js";
import type { User } from "../../../generated/prisma/client.js";
import { AuthService } from "../../../src/modules/auth/auth.service.js";
import { PasswordHash } from "../../../src/utils/hashing.js";
import { generateTokens } from "../../../src/utils/tokenService.js";
import type {
  Metadata,
  UserLoginInput,
} from "../../../src/modules/auth/auth.types.js";

// --------------------------------------------------
// MOCK MODULES
// --------------------------------------------------

vi.mock("../../../src/utils/hashing.js", () => ({
  PasswordHash: {
    hash: vi.fn(),
    compare: vi.fn(),
  },
}));

vi.mock("../../../src/utils/tokenService.js", () => ({
  generateTokens: vi.fn(),
}));

// --------------------------------------------------
// MOCK DATA
// --------------------------------------------------

const mockUser = {
  id: "user-123",
  username: "saveen",
  email: "saveen@gmail.com",
  passwordHash: "stored-password-hash",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  isVerified: true,
} as unknown as User;

const mockTokens = {
  accessToken: "mock-access-token",
  rfToken: "mock-refresh-token",
};

const loginInput: UserLoginInput = {
  email: "saveen@gmail.com",
  password: "Password123!",
};

const metadata: Metadata = {
  userIp: "127.0.0.1",
  userAgent: "Mozilla/5.0",
};

// --------------------------------------------------
// MOCK REPOSITORY
// --------------------------------------------------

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

// --------------------------------------------------
// TEST SETUP
// --------------------------------------------------

describe("AuthService - loginUseCase", () => {
  let authService: AuthService;

  beforeEach(() => {
    vi.resetAllMocks();

    authService = new AuthService(mockAuthRepository);

    // User exists
    mockAuthRepository.findByEmail.mockResolvedValue(mockUser);

    // Password is correct
    vi.mocked(PasswordHash.compare).mockResolvedValue(true);

    // Generate access and refresh tokens
    vi.mocked(generateTokens).mockReturnValue(mockTokens);

    // Hash generated refresh token
    vi.mocked(PasswordHash.hash).mockResolvedValue(
      "hashed-refresh-token",
    );

    // Successfully insert refresh token
    mockAuthRepository.insertRfToken.mockResolvedValue(
      {} as Awaited<
        ReturnType<AuthRepository["insertRfToken"]>
      >,
    );
  });

  // --------------------------------------------------
  // 1. SUCCESSFUL LOGIN
  // --------------------------------------------------

  it("should login successfully", async () => {
    const result = await authService.loginUseCase(
      loginInput,
      metadata,
    );

    expect(result).toEqual({
      data: {
        id: mockUser.id,
        username: mockUser.username,
        email: mockUser.email,
        createdAt: mockUser.createdAt,
        authentication: {
          tokenType: "Bearer",
          accessToken: mockTokens.accessToken,
          expiresIn: 900,
        },
      },
      rfToken: mockTokens.rfToken,
    });

    expect(mockAuthRepository.findByEmail).toHaveBeenCalledWith(
      loginInput.email,
    );

    expect(mockAuthRepository.insertRfToken).toHaveBeenCalledTimes(1);
  });

  // --------------------------------------------------
  // 2. USER DOES NOT EXIST
  // --------------------------------------------------

  it("should reject login when email does not exist", async () => {
    mockAuthRepository.findByEmail.mockResolvedValue(null);

    await expect(
      authService.loginUseCase(loginInput, metadata),
    ).rejects.toThrow("Invalid credentials");

    expect(PasswordHash.compare).not.toHaveBeenCalled();

    expect(generateTokens).not.toHaveBeenCalled();

    expect(
      mockAuthRepository.insertRfToken,
    ).not.toHaveBeenCalled();
  });

  // --------------------------------------------------
  // 3. INCORRECT PASSWORD
  // --------------------------------------------------

  it("should reject login when password is incorrect", async () => {
    vi.mocked(PasswordHash.compare).mockResolvedValue(false);

    await expect(
      authService.loginUseCase(loginInput, metadata),
    ).rejects.toThrow("Invalid credentials");

    expect(PasswordHash.compare).toHaveBeenCalledWith(
      loginInput.password,
      mockUser.passwordHash,
    );

    expect(generateTokens).not.toHaveBeenCalled();

    expect(
      mockAuthRepository.insertRfToken,
    ).not.toHaveBeenCalled();
  });

  // --------------------------------------------------
  // 4. PASSWORD COMPARISON
  // --------------------------------------------------

  it("should compare the supplied password with the stored password hash", async () => {
    await authService.loginUseCase(loginInput, metadata);

    expect(PasswordHash.compare).toHaveBeenCalledTimes(1);

    expect(PasswordHash.compare).toHaveBeenCalledWith(
      loginInput.password,
      mockUser.passwordHash,
    );
  });

  // --------------------------------------------------
  // 5. TOKEN GENERATION
  // --------------------------------------------------

  it("should generate access and refresh tokens for the user", async () => {
    await authService.loginUseCase(loginInput, metadata);

    expect(generateTokens).toHaveBeenCalledTimes(1);

    const [userId, tokenId] = vi.mocked(generateTokens).mock.calls[0];

    expect(userId).toBe(mockUser.id);
    expect(tokenId).toEqual(expect.any(String));
  });

  // --------------------------------------------------
  // 6. REFRESH TOKEN HASHING
  // --------------------------------------------------

  it("should hash the generated refresh token before saving", async () => {
    await authService.loginUseCase(loginInput, metadata);

    expect(PasswordHash.hash).toHaveBeenCalledTimes(1);

    expect(PasswordHash.hash).toHaveBeenCalledWith(
      mockTokens.rfToken,
    );

    expect(mockAuthRepository.insertRfToken).toHaveBeenCalledWith(
      mockUser.id,
      expect.any(String),
      "hashed-refresh-token",
      metadata,
    );
  });

  // --------------------------------------------------
  // 7. REFRESH TOKEN INSERTION
  // --------------------------------------------------

  it("should insert the refresh token into the repository", async () => {
    await authService.loginUseCase(loginInput, metadata);

    expect(
      mockAuthRepository.insertRfToken,
    ).toHaveBeenCalledTimes(1);

    expect(
      mockAuthRepository.insertRfToken,
    ).toHaveBeenCalledWith(
      mockUser.id,
      expect.any(String),
      "hashed-refresh-token",
      metadata,
    );
  });

  // --------------------------------------------------
  // 8. REQUEST METADATA
  // --------------------------------------------------

  it("should pass request metadata to the repository", async () => {
    await authService.loginUseCase(loginInput, metadata);

    expect(
      mockAuthRepository.insertRfToken,
    ).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      expect.any(String),
      metadata,
    );
  });

  // --------------------------------------------------
  // 9. REFRESH TOKEN INSERTION FAILURE
  // --------------------------------------------------

  it("should reject login when refresh token insertion fails", async () => {
    mockAuthRepository.insertRfToken.mockResolvedValue(
      null as never,
    );

    await expect(
      authService.loginUseCase(loginInput, metadata),
    ).rejects.toThrow("Token insertion error");
  });

  // --------------------------------------------------
  // 10. EMAIL LOOKUP ERROR
  // --------------------------------------------------

  it("should propagate errors from findByEmail", async () => {
    const error = new Error("Database connection failed");

    mockAuthRepository.findByEmail.mockRejectedValue(error);

    await expect(
      authService.loginUseCase(loginInput, metadata),
    ).rejects.toBe(error);

    expect(PasswordHash.compare).not.toHaveBeenCalled();
  });

  // --------------------------------------------------
  // 11. PASSWORD COMPARISON ERROR
  // --------------------------------------------------

  it("should propagate password comparison errors", async () => {
    const error = new Error("Password comparison failed");

    vi.mocked(PasswordHash.compare).mockRejectedValue(error);

    await expect(
      authService.loginUseCase(loginInput, metadata),
    ).rejects.toBe(error);

    expect(generateTokens).not.toHaveBeenCalled();
  });

  // --------------------------------------------------
  // 12. PASSWORD HASHING ERROR
  // --------------------------------------------------

  it("should propagate refresh token hashing errors", async () => {
    const error = new Error("Refresh token hashing failed");

    vi.mocked(PasswordHash.hash).mockRejectedValue(error);

    await expect(
      authService.loginUseCase(loginInput, metadata),
    ).rejects.toBe(error);

    expect(
      mockAuthRepository.insertRfToken,
    ).not.toHaveBeenCalled();
  });

  // --------------------------------------------------
  // 13. TOKEN GENERATION ERROR
  // --------------------------------------------------

  it("should propagate token generation errors", async () => {
    const error = new Error("Token generation failed");

    vi.mocked(generateTokens).mockImplementation(() => {
      throw error;
    });

    await expect(
      authService.loginUseCase(loginInput, metadata),
    ).rejects.toBe(error);
  });

  // --------------------------------------------------
  // 14. REPOSITORY INSERTION ERROR
  // --------------------------------------------------

  it("should propagate refresh token repository errors", async () => {
    const error = new Error("Refresh token insertion failed");

    mockAuthRepository.insertRfToken.mockRejectedValue(error);

    await expect(
      authService.loginUseCase(loginInput, metadata),
    ).rejects.toBe(error);
  });

  // --------------------------------------------------
  // 15. RESPONSE SECURITY
  // --------------------------------------------------

  it("should not expose password hash in the response", async () => {
    const result = await authService.loginUseCase(
      loginInput,
      metadata,
    );

    expect(result.data).not.toHaveProperty("passwordHash");

    expect(result.data).not.toHaveProperty("password");

    expect(result.data).toEqual(
      expect.objectContaining({
        id: mockUser.id,
        username: mockUser.username,
        email: mockUser.email,
      }),
    );
  });
});
