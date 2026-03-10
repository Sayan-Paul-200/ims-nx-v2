import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { v7 as uuidv7 } from 'uuid';
import { schema } from '@invoice-management-system/db';
import { sendEmail } from '../../utils/email';
import { AuditService } from '../../services/audit.service';

const router = Router({ mergeParams: true });

const ForgotPasswordValidator = z.object({
    email: z.email('Invalid email address'),
});

// POST /iam/v1/forgot-password
router.post('/forgot-password', async (req, res): Promise<void> => {
    const { dbClient } = req.globalContext;

    const validated = ForgotPasswordValidator.safeParse(req.body);
    if (!validated.success) {
        res.status(400).json({ error: validated.error.issues[0].message });
        return;
    }

    const { email } = validated.data;

    try {
        // 1. Find User
        const user = await dbClient.query.userEmails.findFirst({
            where: eq(schema.userEmails.email, email),
            with: {
                user: true
            }
        });

        if (!user) {
            // User requested: "if not exists show error"
            res.status(404).json({ error: 'User with this email does not exist.' });
            return;
        }

        // 2. Generate Token
        const token = uuidv7();
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

        // 3. Save to DB
        await dbClient.insert(schema.passwordResetTokens).values({
            userId: user.userId,
            token: token,
            expiresAt: expiresAt,
        });

        // 4. Send Email
        // Construct Link: assumes frontend is hosting the HTML we made, or a frontend route handles it?
        // User made `packages/backend/src/assets/reset-password.html`.
        // Usually backend assets aren't directly valid URLs unless served statically.
        // Assuming we serve it via a route or it's a frontend route.
        // Given the HTML file was created in backend assets, maybe we serve it?
        // OR we link to specific frontend route `/reset-password?token=...`
        // Let's assume frontend route `/reset-password` handles it, or check `routes.default.tsx`.
        // Actually, user asked "make a beautiful html page in the backend...".
        // This implies backend might serve it.
        // Let's assume a generic link for now or `req.protocol + '://' + req.get('host') + '/reset-password?token=' + token`
        // But standard is frontend URL. I will use a placeholder or try to infer.
        // Frontend `routes.default.tsx` doesn't have it yet.
        // I'll make the link point to `/reset-password?token=${token}` relative to origin.
        // Since this is an email, it needs Absolute URL.
        // I'll use `process.env.APP_URL` or fallback.

        const appUrl = process.env.APP_URL || 'http://localhost:4200'; // Default dev URL
        const resetLink = `${appUrl}/iam/v1/reset-password-page?token=${token}`; // If backend serves it?
        // User created `packages/backend/src/assets/reset-password.html`.
        // So likely backend should serve this HTML when user clicks link.
        // So link should be backend URL.

        // Changing Reset Link to point to a new Backend GET route that serves the HTML.

        await sendEmail(email, 'Reset Your Password', 'resetPassword', {
            recipientName: user.user.fullName || 'User',
            resetLink: resetLink
        });

        // Audit Log
        void AuditService.log({ ...req, user: { id: user.userId, email } } as any, 'FORGOT_PASSWORD_REQUEST', 'USER', user.userId, { email });

        res.json({ message: 'Password reset link sent to your email.' });

    } catch (error) {
        console.error('Forgot Password Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /iam/v1/reset-password-page
// Serves the static HTML file
import { join } from 'path';
import { readFileSync } from 'fs';

router.get('/reset-password-page', async (req, res) => {
    const { token } = req.query;
    const { dbClient } = req.globalContext;

    if (!token || typeof token !== 'string') {
        res.status(400).send('Invalid request: Token is missing.');
        return;
    }

    try {
        const tokenRecord = await dbClient.query.passwordResetTokens.findFirst({
            where: eq(schema.passwordResetTokens.token, token)
        });

        if (!tokenRecord) {
            res.status(404).send('Invalid or expired link.');
            return;
        }

        if (new Date() > tokenRecord.expiresAt) {
            res.status(410).send('This password reset link has expired.');
            return;
        }

        if (tokenRecord.usedAt) {
            res.status(410).send('This password reset link has already been used.');
            return;
        }

        const filePath = join(__dirname, '../../assets/reset-password.html');
        // We could inject the token into the HTML here if we wanted,
        // but the client-side JS also extracts it from the URL, which is fine.
        const html = readFileSync(filePath, 'utf-8');
        res.header('Content-Type', 'text/html');
        res.send(html);

    } catch (error) {
        console.error('Error serving reset page:', error);
        res.status(500).send('Internal Server Error');
    }
});

// POST /iam/v1/reset-password (Handle the actual reset from the HTML form)
router.post('/reset-password', async (req, res): Promise<void> => {
    const { dbClient } = req.globalContext;
    const { token, password } = req.body;

    if (!token || !password) {
        res.status(400).json({ error: 'Token and password are required' });
        return;
    }

    try {
        // 1. Verify Token
        const tokenRecord = await dbClient.query.passwordResetTokens.findFirst({
            where: eq(schema.passwordResetTokens.token, token)
        });

        if (!tokenRecord) {
            res.status(400).json({ error: 'Invalid or expired token' });
            return;
        }

        if (new Date() > tokenRecord.expiresAt) {
            res.status(400).json({ error: 'Token has expired' });
            return;
        }

        if (tokenRecord.usedAt) {
            res.status(400).json({ error: 'Token has already been used' });
            return;
        }

        // 2. Update Password
        const { hash } = await import('argon2');
        const hashedPassword = await hash(password);

        await dbClient.update(schema.userCredentials)
            .set({ passwordHash: hashedPassword, lastUpdatedAt: new Date() })
            .where(eq(schema.userCredentials.userId, tokenRecord.userId));

        // 3. Mark Token Used
        await dbClient.update(schema.passwordResetTokens)
            .set({ usedAt: new Date() })
            .where(eq(schema.passwordResetTokens.id, tokenRecord.id));

        res.json({ message: 'Password updated successfully' });

        // Audit Log
        void AuditService.log({ ...req, user: { id: tokenRecord.userId } } as any, 'PASSWORD_RESET_SUCCESS', 'USER', tokenRecord.userId, {});

    } catch (error) {
        console.error('Reset Password Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export { router as resetPasswordRouter };
