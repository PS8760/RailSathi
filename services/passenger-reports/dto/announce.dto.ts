import { z } from "zod";

export const announceSchema = z.object({
  title: z.string().min(1).max(200),
  body:  z.string().min(1).max(2000),
});

export type AnnounceDto = z.infer<typeof announceSchema>;
