import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long."),
  captchaToken: z.string().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const signUpSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Please enter your full name (at least 2 characters).")
      .max(100, "Full name must not exceed 100 characters."),
    contactNumber: z
      .string()
      .trim()
      .regex(
        /^(09\d{9}|\+639\d{9}|09\d{2}-\d{3}-\d{4})$/,
        "Enter a valid Philippine mobile number (e.g., 09171234567 or 0917-123-4567)."
      ),
    email: z
      .string()
      .trim()
      .min(1, "Please enter your email address.")
      .email("Please enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters long.")
      .regex(/[A-Za-z]/, "Password must include at least one letter.")
      .regex(/[0-9]/, "Password must include at least one number."),
    confirmPassword: z
      .string()
      .min(1, "Please confirm your password."),
    acceptedPrivacyNotice: z
      .boolean()
      .refine((val) => val === true, {
        message:
          "You must read and agree to the Data Privacy Notice (RA 10173) to create an account.",
      }),
    captchaToken: z.string().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type SignUpInput = z.infer<typeof signUpSchema>;

