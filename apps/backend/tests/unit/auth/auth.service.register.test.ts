
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Mocked } from "vitest";

import type { AuthRepository } from "../../../src/modules/auth/auth.repository.js";
import type { User } from "../../../generated/prisma/client.js";
import { AuthService } from "../../../src/modules/auth/auth.service.js";
import { PasswordHash } from "../../../src/utils/hashing.js";
import { generateTokens } from "../../../src/utils/tokenService.js";
import type {
  Metadata,
  UserRegisterInput,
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
  passwordHash: "hashed-password",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  isVerified: false,
} as unknown as User;

const mockTokens = {
  accessToken: "mock-access-token",
  rfToken: "mock-refresh-token",
};

const registerInput: UserRegisterInput = {
  username: "saveen",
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

describe("AuthService - registerUseCase", () => {
  let authService: AuthService;

  beforeEach(() => {
    vi.resetAllMocks();

    authService = new AuthService(mockAuthRepository);

    // Default repository behaviour
    mockAuthRepository.findByEmail.mockResolvedValue(null);

    mockAuthRepository.isUsernameAvailable.mockResolvedValue(true);

    // Password hash is called twice:
    // 1. Hash user password
    // 2. Hash refresh token
    vi.mocked(PasswordHash.hash)
      .mockResolvedValueOnce("hashed-password")
      .mockResolvedValueOnce("hashed-refresh-token");

    // Mock JWT generation
    vi.mocked(generateTokens).mockReturnValue(mockTokens);

    // Mock successful repository transaction
    mockAuthRepository.createWithAuthData.mockResolvedValue({
      user: mockUser,
      refreshToken: {} as Awaited<
        ReturnType<AuthRepository["createWithAuthData"]>
      >["refreshToken"],
    });
  });

  // --------------------------------------------------
  // 1. SUCCESSFUL REGISTRATION
  // --------------------------------------------------

  it("should register a new user successfully", async () => {
    const result = await authService.registerUseCase(
      registerInput,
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

    expect(mockAuthRepository.createWithAuthData).toHaveBeenCalledTimes(1);
  });

  // --------------------------------------------------
  // 2. DUPLICATE EMAIL
  // --------------------------------------------------

  it("should reject registration when email already exists", async () => {
    mockAuthRepository.findByEmail.mockResolvedValue(mockUser);

    await expect(
      authService.registerUseCase(registerInput, metadata),
    ).rejects.toThrow("Email alredy exists");

    expect(
      mockAuthRepository.isUsernameAvailable,
    ).not.toHaveBeenCalled();

    expect(
      mockAuthRepository.createWithAuthData,
    ).not.toHaveBeenCalled();
  });

  // --------------------------------------------------
  // 3. DUPLICATE USERNAME
  // --------------------------------------------------

  it("should reject registration when username already exists", async () => {
    mockAuthRepository.isUsernameAvailable.mockResolvedValue(false);

    await expect(
      authService.registerUseCase(registerInput, metadata),
    ).rejects.toThrow("Username alredy exists");

    expect(
      mockAuthRepository.createWithAuthData,
    ).not.toHaveBeenCalled();
  });

  // --------------------------------------------------
  // 4. PASSWORD HASHING
  // --------------------------------------------------

  it("should hash the user password before saving", async () => {
    await authService.registerUseCase(registerInput, metadata);

    expect(PasswordHash.hash).toHaveBeenNthCalledWith(
      1,
      registerInput.password,
    );

    expect(mockAuthRepository.createWithAuthData).toHaveBeenCalledWith(
      expect.objectContaining({
        passwordHash: "hashed-password",
      }),
      expect.any(String),
      expect.any(String),
      expect.any(String),
      metadata,
    );
  });

  // --------------------------------------------------
  // 5. REFRESH TOKEN HASHING
  // --------------------------------------------------

  it("should hash the generated refresh token before saving", async () => {
    await authService.registerUseCase(registerInput, metadata);

    expect(PasswordHash.hash).toHaveBeenNthCalledWith(
      2,
      mockTokens.rfToken,
    );

    expect(mockAuthRepository.createWithAuthData).toHaveBeenCalledWith(
      expect.any(Object),
      "REGISTER",
      expect.any(String),
      "hashed-refresh-token",
      metadata,
    );
  });

  // --------------------------------------------------
  // 6. USERNAME AVAILABILITY CHECK
  // --------------------------------------------------

  it("should check username availability before registration", async () => {
    await authService.registerUseCase(registerInput, metadata);

    expect(
      mockAuthRepository.isUsernameAvailable,
    ).toHaveBeenCalledWith(registerInput.username);
  });

  // --------------------------------------------------
  // 7. TOKEN GENERATION
  // --------------------------------------------------

  it("should generate tokens using the newly generated user ID", async () => {
    await authService.registerUseCase(registerInput, metadata);

    expect(generateTokens).toHaveBeenCalledTimes(1);

    const [userId, tokenId] = vi.mocked(generateTokens).mock.calls[0];

    expect(userId).toEqual(expect.any(String));
    expect(tokenId).toEqual(expect.any(String));

    expect(mockAuthRepository.createWithAuthData).toHaveBeenCalledWith(
      expect.objectContaining({
        id: userId,
      }),
      "REGISTER",
      tokenId,
      expect.any(String),
      metadata,
    );
  });

  // --------------------------------------------------
  // 8. REQUEST METADATA
  // --------------------------------------------------

  it("should pass request metadata to repository", async () => {
    await authService.registerUseCase(registerInput, metadata);

    expect(
      mockAuthRepository.createWithAuthData,
    ).toHaveBeenCalledWith(
      expect.any(Object),
      expect.any(String),
      expect.any(String),
      expect.any(String),
      metadata,
    );
  });

  // --------------------------------------------------
  // 9. REPOSITORY EMAIL LOOKUP ERROR
  // --------------------------------------------------

  it("should propagate errors from findByEmail", async () => {
    const error = new Error("Database connection failed");

    mockAuthRepository.findByEmail.mockRejectedValue(error);

    await expect(
      authService.registerUseCase(registerInput, metadata),
    ).rejects.toBe(error);

    expect(
      mockAuthRepository.createWithAuthData,
    ).not.toHaveBeenCalled();
  });

  // --------------------------------------------------
  // 10. USERNAME CHECK ERROR
  // --------------------------------------------------

  it("should propagate errors from isUsernameAvailable", async () => {
    const error = new Error("Username lookup failed");

    mockAuthRepository.isUsernameAvailable.mockRejectedValue(error);

    await expect(
      authService.registerUseCase(registerInput, metadata),
    ).rejects.toBe(error);

    expect(
      mockAuthRepository.createWithAuthData,
    ).not.toHaveBeenCalled();
  });

  // --------------------------------------------------
  // 11. PASSWORD HASHING ERROR
  // --------------------------------------------------

  it("should propagate password hashing errors", async () => {
    const error = new Error("Password hashing failed");

    // Remove the default hash implementations for this test
    vi.mocked(PasswordHash.hash).mockReset();
    vi.mocked(PasswordHash.hash).mockRejectedValueOnce(error);

    await expect(
      authService.registerUseCase(registerInput, metadata),
    ).rejects.toBe(error);

    expect(
      mockAuthRepository.createWithAuthData,
    ).not.toHaveBeenCalled();
  });

  // --------------------------------------------------
  // 12. REPOSITORY CREATION ERROR
  // --------------------------------------------------

  it("should propagate errors when creating user and auth data", async () => {
    const error = new Error("User creation failed");

    mockAuthRepository.createWithAuthData.mockRejectedValue(error);

    await expect(
      authService.registerUseCase(registerInput, metadata),
    ).rejects.toBe(error);
  });

  // --------------------------------------------------
  // 13. RESPONSE SECURITY
  // --------------------------------------------------

  it("should not expose password hash in response", async () => {
    const result = await authService.registerUseCase(
      registerInput,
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
