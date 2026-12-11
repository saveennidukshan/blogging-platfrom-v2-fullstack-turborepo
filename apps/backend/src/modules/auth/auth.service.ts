import { AuthRepository } from "./auth.repository.js";
import { PasswordHash } from "../../utils/hashing.js";
import { generateTokens } from "../../utils/tokenService.js";
import { User } from "../../../generated/prisma/client.js";
import type { UserRegisterInput, Metadata, AuthUserOutput, UserLoginInput, AuthData, RefreshUserOutput } from "./auth.types.js";
import { ApplicatioError } from "../../shared/application-errors.js";
import { generateResetToken } from "../../utils/tokenGenerator.js";
import configs from "../../config/dotenv.config.js";

export class AuthService {
    constructor (
        private readonly authRepository: AuthRepository
    ){}

    async registerUseCase( registerInput: UserRegisterInput, metadata: Metadata ): Promise<AuthUserOutput> {
    const { email, username, password } = registerInput;
    const existingUser = await this.authRepository.findByEmail(email);
    if (existingUser) throw new ApplicatioError({ code: "CRED_ERR", message: "Email alredy exists", statusCode: 400 })
    const isUsernameValid = await this.authRepository.isUsernameAvailable(username);
    if (!isUsernameValid) throw new ApplicatioError({ code: "CRED_ERR", message: "Username alredy exists", statusCode: 400 })
    const userId = crypto.randomUUID();
    const tokenId = crypto.randomUUID();
    const passwordHash = await PasswordHash.hash(password);
    const tokens = generateTokens(userId, tokenId);
    const tokenHash = await PasswordHash.hash(tokens.rfToken);
    const { user } = await this.authRepository.createWithAuthData(
        {
            id: userId,
            email,
            username,
            passwordHash
        },
        "REGISTER",
        tokenId,
        tokenHash,
        metadata
    );
    return {
        data: this.toAuthUserOutput(user, tokens.accessToken),
        rfToken: tokens.rfToken
    };
}

    async loginUseCase (loginInput: UserLoginInput, metadata: Metadata): Promise<AuthUserOutput>{
        const { email, password } = loginInput;
        const user = await this.authRepository.findByEmail(email);
        if (!user) throw new ApplicatioError({ code: "INVALID_CRED", message: "Invalid credentials", statusCode: 401 })
        if (!(await PasswordHash.compare(password, user.passwordHash))) throw new ApplicatioError({ code: "INVALID_CRED", message: "Invalid credentials", statusCode: 401 })
        const tokenId = crypto.randomUUID()
        const tokens = generateTokens(user.id, tokenId);
        const tokenHash = await PasswordHash.hash(tokens.rfToken)
        const insertedToken = await this.authRepository.insertRfToken(
            user.id,
            tokenId,
            tokenHash,
            metadata
        )
        if (!insertedToken) throw new ApplicatioError({ code: "TOKEN_ERR", message: "Token insertion error", statusCode: 400 })
        return {
            data: this.toAuthUserOutput(user, tokens.accessToken),
            rfToken: tokens.rfToken
        }
    }

    async tokenRefreshUseCase (token: string, tokenId: string, metadata: Metadata): Promise<RefreshUserOutput> {
        const tokenFromDB = await this.authRepository.findTokenById(tokenId);
        if(!tokenFromDB || tokenFromDB.revokedAt !== null) throw new Error("Token error");
        if(!await PasswordHash.compare(token, tokenFromDB.tokenHash)) throw new Error("Token error");
        const tokens = generateTokens(tokenFromDB.userId, tokenId);
        const tokenHash = await PasswordHash.hash(tokens.rfToken)
        const insertedToken = await this.authRepository.updateTokenById(
            tokenId,
            tokenHash
        )
        if (!insertedToken) throw new Error("Token insertion failed");
        return {
            data: {
                tokenType: "Bearer",
                accessToken: tokens.accessToken,
                expiresIn: 900
            },
            rfToken: tokens.rfToken
        }

    }

    async forgotPasswordUseCase (email: string, metadata: Metadata): Promise<void> {
        const user = await this.authRepository.findByEmail(email);
        if (!user) return;
        const { token, tokenHash } = generateResetToken();
        const resetToken = await this.authRepository.insertRestToken(user.id, tokenHash);
        if(!resetToken) return;
        const resetBase64 = Buffer.from(token, 'utf8').toString('base64url');
        const resetLink = `${configs.frontend_reset_url}?token=${resetBase64}`
        // todo: need to send link
        console.log(resetLink);
    }

    private toAuthUserOutput(user: User, accessToken: string): AuthData{
        return {
            id: user.id,
            username: user.username,
            email: user.email,
            createdAt: user.createdAt,
            authentication: {
                tokenType: "Bearer",
                accessToken,
                expiresIn: 900
            }
        }
    }
}