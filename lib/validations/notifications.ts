import { z } from "zod";

export const markNotificationReadSchema = z.object({
  notificationId: z.string().uuid("Invalid notification ID."),
});

export type MarkNotificationReadInput = z.infer<
  typeof markNotificationReadSchema
>;
