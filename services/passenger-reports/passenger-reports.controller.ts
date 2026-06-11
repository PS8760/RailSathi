import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@nestjs/passport";
import { UserRole } from "@prisma/client";
import { PassengerReportsService } from "./passenger-reports.service";
import { SubmitReportDto } from "./dto/submit-report.dto";
import { AnnounceDto }     from "./dto/announce.dto";
import { RolesGuard }      from "../../lib/common/guards/roles.guard";
import { Roles }           from "../../lib/common/decorators/roles.decorator";
import { CurrentUser }     from "../../lib/common/decorators/user.decorator";

// ─── Typed JWT user from JwtStrategy.validate() ─────────────────────────────
interface JwtUser {
  userId: string;
  role:   string;
  name:   string | null;
  email:  string | null;
}

// ─── API contract ─────────────────────────────────────────────────────────────
//
// POST   /passenger/report              PASSENGER, STATION_MANAGER, OPS, ADMIN
//        Body: SubmitReportDto
//        Returns: { reportId, passengerView, isMock }
//
// GET    /passenger/reports             STATION_MANAGER, OPS, ADMIN
//        Returns: PassengerReport[] (summary rows, no JSON blobs)
//
// GET    /passenger/reports/:id         STATION_MANAGER, OPS, ADMIN
//        Returns: full PassengerReport (includes passengerView + authorityView)
//
// POST   /passenger/reports/:id/announce  OPS, ADMIN
//        Body: AnnounceDto
//        Returns: Announcement
//
// GET    /passenger/announcements       ALL (public — any authenticated role)
//        Returns: Announcement[] (last 20)

@ApiTags("Passenger Reports")
@ApiBearerAuth("access-token")
@UseGuards(AuthGuard("jwt"), RolesGuard)
@Controller("passenger")
export class PassengerReportsController {
  constructor(private readonly svc: PassengerReportsService) {}

  // ── POST /passenger/report ────────────────────────────────────────────────

  @Post("report")
  @Roles(
    UserRole.PASSENGER,
    UserRole.STATION_MANAGER,
    UserRole.OPERATIONS_OFFICER,
    UserRole.ADMIN,
  )
  @ApiOperation({ summary: "Submit a passenger incident report and get AI advisory" })
  @ApiResponse({ status: 201, description: "Report saved, analysis returned." })
  @ApiResponse({ status: 400, description: "Validation error." })
  async submitReport(
    @Body()        dto:  SubmitReportDto,
    @CurrentUser() user: JwtUser,
  ) {
    const reporterName  = user.name  ?? "Passenger";
    const reporterEmail = user.email ?? `${user.userId}@railsathi.in`;
    return this.svc.submit(dto, reporterName, reporterEmail);
  }

  // ── GET /passenger/reports ────────────────────────────────────────────────

  @Get("reports")
  @Roles(
    UserRole.STATION_MANAGER,
    UserRole.OPERATIONS_OFFICER,
    UserRole.ADMIN,
  )
  @ApiOperation({ summary: "List all passenger incident reports (authority only)" })
  @ApiResponse({ status: 200, description: "Report list returned." })
  findAll() {
    return this.svc.findAll();
  }

  // ── GET /passenger/reports/:id ────────────────────────────────────────────

  @Get("reports/:id")
  @Roles(
    UserRole.STATION_MANAGER,
    UserRole.OPERATIONS_OFFICER,
    UserRole.ADMIN,
  )
  @ApiOperation({ summary: "Get a single report with stored agent analysis" })
  @ApiResponse({ status: 200, description: "Full report returned." })
  @ApiResponse({ status: 404, description: "Report not found." })
  findOne(@Param("id") id: string) {
    return this.svc.findOne(id);
  }

  // ── POST /passenger/reports/:id/announce ─────────────────────────────────

  @Post("reports/:id/announce")
  @Roles(UserRole.OPERATIONS_OFFICER, UserRole.ADMIN)
  @ApiOperation({ summary: "Publish an official announcement for a passenger report" })
  @ApiResponse({ status: 201, description: "Announcement published." })
  @ApiResponse({ status: 404, description: "Report not found." })
  @ApiResponse({ status: 409, description: "Announcement already exists for this report." })
  announce(
    @Param("id")   reportId: string,
    @Body()        dto:      AnnounceDto,
    @CurrentUser() user:     JwtUser,
  ) {
    return this.svc.announce(reportId, dto, user.userId);
  }

  // ── GET /passenger/announcements ──────────────────────────────────────────

  @Get("announcements")
  @Roles(
    UserRole.PASSENGER,
    UserRole.STATION_MANAGER,
    UserRole.OPERATIONS_OFFICER,
    UserRole.ADMIN,
  )
  @ApiOperation({ summary: "Get latest official announcements (passenger feed)" })
  @ApiResponse({ status: 200, description: "Announcements returned." })
  getAnnouncements() {
    return this.svc.getAnnouncements();
  }
}
