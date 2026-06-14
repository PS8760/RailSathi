import { Module } from "@nestjs/common";
import { CacheModule } from "@nestjs/cache-manager";
import { ConfigModule } from "@nestjs/config";
import { ThrottlerModule, ThrottlerModuleOptions } from "@nestjs/throttler";
import { AppConfigModule } from "../lib/config/config.module";
import { configSchema } from "../lib/config/validation";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { IncidentsModule } from "./incidents/incidents.module";
import { AgentsModule } from "../agents/agents.module";
import { SimulationModule } from "./simulation/simulation.module";
import { ActionPlansModule } from "../actions/action-plans.module";
import { AnalyticsModule } from "./analytics/analytics.module";
import { HealthModule } from "./health/health.module";
import { PrismaModule } from "../lib/database/prisma.module";
import { LangGraphModule } from "./langgraph/langgraph.module";
import { PassengerReportsModule } from "./passenger-reports/passenger-reports.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config: Record<string, any>) => configSchema.parse(config),
      envFilePath: [".env", ".env.local"],
    }),
    ThrottlerModule.forRootAsync({
      useFactory: (): ThrottlerModuleOptions => ({
        throttlers: [
          {
            ttl: Number(process.env.RATE_LIMIT_TTL ?? 60),
            limit: Number(process.env.RATE_LIMIT_MAX ?? 45),
          },
        ],
      }),
    }),
    CacheModule.registerAsync({
      useFactory: async () => ({
        ttl: Number(process.env.CACHE_TTL ?? 300),
        store: require("cache-manager-ioredis"),
        host: process.env.REDIS_HOST ?? "127.0.0.1",
        port: Number(process.env.REDIS_PORT ?? 6379),
      }),
      isGlobal: true,
    }),
    AppConfigModule,
    PrismaModule,
    LangGraphModule,
    AuthModule,
    UsersModule,
    IncidentsModule,
    AgentsModule,
    SimulationModule,
    ActionPlansModule,
    AnalyticsModule,
    HealthModule,
    PassengerReportsModule,
  ],
})
export class AppModule {}
