import { z } from "zod";

export const documentReviewSchema = z.object({
  documentId: z.string().uuid("Invalid document reference."),
  requestId: z.string().uuid("Invalid request reference."),
  reviewStatus: z.enum(["pending", "accepted", "rejected"]),
  remarks: z
    .string()
    .trim()
    .max(300, "Document remarks must not exceed 300 characters.")
    .optional(),
});

export type DocumentReviewInput = z.infer<typeof documentReviewSchema>;

export const staffDecisionSchema = z
  .object({
    requestId: z.string().uuid("Invalid request reference."),
    decision: z.enum(["approve", "return", "decline"]),
    claimDate: z
      .string()
      .trim()
      .optional(),
    staffRemarks: z
      .string()
      .trim()
      .max(500, "Remarks must not exceed 500 characters.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === "approve") {
      if (!data.claimDate || !/^\d{4}-\d{2}-\d{2}$/.test(data.claimDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["claimDate"],
          message: "Please select a valid claim date to approve this request.",
        });
      }
    }

    if (data.decision === "return" || data.decision === "decline") {
      if (!data.staffRemarks || data.staffRemarks.trim().length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["staffRemarks"],
          message:
            data.decision === "return"
              ? "Please enter remarks (at least 5 characters) explaining what the parishioner needs to update."
              : "Please enter remarks (at least 5 characters) explaining why the request is declined.",
        });
      }
    }
  });

export type StaffDecisionInput = z.infer<typeof staffDecisionSchema>;
