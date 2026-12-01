import { createHash, randomBytes } from "node:crypto";

export interface TokenOutput {
    token: string;
    tokenHash: string;
}

export const generateResetToken = (): TokenOutput => {
    const token = randomBytes(32).toString("hex");

    const tokenHash = createHash("sha256")
        .update(token)
        .digest("hex");

    return {
        token,
        tokenHash,
    };
};