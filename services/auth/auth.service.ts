import { Injectable, UnauthorizedException, ConflictException, BadRequestException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "../../lib/database/prisma.service";
import { AppConfigService } from "../../lib/config/config.service";
import * as argon2 from "argon2";
import { UserRole } from "@prisma/client";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";

/** Authority roles that require a 5-digit Employee ID to register. */
const AUTHORITY_ROLES: UserRole[] = [
  UserRole.ADMIN,
  UserRole.OPERATIONS_OFFICER,
  UserRole.STATION_MANAGER,
];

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
    // Include name + station so the frontend can display them without a separate API call
    const payload = { sub: user.id, role: user.role, name: user.name, station: user.station, type: "access" };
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

  // ── Register ───────────────────────────────────────────────────────────────

  async register(dto: RegisterDto) {
    const isAuthority = AUTHORITY_ROLES.includes(dto.role as UserRole);

    // Authority staff must supply their 5-digit Employee ID.
    // For now we accept any 5-digit number; later we will cross-check the DB.
    if (isAuthority) {
      if (!dto.employeeId || !/^\d{5}$/.test(dto.employeeId)) {
        throw new BadRequestException(
          "Railway authority staff must provide a valid 5-digit Employee ID.",
        );
      }
    }

    // Reject duplicate emails
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException("An account with this email already exists.");
    }

    const passwordHash = await argon2.hash(dto.password);

    const user = await this.prisma.user.create({
      data: {
        name:         dto.name,
        email:        dto.email,
        passwordHash,
        role:         dto.role as UserRole,
        station:      dto.station ?? null,
        // employeeId stored as station meta for now; add a real column when DB is ready
      },
    });

    // Return tokens so the frontend can auto-login after registration
    const payload        = { sub: user.id, role: user.role, name: user.name, station: user.station, type: "access" };
    const refreshPayload = { sub: user.id, role: user.role, type: "refresh" };

    return {
      accessToken: this.jwtService.sign(payload),
      refreshToken: this.jwtService.sign(refreshPayload, {
        expiresIn: this.config.jwtRefreshExpiresIn,
      }),
    };
  }
}
