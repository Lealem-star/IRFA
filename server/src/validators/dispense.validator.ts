import { z } from 'zod';
import { isValidDispenseQuantity } from '../utils/dispenseQuantity.js';

export const verifyQrSchema = z.object({
  qrTokenOrCode: z.string().min(1, 'QR Token or Farmer ID is required'),
  fuelTypeId: z.string().optional(),
});

export const dispenseFuelSchema = z.object({
  authorizationId: z.string().min(1, 'Authorization ID is required'),
  quantityLiters: z.number().refine(
    isValidDispenseQuantity,
    'Quantity must be positive, finite, and have at most 2 decimal places.'
  ),
  notes: z.string()
    .trim()
    .max(100, 'Notes must be 100 characters or fewer')
    .refine(
      (notes) => !/\[DISPENSE:[a-f0-9]{64}\]/i.test(notes),
      'Notes cannot contain a reserved dispensing marker.'
    )
    .optional(),
  verificationToken: z.string().min(1, 'A verified card challenge is required').max(4096),
}).strict();
