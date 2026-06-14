import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService) {}

  get databaseUrl(): string {
    return this.configService.get<string>("DATABASE_URL", "");
  }

  get jwtSecret(): string {
    return this.configService.get<string>("JWT_SECRET", "");
  }

  get jwtExpiresIn(): string {
    return this.configService.get<string>("JWT_EXPIRES_IN", "15m");
  }

  get jwtRefreshExpiresIn(): string {
    return this.configService.get<string>("JWT_REFRESH_EXPIRES_IN", "7d");
  }

  get isProduction(): boolean {
    return this.configService.get<string>("NODE_ENV") === "production";
  }

  get geminiApiKey(): string {
    return this.configService.get<string>("GEMINI_API_KEY", "");
  }

  get openaiApiKey(): string {
    return this.configService.get<string>("OPENAI_API_KEY", "");
  }

  get groqApiKey(): string {
    return this.configService.get<string>("GROQ_API_KEY", "");
  }
}
