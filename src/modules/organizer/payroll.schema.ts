import { z } from "zod";

// Schema for adding a payroll employee from existing team member
export const addPayrollEmployeeFromMemberSchema = z.object({
  memberId: z.string({ required_error: "Member ID is required" }).uuid("Invalid member ID format"),
  roleIds: z
    .array(z.string().uuid("Invalid role ID format"))
    .min(1, "At least one role is required"),
});

// Schema for inviting a new payroll employee
export const invitePayrollEmployeeSchema = z.object({
  email: z
    .string({ required_error: "Email is required" })
    .email("Invalid email address")
    .max(100, "Email must be less than 100 characters")
    .trim()
    .toLowerCase(),
  firstName: z
    .string({ required_error: "First name is required" })
    .min(1, "First name is required")
    .max(100, "First name must be less than 100 characters")
    .trim(),
  lastName: z
    .string({ required_error: "Last name is required" })
    .min(1, "Last name is required")
    .max(100, "Last name must be less than 100 characters")
    .trim(),
  phone: z
    .string()
    .regex(/^\+[1-9]\d{1,14}$/, {
      message: "Please enter phone number in correct format eg: +1234567890",
    })
    .optional(),
  country: z.string({ required_error: "Country is required" }).uuid("Please enter a valid country"),
  currency: z
    .string({ required_error: "Currency is required" })
    .length(3, "Currency must be a 3-letter code")
    .default("USD"),
  roleIds: z
    .array(z.string().uuid("Invalid role ID format"))
    .min(1, "At least one role is required"),
});

// Schema for updating payroll employee
export const updatePayrollEmployeeSchema = z.object({
  firstName: z.string().min(1).max(100).trim().optional(),
  lastName: z.string().min(1).max(100).trim().optional(),
  email: z.string().email().max(100).trim().toLowerCase().optional(),
  phone: z
    .string()
    .regex(/^\+[1-9]\d{1,14}$/, {
      message: "Please enter phone number in correct format eg: +1234567890",
    })
    .optional(),
  isPayrollEnabled: z.boolean().optional(),
});

// Schema for payroll transaction filters
export const getPayrollTransactionsSchema = z.object({
  memberId: z.string().uuid().optional(),
  status: z.enum(["pending", "success", "failed", "cancelled"]).optional(),
  limit: z.coerce.number().min(1).max(100).default(50).optional(),
  offset: z.coerce.number().min(0).default(0).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

// Schema for bulk payment processing
export const processBulkPaymentsSchema = z.object({
  payments: z
    .array(
      z.object({
        memberId: z
          .string({ required_error: "Member ID is required" })
          .uuid("Invalid member ID format"),
        amount: z
          .number({ required_error: "Amount is required" })
          .positive("Amount must be positive")
          .max(100000, "Amount cannot exceed $100,000"),
        description: z.string().max(500, "Description too long").optional(),
      }),
    )
    .min(1, "At least one payment is required")
    .max(50, "Cannot process more than 50 payments at once"),
  metadata: z
    .object({
      paymentPeriod: z.string().max(100).optional(),
      notes: z.string().max(500).optional(),
    })
    .optional(),
});

// Route parameter schemas
export const organizerIdParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
});

export const memberIdParamSchema = z.object({
  memberId: z.string().uuid("Invalid member ID format"),
});

export const organizerMemberParamSchema = z.object({
  organizerId: z.string().uuid("Invalid organizer ID format"),
  memberId: z.string().uuid("Invalid member ID format"),
});

// Type exports
export type AddPayrollEmployeeFromMemberSchema = z.infer<typeof addPayrollEmployeeFromMemberSchema>;
export type InvitePayrollEmployeeSchema = z.infer<typeof invitePayrollEmployeeSchema>;
export type UpdatePayrollEmployeeSchema = z.infer<typeof updatePayrollEmployeeSchema>;
export type GetPayrollTransactionsSchema = z.infer<typeof getPayrollTransactionsSchema>;
export type ProcessBulkPaymentsSchema = z.infer<typeof processBulkPaymentsSchema>;
export type OrganizerIdParamSchema = z.infer<typeof organizerIdParamSchema>;
export type MemberIdParamSchema = z.infer<typeof memberIdParamSchema>;
export type OrganizerMemberParamSchema = z.infer<typeof organizerMemberParamSchema>;
