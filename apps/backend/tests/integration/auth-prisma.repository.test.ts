import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User, RfTokens } from "../../generated/prisma/client.js";
import type { UserCreateInput } from "../../src/modules/auth/auth.repository.js";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    user: {
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
    },
    rfTokens: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    resetToken: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("../../src/infrastructure/database/databaseConnection.js", () => ({
  prisma: prismaMock,
}));

import { PrismaAuthRepository } from "../../src/modules/auth/auth-prisma.repository.js";

const user = {
  id: "user-123",
  email: "reader@example.com",
  username: "reader",
  passwordHash: "password-hash",
  role: "USER",
  isVerified: false,
  loginType: "DEFAULT",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
} as unknown as User;

const refreshToken = {
  id: "refresh-123",
  userId: user.id,
  tokenHash: "refresh-hash",
  userIp: "127.0.0.1",
  userAgent: "Vitest",
  expiresAt: new Date("2027-01-01T00:00:00.000Z"),
  revokedAt: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
} as RfTokens;

const metadata = {
  userIp: "127.0.0.1",
  userAgent: "Vitest",
};

const createInput: UserCreateInput = {
  id: user.id,
  email: user.email,
  username: user.username,
  passwordHash: user.passwordHash,
};

describe("PrismaAuthRepository", () => {
  let repository: PrismaAuthRepository;

  beforeEach(() => {
    vi.resetAllMocks();
    repository = new PrismaAuthRepository();
  });

  it("looks up users by email and ID", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce(user).mockResolvedValueOnce(user);

    await expect(repository.findByEmail(user.email)).resolves.toBe(user);
    await expect(repository.findById(user.id)).resolves.toBe(user);

    expect(prismaMock.user.findUnique).toHaveBeenNthCalledWith(1, {
      where: { email: user.email },
    });
    expect(prismaMock.user.findUnique).toHaveBeenNthCalledWith(2, {
      where: { id: user.id },
    });
  });

  it("checks username availability from the user count", async () => {
    prismaMock.user.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);

    await expect(repository.isUsernameAvailable("new-reader")).resolves.toBe(true);
    await expect(repository.isUsernameAvailable("reader")).resolves.toBe(false);

    expect(prismaMock.user.count).toHaveBeenCalledWith({
      where: { username: "new-reader" },
    });
  });

  it("creates a user using the supplied data", async () => {
    prismaMock.user.create.mockResolvedValue(user);

    await expect(repository.create(createInput)).resolves.toBe(user);
    expect(prismaMock.user.create).toHaveBeenCalledWith({ data: createInput });
  });

  it("inserts a refresh token with request metadata and a 30-day expiry", async () => {
    prismaMock.rfTokens.create.mockResolvedValue(refreshToken);
    const before = Date.now();

    await repository.insertRfToken(
      user.id,
      refreshToken.id,
      refreshToken.tokenHash,
      metadata,
    );

    const call = prismaMock.rfTokens.create.mock.calls[0][0];
    expect(call.data).toMatchObject({
      id: refreshToken.id,
      tokenHash: refreshToken.tokenHash,
      userId: user.id,
      userIp: metadata.userIp,
      userAgent: metadata.userAgent,
    });
    expect(call.data.expiresAt).toBeInstanceOf(Date);
    expect(call.data.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 30 * 24 * 60 * 60 * 1000 - 1000,
    );
    expect(call.data.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + 30 * 24 * 60 * 60 * 1000 + 1000,
    );
  });

  it("finds and rotates refresh-token hashes by token ID", async () => {
    prismaMock.rfTokens.findUnique.mockResolvedValue(refreshToken);
    prismaMock.rfTokens.update.mockResolvedValue({
      ...refreshToken,
      tokenHash: "rotated-hash",
    });

    await expect(repository.findTokenById(refreshToken.id)).resolves.toBe(refreshToken);
    await expect(
      repository.updateTokenById(refreshToken.id, "rotated-hash"),
    ).resolves.toMatchObject({ tokenHash: "rotated-hash" });

    expect(prismaMock.rfTokens.findUnique).toHaveBeenCalledWith({
      where: { id: refreshToken.id },
    });
    expect(prismaMock.rfTokens.update).toHaveBeenCalledWith({
      where: { id: refreshToken.id },
      data: { tokenHash: "rotated-hash" },
    });
  });

  it("creates user, refresh token, and outbox event in one transaction", async () => {
    const transaction = {
      user: { create: vi.fn().mockResolvedValue(user) },
      rfTokens: { create: vi.fn().mockResolvedValue(refreshToken) },
      authOutbox: { create: vi.fn().mockResolvedValue({ eventId: "event-123" }) },
    };
    prismaMock.$transaction.mockImplementation(async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
    );

    const result = await repository.createWithAuthData(
      createInput,
      "REGISTER",
      refreshToken.id,
      refreshToken.tokenHash,
      metadata,
    );

    expect(result).toEqual({ user, refreshToken });
    expect(transaction.user.create).toHaveBeenCalledWith({ data: createInput });
    expect(transaction.rfTokens.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id: refreshToken.id,
        tokenHash: refreshToken.tokenHash,
        userId: user.id,
        userIp: metadata.userIp,
        userAgent: metadata.userAgent,
      }),
    });
    expect(transaction.authOutbox.create).toHaveBeenCalledWith({
      data: {
        eventType: "REGISTER",
        username: user.username,
        userEmail: user.email,
        userIp: metadata.userIp,
        userAgent: metadata.userAgent,
      },
    });
  });

  it("inserts reset-token hashes against the owning user", async () => {
    const resetRecord = {
      tokenId: "reset-123",
      tokenHash: "reset-hash",
      userId: user.id,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    prismaMock.resetToken.create.mockResolvedValue(resetRecord);

    await expect(
      repository.insertRestToken(user.id, "reset-hash"),
    ).resolves.toBe(resetRecord);

    expect(prismaMock.resetToken.create).toHaveBeenCalledWith({
      data: {
        tokenHash: "reset-hash",
        userId: user.id,
      },
    });
  });

  it("propagates Prisma errors instead of converting them to success values", async () => {
    const error = new Error("Prisma query failed");
    prismaMock.user.findUnique.mockRejectedValue(error);

    await expect(repository.findByEmail(user.email)).rejects.toBe(error);
  });
});
