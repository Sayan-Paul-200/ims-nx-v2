import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { TextInput, PasswordInput, Button, Title, Anchor, Group } from '@mantine/core'; // Removed Checkbox, Tooltip
import { notifications } from '@mantine/notifications';
// Removed DotLottieReact import

import { axios, tokenManager } from '@lib/axios';
import { appStateManager } from '@lib/appState';
import { MasterDataService } from '@lib/services/masterData';
import classes from './Login.module.scss';

const Login = () => {
  const emailInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const [isSubmitting, setIsSubmitting] = useState(true);

  // --- Auto-Redirect Logic ---
  const redirectUser = () => {
    const role = appStateManager.getState().role;

    if (role === 'admin') navigate('/admin/dashboard');
    else if (role === 'staff') navigate('/staff/dashboard');
    else if (role === 'accountant') navigate('/accountant/invoices');
    else if (role === 'manager') navigate('/manager/dashboard');
    else {
      notifications.show({ title: 'Access Denied', message: `No dashboard for role: ${role}`, color: 'red' });
      navigate('/not-found');
    }
  };

  useEffect(() => {
    const checkSession = async () => {
      // --- FIX 3: Check hint first ---
      // If we don't have the "has_active_session" flag, we assume the user is
      // not logged in and skip the network request entirely.
      const hasSessionHint = localStorage.getItem('has_active_session');

      if (!hasSessionHint) {
        setIsSubmitting(false); // Show login form immediately
        return;
      }

      try {
        await tokenManager.retrieveCurrentToken();
        // Preload Master Data before redirecting
        await MasterDataService.prefetchAll();
        redirectUser();
      } catch {
        setIsSubmitting(false);
      }
    };
    checkSession();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [emailCredentials, setEmailCredentials] = useState({
    email: '',
    password: '',
    rememberMe: false,
  });

  const handleEmailInputChange = (field: 'email' | 'password') => (e: React.ChangeEvent<HTMLInputElement>) => {
    setEmailCredentials({ ...emailCredentials, [field]: e.target.value });
  };

  // Removed handleEmailRememberMeChange


  const handleEmailLogin = async () => {
    if (emailCredentials.email === '' || emailCredentials.password === '' || isSubmitting) return;

    setIsSubmitting(true);

    try {
      // 1. Login (Backend sets HttpOnly Cookie)
      const response = await axios.post<any>('/iam/v1/authenticate/email', {
        email: emailCredentials.email,
        password: emailCredentials.password,
        rememberMe: emailCredentials.rememberMe,
      });

      const { refreshToken } = response.data;

      // 2. Refresh Token (Explicitly pass token to bypass cookie issues)
      await tokenManager.refreshAccessToken(refreshToken);

      // 3. Preload & Redirect
      await MasterDataService.prefetchAll();

      // --- FIX: Sync Project Name from Master Data ---
      const currentState = appStateManager.getState();
      if (currentState.projectId) {
        const projects = await MasterDataService.getProjects();
        const project = projects.find(p => p.id === currentState.projectId);
        if (project) {
          appStateManager.setState({ projectName: project.name || project.label || 'Unknown Project' });
        }
      }

      notifications.show({ title: 'Welcome!', message: 'Logged in successfully', color: 'green' });
      redirectUser();

    } catch {
      notifications.show({ title: 'Login Failed', message: 'Invalid email or password', color: 'red' });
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

        {/* Right Side - Login Form */}
        <div className={classes.loginSide}>
          {/* Brand Title - Moved inside Login Side */}
          <div className={classes.brandTitle}>
            <img src="/logo.png" alt="Logo" className={classes.logo} />
            <span className={classes.brandText}>Invoice Management System</span>
          </div>

          <div className={classes.header}>
            <Title order={1}>Welcome back</Title>
            <p>Enter your credentials to access your account</p>
          </div>

          <div className={classes.form}>
            <TextInput
              label="Email Address"
              placeholder="name@company.com"
              size="md"
              ref={emailInputRef}
              value={emailCredentials.email}
              onChange={handleEmailInputChange('email')}
              disabled={isSubmitting}
            />

            <PasswordInput
              label="Password"
              placeholder="••••••"
              size="md"
              value={emailCredentials.password}
              onChange={handleEmailInputChange('password')}
              disabled={isSubmitting}
            />

            <Group justify="space-between" mt={-8}>
              <div />
              <Anchor component="button" size="sm" className={classes.forgotPass} onClick={() => navigate('/forgot-password')}>
                Forgot password?
              </Anchor>
            </Group>

            <Button
              fullWidth
              size="lg"
              className={classes.submitButton}
              onClick={handleEmailLogin}
              disabled={isSubmitting}
              loading={isSubmitting}
            >
              Sign In
            </Button>

            <div className={classes.footerLinks}>
              Don't have an account? <Anchor href="#" onClick={(e) => e.preventDefault()}>Contact Administrator</Anchor>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Login;
