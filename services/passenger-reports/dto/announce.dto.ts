import { IsString, MinLength, MaxLength } from "class-validator";

export class AnnounceDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  title!: string;

  /** The advisory text shown to the passenger. Pre-filled from passengerView.broadcastMessage. */
  @IsString()
  @MinLength(10)
  body!: string;
}
