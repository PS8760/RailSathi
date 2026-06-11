import { z } from "zod";

export const crowdInputSchema = z.object({
  platform: z
    .string()
    .min(1, "Platform name is required")
    .max(80, "Platform name too long"),
  capacity: z
    .number()
    .int("Capacity must be an integer")
    .positive("Capacity must be positive"),
  currentCrowd: z
    .number()
    .int("Current crowd must be an integer")
    .min(0, "Crowd count cannot be negative"),
  incomingPassengers: z
    .number()
    .int()
    .min(0)
    .optional()
    .default(0),
  delayedTrains: z
    .number()
    .int()
    .min(0)
    .optional()
    .default(0),
});

export type CrowdInput = z.infer<typeof crowdInputSchema>;

export const passengerSearchSchema = z
  .object({
    from: z.string().min(1, "Source station is required"),
    to:   z.string().min(1, "Destination station is required"),
  })
  .refine((d) => d.from !== d.to, {
    message: "Source and destination must be different",
  });

export type PassengerSearchInput = z.infer<typeof passengerSearchSchema>;
