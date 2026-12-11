import { z } from "zod";

export const progressUpdateSchema = z
  .object({
    positionSeconds: z.number().finite().min(0).max(36_000).transform(Math.floor),
    completed: z.boolean().optional()
  })
  .strict();
