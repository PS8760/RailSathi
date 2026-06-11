import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { Strategy, ExtractJwt } from "passport-jwt";
import { AppConfigService } from "../../../lib/config/config.service";

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: AppConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.jwtSecret,
    });
  }

  async validate(payload: any) {
    // Reject refresh tokens used as Bearer tokens on protected routes.
    // Only access tokens (type: "access") are valid here.
    if (payload.type === "refresh") {
      throw new UnauthorizedException("Refresh tokens cannot be used for API access");
    }
    return {
      userId: payload.sub,
      role:   payload.role,
      name:   payload.name   ?? null,
      email:  payload.email  ?? null,
    };
  }
}
