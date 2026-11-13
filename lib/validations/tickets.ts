import { z } from "zod";
import type {
  Json,
  RequestStatus,
  ServiceType,
  TicketStatus,
} from "@/types/database";

export const ticketValidateRequestSchema = z
  .object({
    action: z.enum(["lookup", "claim"]),
    code: z
      .string()
      .trim()
      .min(4, "Please scan or enter a valid ticket code.")
      .max(64, "Ticket code is too long."),
    amountReceived: z.number().min(0).max(1000000).nullable().optional(),
    confirmIdVerified: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.action === "claim" && data.confirmIdVerified !== true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmIdVerified"],
        message:
          "Please confirm that you verified the claimant's physical government ID.",
      });
    }
  });

export type TicketValidateRequestInput = z.infer<
  typeof ticketValidateRequestSchema
>;

export type TicketEligibility =
  | "valid"
  | "claimed"
  | "already_used"
  | "expired"
  | "not_approved";

export interface ValidatedTicketPayload {
  ticket: {
    id: string;
    ticketCode: string;
    status: TicketStatus;
    validUntil: string;
    amountReceived: number | null;
    scannedAt: string | null;
    scannedByName: string | null;
  };
  request: {
    id: string;
    referenceNo: string;
    serviceType: ServiceType;
    status: RequestStatus;
    claimDate: string | null;
    massDate: string | null;
    massScheduleLabel: string | null;
    staffRemarks: string | null;
    formPayload: Json;
    createdAt: string;
  };
  parishioner: {
    fullName: string;
    email: string;
    contactNumber: string | null;
  };
  documentsCount: number;
  acceptedDocumentsCount: number;
  eligibility: TicketEligibility;
  isBeforeClaimDate: boolean;
  todayIso: string;
  message: string;
}

export interface TicketValidateApiResponse {
  success: boolean;
  message: string;
  payload?: ValidatedTicketPayload;
}
