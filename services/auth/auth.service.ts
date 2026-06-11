import { Injectable, UnauthorizedException, ConflictException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "../../lib/database/prisma.service";
import { AppConfigService } from "../../lib/config/config.service";
import * as argon2 from "argon2";
import { LoginDto } from "./dto/login.dto";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: AppConfigService
  ) {}

  async validateUser(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new UnauthorizedException("Invalid credentials");
    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) throw new UnauthorizedException("Invalid credentials");
    return user;
  }

  async login(dto: LoginDto) {
    const user = await this.validateUser(dto.email, dto.password);
    const payload = { sub: user.id, role: user.role, type: "access" };
    const refreshPayload = { sub: user.id, role: user.role, type: "refresh" };
    return {
      accessToken: this.jwtService.sign(payload),
      refreshToken: this.jwtService.sign(refreshPayload, {
        expiresIn: this.config.jwtRefreshExpiresIn,
      }),
    };
  }

  async refresh(token: string) {
    try {
      const decoded = this.jwtService.verify(token, { secret: this.config.jwtSecret });
      // Reject access tokens submitted to the refresh endpoint
      if (decoded.type !== "refresh") {
        throw new UnauthorizedException("Invalid refresh token");
      }
      const payload = { sub: decoded.sub, role: decoded.role, type: "access" };
      return {
        accessToken: this.jwtService.sign(payload),
      };
    } catch (error) {
      throw new UnauthorizedException("Invalid refresh token");
    }
  }
}
