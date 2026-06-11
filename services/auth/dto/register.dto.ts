import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from "class-validator";
import { UserRole } from "@prisma/client";

export class RegisterDto {
  @IsString()
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsEnum(UserRole)
  role!: UserRole;

  /**
   * Required for authority roles (ADMIN, OPERATIONS_OFFICER, STATION_MANAGER).
   * Must be exactly 5 digits — issued by the railway authority.
   * Not required for PASSENGER registrations.
   */
  @IsOptional()
  @IsString()
  @Matches(/^\d{5}$/, { message: "employeeId must be exactly 5 digits" })
  employeeId?: string;

  @IsOptional()
  @IsString()
  station?: string;
}
