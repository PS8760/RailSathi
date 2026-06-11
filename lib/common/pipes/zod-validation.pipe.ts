import { ArgumentMetadata, BadRequestException, Injectable, Logger, PipeTransform } from "@nestjs/common";
import type { ZodTypeAny } from "zod";

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  private readonly logger = new Logger(ZodValidationPipe.name);

  constructor(private readonly schema: ZodTypeAny) {}

  transform(value: unknown, metadata: ArgumentMetadata) {
    const result = this.schema.safeParse(value);

    if (!result.success) {
      const issues = result.error.issues;

      this.logger.warn(
        `Zod validation failed — ${issues.length} error(s) on param "${metadata.data ?? metadata.type}"`
      );

      issues.forEach((issue, i) => {
        const path = issue.path.length > 0 ? issue.path.join(".") : "(root)";
        this.logger.warn(
          `  [${i + 1}] path="${path}" | code=${issue.code} | message="${issue.message}"` +
          ("expected" in issue ? ` | expected=${JSON.stringify((issue as any).expected)}` : "") +
          ("received" in issue ? ` | received=${JSON.stringify((issue as any).received)}` : "")
        );
      });

      throw new BadRequestException({
        message: "Validation failed",
        errors: issues.map((issue) => ({
          path: issue.path.join(".") || "(root)",
          message: issue.message,
          code: issue.code,
          ...("expected" in issue ? { expected: (issue as any).expected } : {}),
          ...("received" in issue ? { received: (issue as any).received } : {}),
        })),
      });
    }

    return result.data;
  }
}
