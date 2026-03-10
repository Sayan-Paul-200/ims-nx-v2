import { Request, Response } from 'express';
import { eq, desc, and } from 'drizzle-orm';
import { hash, verify } from 'argon2';
import { schema } from '@invoice-management-system/db';
import { CreateUserSchema, AssignProjectSchema, UpdateUserStatusSchema, UpdateUserSchema } from './dtos';
import { sendEmail } from '../../../utils/email';
import { AuditService } from '../../../services/audit.service';

/**
 * GET /api/v1/users
 * List users with optional role filtering.
 */
export const listUsers = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { role } = req.query;

  try {
    const baseQuery = dbClient
      .select({
        id: schema.users.id,
        fullName: schema.users.fullName,
        role: schema.users.role,
        status: schema.users.status,
        lastLoginAt: schema.users.lastLoginAt,
        createdAt: schema.users.createdAt,
        projectId: schema.users.projectId,
        projectName: schema.projects.name,
        email: schema.userEmails.email,
        userNotes: schema.users.userNotes,
        userPhotoUrl: schema.users.userPhotoUrl,
      })
      .from(schema.users)
      .leftJoin(schema.projects, eq(schema.users.projectId, schema.projects.id))
      .leftJoin(schema.userEmails, eq(schema.users.id, schema.userEmails.userId));

    // Define Filters
    const filters = [eq(schema.userEmails.isPrimary, true)]; // Always filter primary email

    // FIX: Apply Role Filter if provided
    if (role && (role === 'staff' || role === 'accountant' || role === 'admin' || role === 'manager')) {
      filters.push(eq(schema.users.role, role));
    }

    const rawUsers = await baseQuery
      .where(and(...filters)) // Apply all filters
      .orderBy(desc(schema.users.createdAt));

    res.json({ data: rawUsers });
  } catch (error) {
    console.error('List Users Error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
};

export const createUser = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;

  const validated = CreateUserSchema.safeParse(req.body);
  if (!validated.success) {
    res.status(400).json({ errors: validated.error.issues });
    return;
  }
  const input = {
    ...validated.data,
    email: validated.data.email.toLowerCase()
  };

  try {
    const existingEmail = await dbClient
      .select()
      .from(schema.userEmails)
      .where(eq(schema.userEmails.email, input.email))
      .limit(1);

    if (existingEmail.length > 0) {
      res.status(409).json({ error: 'Email already exists, try with another email address' });
      return;
    }

    const passwordHash = await hash(input.password);

    const result = await dbClient.transaction(async (tx: any) => {
      const [newUser] = await tx
        .insert(schema.users)
        .values({
          fullName: input.fullName,
          role: input.role,
          projectId: input.projectId,
          userNotes: input.userNotes,
          status: 'active',
          userPhotoUrl: input.userPhotoUrl,
        })
        .returning();

      await tx.insert(schema.userEmails).values({
        userId: newUser.id,
        email: input.email,
        isPrimary: true,
        isVerified: true,
      });

      await tx.insert(schema.userCredentials).values({
        userId: newUser.id,
        passwordHash: passwordHash,
      });

      return newUser;
    });

    await sendEmail(
      input.email,
      'Welcome to Invoice Management System',
      'userCredentials',
      {
        recipientName: input.fullName,
        emailTo: input.email,
        password: input.password,
        loginLink: process.env.FRONTEND_URL || 'http://localhost:4200/login',
      }
    );

    // Audit Log
    void AuditService.log(req, 'CREATE', 'USER', result.id, {
      email: input.email,
      role: input.role,
      fullName: input.fullName
    });

    res.status(201).json({
      message: 'User created successfully',
      user: result
    });
  } catch (error) {
    console.error('Create User Error:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
};

/**
 * GET /api/v1/users/me
 * Get current user profile
 */
export const getMe = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const userId = req.context.userId;

  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  try {
    const [user] = await dbClient
      .select({
        id: schema.users.id,
        fullName: schema.users.fullName,
        role: schema.users.role,
        projectId: schema.users.projectId,
        projectName: schema.projects.name,
        profilePhotoUrl: schema.users.userPhotoUrl, // Alias to match frontend expectation
        email: schema.userEmails.email
      })
      .from(schema.users)
      .leftJoin(schema.projects, eq(schema.users.projectId, schema.projects.id))
      .leftJoin(schema.userEmails, eq(schema.users.id, schema.userEmails.userId))
      .where(and(
        eq(schema.users.id, userId),
        eq(schema.userEmails.isPrimary, true)
      ));

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    res.json(user);
  } catch (error) {
    console.error('Get Me Error:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
};

/**
 * PUT /api/v1/users/:id
 * General User Update (FullName, Project, Notes)
 */
export const updateUser = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { id } = req.params;

  const validated = UpdateUserSchema.safeParse(req.body);
  if (!validated.success) {
    res.status(400).json({ errors: validated.error.issues });
    return;
  }

  // Security Check: Admins cannot modify other admins unless they are Super Admins
  if (req.context.role === 'admin') {
    const [target] = await dbClient.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, id));
    // Rule:
    // 1. Target is Admin AND
    // 2. Target is NOT Self AND
    // 3. User does NOT have 'admin:super' permission
    if (target && target.role === 'admin' && id !== req.context.userId) {
      const isSuperAdmin = req.context.permissions?.includes('admin:super');
      if (!isSuperAdmin) {
        res.status(403).json({ error: 'Admins cannot modify other administrators' });
        return;
      }
    }
  }

  try {
    const [updatedUser] = await dbClient
      .update(schema.users)
      .set({
        fullName: validated.data.fullName,
        projectId: validated.data.projectId,
        userNotes: validated.data.userNotes,
        userPhotoUrl: validated.data.userPhotoUrl,
        updatedAt: new Date()
      })
      .where(eq(schema.users.id, id))
      .returning();

    if (!updatedUser) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Audit Log
    void AuditService.log(req, 'UPDATE', 'USER', id, {
      updates: validated.data
    });

    res.json(updatedUser);
  } catch (error) {
    console.error('Update User Error:', error);
    res.status(500).json({ error: 'Failed to update user' });
  }
};

