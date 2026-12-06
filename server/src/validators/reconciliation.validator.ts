import { z } from 'zod';
import { DiscrepancyStatus } from '@prisma/client';

export const MAX_RECONCILIATION_BATCH_SIZE = 100;

export const reportHistoricalEnvelopeSchema = z.object({
  items: z
    .array(z.unknown())
    .min(1, 'At least one historical offline record is required.')
    .max(MAX_RECONCILIATION_BATCH_SIZE, `Batch size cannot exceed ${MAX_RECONCILIATION_BATCH_SIZE} records.`),
});

export const reportHistoricalItemSchema = z.object({
  clientTxId: z.string().trim().min(1, 'clientTxId is required').max(191),
  authorizationId: z.string().trim().max(191).optional().nullable(),
  farmerId: z.string().trim().max(191).optional().nullable(),
  farmerCode: z.string().trim().min(1, 'farmerCode is required').max(100),
  farmerName: z.string().trim().min(1, 'farmerName is required').max(191),
  fuelType: z.string().trim().min(1, 'fuelType is required').max(100),
  quantityLiters: z.coerce
    .number()
    .finite('Quantity must be a finite number')
    .positive('Quantity must be greater than zero')
    .max(10000, 'Quantity exceeds maximum sanity limit (10,000 L)')
    .refine((n) => Math.round(n * 100) === n * 100, 'Quantity may have at most 2 decimal places'),
  localCreatedAt: z.string().trim().max(64).optional().nullable(),
  localNotes: z.string().trim().max(1000).optional().nullable(),
  failureCode: z.string().trim().max(100).optional().nullable(),
  failureReason: z.string().trim().max(1000).optional().nullable(),
});

export const agricultureFindingsSchema = z.object({
  agricultureNotes: z
    .string()
    .trim()
    .min(5, 'Agriculture findings must be at least 5 characters.')
    .max(2000),
  evidenceRef: z.string().trim().max(255).optional().nullable(),
});

export const tradeReviewDiscrepancySchema = z.object({
  status: z.nativeEnum(DiscrepancyStatus),
  reviewNotes: z
    .string()
    .trim()
    .min(5, 'Official review notes must be at least 5 characters.')
    .max(2000),
  evidenceRef: z.string().trim().max(255).optional().nullable(),
});
