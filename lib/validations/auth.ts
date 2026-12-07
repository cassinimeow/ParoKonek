import { z } from "zod";
import {
  FULL_NAME_ERROR_MESSAGE,
  FULL_NAME_MAX_LENGTH,
  FULL_NAME_MIN_LENGTH,
  isValidFullName,
  normalizeFullName,
} from "@/lib/utils/name";
import {
  isValidOptionalPhMobile,
  PH_MOBILE_ERROR_MESSAGE,
} from "@/lib/utils/phone";

import {
  isStrongMpin,
  MPIN_REGEX,
  WEAK_MPIN_ERROR_MESSAGE,
} from "@/lib/utils/mpin-rules";

export const mpinRegex = MPIN_REGEX;

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address."),
  mpin: z
    .string()
    .trim()
    .regex(mpinRegex, "Please enter your 4-digit MPIN (numbers 0–9 only)."),
  captchaToken: z.string().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const signUpSchema = z
  .object({
    fullName: z
      .string()
      .transform(normalizeFullName)
      .refine(
        (value) => value.length >= FULL_NAME_MIN_LENGTH,
        "Please enter your full name (at least 2 characters)."
      )
      .refine(
        (value) => value.length <= FULL_NAME_MAX_LENGTH,
        "Full name must not exceed 100 characters."
      )
      .refine(
        (value) => isValidFullName(value, FULL_NAME_MAX_LENGTH),
        FULL_NAME_ERROR_MESSAGE
      ),
    contactNumber: z
      .string()
      .trim()
      .optional()
      .refine(isValidOptionalPhMobile, PH_MOBILE_ERROR_MESSAGE),
    email: z
      .string()
      .trim()
      .min(1, "Please enter your email address.")
      .email("Please enter a valid email address."),
    mpin: z
      .string()
      .trim()
      .regex(mpinRegex, "Your MPIN must be exactly 4 digits (0–9).")
      .refine(isStrongMpin, WEAK_MPIN_ERROR_MESSAGE),
    confirmMpin: z
      .string()
      .trim()
      .min(1, "Please confirm your 4-digit MPIN."),
    acceptedPrivacyNotice: z
      .boolean()
      .refine((val) => val === true, {
        message:
          "You must read and agree to the Data Privacy Notice (RA 10173) to create an account.",
      }),
    captchaToken: z.string().optional(),
  })
  .refine((data) => data.mpin === data.confirmMpin, {
    path: ["confirmMpin"],
    message: "4-digit MPINs do not match.",
  });

export type SignUpInput = z.infer<typeof signUpSchema>;

export const verifyOtpSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  token: z
    .string()
    .trim()
    .regex(/^\d{6,8}$/, "Please enter the 6 to 8-digit OTP code sent to your email."),
});

export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;

export const forgotMpinRequestSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Please enter your registered email address.")
    .email("Please enter a valid email address."),
  captchaToken: z.string().optional(),
});

export type ForgotMpinRequestInput = z.infer<typeof forgotMpinRequestSchema>;

export const forgotMpinResetSchema = z
  .object({
    email: z.string().trim().email("Please enter a valid email address."),
    otpCode: z
      .string()
      .trim()
      .regex(
        /^\d{6,8}$/,
        "Please enter the 6 to 8-digit verification code sent to your email."
      ),
    newMpin: z
      .string()
      .trim()
      .regex(mpinRegex, "Your new MPIN must be exactly 4 digits (0–9).")
      .refine(isStrongMpin, WEAK_MPIN_ERROR_MESSAGE),
    confirmNewMpin: z
      .string()
      .trim()
      .min(1, "Please confirm your new 4-digit MPIN."),
  })
  .refine((data) => data.newMpin === data.confirmNewMpin, {
    path: ["confirmNewMpin"],
    message: "New 4-digit MPINs do not match.",
  });

export type ForgotMpinResetInput = z.infer<typeof forgotMpinResetSchema>;
