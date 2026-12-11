import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Mocked } from "vitest";
import type { AuthRepository } from "../../../src/modules/auth/auth.repository.js";
import type { User } from "../../../generated/prisma/client.js";
import { AuthService } from "../../../src/modules/auth/auth.service.js";
import { generateResetToken } from "../../../src/utils/tokenGenerator.js";

vi.mock("../../../src/utils/hashing.js", () => ({
  PasswordHash: { hash: vi.fn(), compare: vi.fn() },
}));
vi.mock("../../../src/utils/tokenService.js", () => ({
  generateTokens: vi.fn(),
}));
vi.mock("../../../src/utils/tokenGenerator.js", () => ({
  generateResetToken: vi.fn(),
}));

const user = {
  id: "user-123",
  username: "saveen",
  email: "saveen@example.com",
  passwordHash: "hashed-password",
} as unknown as User;

const resetToken = {
  token: "plain-reset-token",
  tokenHash: "sha256-reset-token-hash",
};

const repository: Mocked<AuthRepository> = {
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

describe("AuthService.forgotPasswordUseCase", () => {
  let service: AuthService;

  beforeEach(() => {
    vi.resetAllMocks();
    service = new AuthService(repository);
    repository.findByEmail.mockResolvedValue(user);
    repository.insertRestToken.mockResolvedValue({
      tokenId: "reset-id",
      tokenHash: resetToken.tokenHash,
      userId: user.id,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    } as never);
    vi.mocked(generateResetToken).mockReturnValue(resetToken);
  });

  it("does not create a reset token when the email is not registered", async () => {
    repository.findByEmail.mockResolvedValue(null);

    await expect(
      service.forgotPasswordUseCase("unknown@example.com", {
        userIp: "127.0.0.1",
        userAgent: "Vitest",
      }),
    ).resolves.toBeUndefined();

    expect(repository.findByEmail).toHaveBeenCalledWith("unknown@example.com");
    expect(generateResetToken).not.toHaveBeenCalled();
    expect(repository.insertRestToken).not.toHaveBeenCalled();
  });

  it("stores only the generated reset-token hash for an existing user", async () => {
    await service.forgotPasswordUseCase(user.email, {
      userIp: "127.0.0.1",
      userAgent: "Vitest",
    });

    expect(generateResetToken).toHaveBeenCalledOnce();
    expect(repository.insertRestToken).toHaveBeenCalledWith(
      user.id,
      resetToken.tokenHash,
    );
  });

  it("does not log a reset link when persistence returns no token", async () => {
    repository.insertRestToken.mockResolvedValue(null as never);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await service.forgotPasswordUseCase(user.email, {
      userIp: undefined,
      userAgent: undefined,
    });

    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("logs the reset URL with the opaque token encoded as base64", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await service.forgotPasswordUseCase(user.email, {
      userIp: "127.0.0.1",
      userAgent: "Vitest",
    });

    const encodedToken = Buffer.from(resetToken.token, "utf8").toString("base64url");
    expect(log).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalledWith(expect.stringContaining("?token=" + encodedToken));
    log.mockRestore();
  });

  it("propagates repository lookup failures", async () => {
    const error = new Error("User lookup failed");
    repository.findByEmail.mockRejectedValue(error);

    await expect(
      service.forgotPasswordUseCase(user.email, {
        userIp: undefined,
        userAgent: undefined,
      }),
    ).rejects.toBe(error);
  });

  it("propagates reset-token persistence failures", async () => {
    const error = new Error("Reset-token persistence failed");
    repository.insertRestToken.mockRejectedValue(error);

    await expect(
      service.forgotPasswordUseCase(user.email, {
        userIp: undefined,
        userAgent: undefined,
      }),
    ).rejects.toBe(error);
  });
});
