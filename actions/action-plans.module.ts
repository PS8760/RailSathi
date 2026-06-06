import { Module } from "@nestjs/common";
import { ActionPlansService } from "./action-plans.service";
import { ActionPlansController } from "./action-plans.controller";
import { PrismaModule } from "../lib/database/prisma.module";

@Module({
  imports: [PrismaModule],
  providers: [ActionPlansService],
  controllers: [ActionPlansController],
})
export class ActionPlansModule {}