/**
 * PATCH /api/v1/users/:id/assign-project
 */
export const assignProject = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { id } = req.params;

  const validated = AssignProjectSchema.safeParse(req.body);
  if (!validated.success) {
    res.status(400).json({ errors: validated.error.issues });
    return;
  }

  // Security Check: Admins cannot modify other admins unless they are Super Admins
  if (req.context.role === 'admin') {
    const [target] = await dbClient.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, id));
    if (target && target.role === 'admin' && id !== req.context.userId) {
      const isSuperAdmin = req.context.permissions?.includes('admin:super');
      if (!isSuperAdmin) {
        res.status(403).json({ error: 'Admins cannot modify other administrators' });
        return;
      }
    }
  }

  try {
    const [updatedUser] = await dbClient
      .update(schema.users)
      .set({ projectId: validated.data.projectId })
      .where(eq(schema.users.id, id))
      .returning();

    if (!updatedUser) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Audit Log
    void AuditService.log(req, 'ASSIGN_PROJECT', 'USER', id, {
      projectId: validated.data.projectId
    });

    res.json(updatedUser);
  } catch (error) {
    console.error('Assign Project Error:', error);
    res.status(500).json({ error: 'Failed to update user project' });
  }
};

/**
 * PATCH /api/v1/users/:id/status
 */
