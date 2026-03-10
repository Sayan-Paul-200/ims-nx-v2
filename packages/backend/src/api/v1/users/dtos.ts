import { z } from 'zod';

export const CreateUserSchema = z.object({
  fullName: z.string().min(1, 'Full name is required'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['admin', 'staff', 'accountant', 'manager', 'other']),
  projectId: z.string().uuid().optional().nullable(),
  userNotes: z.string().optional().nullable(),
  userPhotoUrl: z.string().optional().nullable(),
});

export const UpdateUserSchema = z.object({
  fullName: z.string().min(1).optional(),
  projectId: z.string().uuid().optional().nullable(),
  userNotes: z.string().optional().nullable(),
  userPhotoUrl: z.string().optional().nullable(),
});

export const UpdateUserStatusSchema = z.object({
  status: z.enum(['active', 'inactive', 'suspended']),
});

export const AssignProjectSchema = z.object({
  projectId: z.string().uuid().nullable(),
});
