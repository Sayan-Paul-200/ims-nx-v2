import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TextInput, Button, Title, Anchor } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconMail } from '@tabler/icons-react';

import classes from './ForgotPassword.module.scss';


const ForgotPassword = () => {
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSendLink = async () => {
        if (!email) {
            notifications.show({ title: 'Validation Error', message: 'Please enter your email', color: 'red' });
            return;
        }

        setIsSubmitting(true);
        try {
            // Using standard fetch or axios if configured globally.
            // The file has imports cleaned up, axios was removed.
            // But we likely want to use the global axios instance if available, or just fetch.
            // The previous code had `import { axios } from '@lib/axios';` but I removed it.
            // I should re-add it or use fetch. Using fetch for simplicity since axios was unused before.
            // Wait, I should import axios from lib to use interceptors if any.
            // But re-adding import in this chunk is hard. I'll use fetch relative path.
            // Or better, re-add axios import in a separate step?
            // Actually, I can use fetch('/api/v1/...') or just '/iam/v1/...'.
            // The backend is likely proxied in dev or same origin.

            const response = await fetch('/iam/v1/forgot-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to send reset link');
            }

            notifications.show({
                title: 'Link Sent',
                message: data.message || 'If an account exists, you will receive a reset link.',
                color: 'green',
                autoClose: 5000
            });

        } catch (error: any) {
            notifications.show({
                title: 'Error',
                message: error.message || 'Something went wrong. Please try again.',
                color: 'red'
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className={classes.wrapper}>
            <div className={classes.glassCard}>
                {/* Left Side - Dashboard Image */}
                <div className={classes.dashboardSide}>
                    <img src="/image.png" alt="Dashboard Preview" className={classes.dashboardImage} />
                </div>

                {/* Right Side - Forgot Password Form */}
                <div className={classes.loginSide}>
                    {/* Brand Title - Moved inside Login Side */}
                    <div className={classes.brandTitle}>
                        <img src="/logo.png" alt="Logo" className={classes.logo} />
                        <span className={classes.brandText}>Invoice Management System</span>
                    </div>

                    <div className={classes.header}>
                        <Title order={1}>Reset Password</Title>
                        <p>Enter your email to receive a password reset link</p>
                    </div>

                    <div className={classes.form}>
                        <TextInput
                            label="Email Address"
                            placeholder="hello@example.com"
                            size="md"
                            leftSection={<IconMail size={16} />}
                            value={email}
                            onChange={(e) => setEmail(e.currentTarget.value)}
                            disabled={isSubmitting}
                        />

                        <Button
                            fullWidth
                            size="lg"
                            className={classes.submitButton}
                            onClick={handleSendLink}
                            loading={isSubmitting}
                        >
                            Send Reset Link
                        </Button>

                        <div className={classes.footerLinks}>
                            Remember your password? <Anchor href="#" onClick={(e) => { e.preventDefault(); navigate('/login'); }}>Back to Login</Anchor>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ForgotPassword;