export const updateUserStatus = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { id } = req.params;

  const validated = UpdateUserStatusSchema.safeParse(req.body);
  if (!validated.success) {
    res.status(400).json({ errors: validated.error.issues });
    return;
  }

  // Security Check: Admins cannot modify other admins unless they are Super Admins
  if (req.context.role === 'admin') {
    const [target] = await dbClient.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, id));
    if (target && target.role === 'admin' && id !== req.context.userId) {
      const isSuperAdmin = req.context.permissions?.includes('admin:super');
      if (!isSuperAdmin) {
        res.status(403).json({ error: 'Admins cannot modify other administrators' });
        return;
      }
    }
  }

  try {
    const [updatedUser] = await dbClient
      .update(schema.users)
      .set({ status: validated.data.status })
      .where(eq(schema.users.id, id))
      .returning();

    if (!updatedUser) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Audit Log
    void AuditService.log(req, 'UPDATE_STATUS', 'USER', id, {
      status: validated.data.status
    });

    res.json(updatedUser);
  } catch (error) {
    console.error('Update Status Error:', error);
    res.status(500).json({ error: 'Failed to update user status' });
  }
};

/**
 * DELETE /api/v1/users/:id
 * Soft Delete (Sets status to 'inactive')
 */
export const deleteUser = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const { id } = req.params;

  try {
    // 1. Prevent Self-Deletion
    if (id === req.context.userId) {
      res.status(403).json({ error: 'You cannot delete your own account' });
      return;
    }

    // Security Check: Admins cannot delete other admins unless they are Super Admins
    if (req.context.role === 'admin') {
      const [target] = await dbClient.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, id));
      if (target && target.role === 'admin' && id !== req.context.userId) {
        const isSuperAdmin = req.context.permissions?.includes('admin:super');
        if (!isSuperAdmin) {
          res.status(403).json({ error: 'Admins cannot delete other administrators' });
          return;
        }
      }
    }
    // Soft Delete: Just update status to 'inactive'
    const [deletedUser] = await dbClient
      .update(schema.users)
      .set({ status: 'inactive' })
      .where(eq(schema.users.id, id))
      .returning();

    if (!deletedUser) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Audit Log
    void AuditService.log(req, 'DELETE', 'USER', id, {
      action: 'SOFT_DELETE'
    });

    res.json({ success: true, message: 'User deactivated successfully' });
  } catch (error) {
    console.error('Delete User Error:', error);
    res.status(500).json({ error: 'Failed to delete user' });
  }
};

/**
 * Update Own Profile (Name, Photo)
 */
export const updateProfile = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const userId = req.context.userId;

  const { fullName, userPhotoUrl } = req.body;

  try {
    const [updated] = await dbClient
      .update(schema.users)
      .set({ fullName, userPhotoUrl })
      .where(eq(schema.users.id, userId))
      .returning();

    // Audit Log
    void AuditService.log(req, 'UPDATE_PROFILE', 'USER', userId, {
      fullName: fullName
    });

    res.json(updated);
  } catch (error) {
    console.error('Update Profile Error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
};

/**
 * Change Own Password
 */
export const changePassword = async (req: Request, res: Response) => {
  const { dbClient } = req.globalContext;
  const userId = req.context.userId;
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword || newPassword.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters and current password is required' });
    return;
  }

  try {
    // 1. Fetch current credential
    const [credential] = await dbClient
      .select({ passwordHash: schema.userCredentials.passwordHash })
      .from(schema.userCredentials)
      .where(eq(schema.userCredentials.userId, userId))
      .limit(1);

    if (!credential) {
      res.status(404).json({ error: 'User credentials not found' });
      return;
    }

    // 2. Verify current password
    const isValid = await verify(credential.passwordHash, currentPassword);
    if (!isValid) {
      res.status(401).json({ error: 'Validation failed. Please try again.' });
      return;
    }

    // 3. Update with new password
    const newPasswordHash = await hash(newPassword);
    await dbClient
      .update(schema.userCredentials)
      .set({ passwordHash: newPasswordHash })
      .where(eq(schema.userCredentials.userId, userId));

    // Audit Log
    void AuditService.log(req, 'CHANGE_PASSWORD', 'USER', userId, {});

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    console.error('Change Password Error:', error);
    res.status(500).json({ error: 'Failed to update password' });
  }
};
