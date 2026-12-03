import { z } from "zod";

export const revokeSessionSchema = z.object({
  sessionId: z.string().uuid("Invalid device session ID."),
});

export type RevokeSessionInput = z.infer<typeof revokeSessionSchema>;
