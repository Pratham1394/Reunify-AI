import { z } from 'zod';

export const ITEM_CATEGORIES = [
  'Electronics',
  'Wallets & Bags',
  'Keys & IDs',
  'Jewelry & Watches',
  'Clothing & Accessories',
  'Documents & Books',
  'Other',
] as const;

export const PRESET_LOCATIONS: Record<string, { lat: number; lng: number }> = {
  'Main Library - 2nd Floor': { lat: 28.5450, lng: 77.1926 },
  'Student Union Cafeteria': { lat: 28.5462, lng: 77.1912 },
  'Engineering Block A': { lat: 28.5441, lng: 77.1945 },
  'Sports Complex & Gym': { lat: 28.5478, lng: 77.1895 },
  'Central Metro Gate 2': { lat: 28.5425, lng: 77.1960 },
  'Science Auditorium': { lat: 28.5456, lng: 77.1933 },
  'Campus Bus Stop': { lat: 28.5432, lng: 77.1904 },
};

export const createItemSchema = z.object({
  type: z.enum(['lost', 'found']),
  title: z.string().trim().min(3, 'Item name must be at least 3 characters').max(120),
  category: z.enum(ITEM_CATEGORIES),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2000),
  locationName: z.string().trim().min(2, 'Location is required').max(160),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  occurredAt: z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Valid date and time is required',
  }),
  imageAlt: z.string().trim().max(240).optional(),
  privateQuestion: z.string().trim().max(300).optional(),
  privateAnswer: z.string().trim().max(300).optional(),
});

export const verifyClaimSchema = z.object({
  answer: z.string().trim().min(2, 'Please provide an answer').max(300),
});

export const adminReviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reviewNotes: z.string().trim().max(500).optional(),
  pickupLocation: z.string().trim().max(200).optional(),
});

export const recoveryScheduleSchema = z.object({
  pickupLocation: z.string().trim().min(3).max(200),
  scheduledAt: z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Valid scheduled date/time is required',
  }),
  notes: z.string().trim().max(500).optional(),
});

export const handoverConfirmSchema = z.object({
  handoffCode: z.string().trim().min(4).max(20),
  role: z.enum(['owner', 'staff']),
});
