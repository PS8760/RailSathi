import { Module } from "@nestjs/common";
import { SimulationService } from "./simulation.service";
import { SimulationController } from "./simulation.controller";
import { PrismaModule } from "../../lib/database/prisma.module";

@Module({
  imports: [PrismaModule],
  providers: [SimulationService],
  controllers: [SimulationController],
})
export class SimulationModule {}
