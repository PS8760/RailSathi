import { Controller, Get, Post, Param, Body, UseGuards, Request } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PassengerReportsService } from "./passenger-reports.service";
import { submitReportSchema, type SubmitReportDto } from "./dto/submit-report.dto";
import { announceSchema, type AnnounceDto } from "./dto/announce.dto";
import { ZodValidationPipe } from "../../lib/common/pipes/zod-validation.pipe";

@Controller("passenger")
@ApiTags("Passenger")
export class PassengerReportsController {
  constructor(private readonly svc: PassengerReportsService) {}

  @Post("report")
  @UseGuards(AuthGuard("jwt"))
  @ApiBearerAuth("access-token")
  submit(@Body(new ZodValidationPipe(submitReportSchema)) dto: SubmitReportDto, @Request() req: any) {
    const user = req.user;
    return this.svc.submit(dto, user.name ?? user.email ?? "Anonymous", user.email ?? "");
  }

  @Get("reports")
  @UseGuards(AuthGuard("jwt"))
  @ApiBearerAuth("access-token")
  findAll() { return this.svc.findAll(); }

  @Get("reports/:id")
  @UseGuards(AuthGuard("jwt"))
  @ApiBearerAuth("access-token")
  findOne(@Param("id") id: string) { return this.svc.findOne(id); }

  @Post("reports/:id/announce")
  @UseGuards(AuthGuard("jwt"))
  @ApiBearerAuth("access-token")
  announce(@Param("id") id: string, @Body(new ZodValidationPipe(announceSchema)) dto: AnnounceDto, @Request() req: any) {
    return this.svc.announce(id, dto, req.user.userId);
  }

  @Get("announcements")
  getAnnouncements() { return this.svc.getAnnouncements(); }
}
