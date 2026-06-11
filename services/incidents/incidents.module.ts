import { Module } from "@nestjs/common";
import { IncidentsService } from "./incidents.service";
import { IncidentsController } from "./incidents.controller";
import { PrismaModule } from "../../lib/database/prisma.module";

@Module({
  imports: [
    PrismaModule,
    // EventEmitter2 is provided globally by EventEmitterModule.forRoot()
    // in AppModule — no explicit import needed here.
  ],
  providers: [IncidentsService],
  controllers: [IncidentsController],
})
export class IncidentsModule {}
