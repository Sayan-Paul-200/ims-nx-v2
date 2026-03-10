import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AppShell,
  Group,
  Title,
  ActionIcon,
  Avatar,
  Menu,
  rem,
  Paper,
  ThemeIcon,
  LoadingOverlay,
  Box
} from '@mantine/core';
import { IconLogout, IconLayoutDashboard, IconUser, IconSettings } from '@tabler/icons-react';

import { Navbar } from '@components/Navbar/Navbar';
import { BottomNav } from '@components/Navbar/BottomNav';
import { UserButton } from '@components/Navbar/UserButton';
import { useAppState } from '@lib/appState';
import { getPageTitle } from '../utils/routeLabels';
import { getFileUrl } from '../utils/urlUtils';
import { MasterDataProvider } from '../context/MasterDataContext';

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('sidebar-collapsed');
    if (saved === 'true') setCollapsed(true);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('sidebar-collapsed', String(next));
      return next;
    });
  };

  const sidebarWidth = collapsed ? '60px' : '240px';

  // --- Dark Mode Logic Removed (Enforcing Light Mode) ---


  // --- User State ---
  const appState = useAppState();

  // --- Dynamic Page Title Logic ---
  const pageTitle = getPageTitle(location.pathname);

  // --- Logout Logic ---
  const handleLogout = () => {
    navigate('/logout');
  };

  useEffect(() => {
    const path = location.pathname;
    const roleFromPath = path.split('/')[1];
    const validRoles = ['admin', 'staff', 'accountant', 'manager', 'other'];
    const storedRole = appState.role; // Use reactive state
    const hasActiveSession = localStorage.getItem('has_active_session');

    // 0. Session Restoration Handling
    // If we have a session hint but role is 'other', we are likely restoring the session in a new tab.
    // Wait for it (do nothing/return).
    if (hasActiveSession && storedRole === 'other') {
      return;
    }

    // 1. Role Verification
    if (validRoles.includes(roleFromPath)) {
      // If not logged in (no hint, or explicit logout cleared it), and role is wrong/missing
      if (!hasActiveSession && storedRole === 'other') {
        navigate('/login', { replace: true });
        return;
      }

      // Special Case: Manager can access Admin routes
      if (roleFromPath === 'admin' && storedRole === 'manager') {
        // Allowed
      }
      // If logged in (role updated), check match
      else if (storedRole !== 'other' && storedRole !== roleFromPath) {
        navigate('/not-found', { replace: true });
        return;
      }
    }

    // 2. Root Access Redirect (e.g. /accountant -> /accountant/dashboard)
    const pathSegments = path.split('/').filter(Boolean);
    if (pathSegments.length === 1 && validRoles.includes(pathSegments[0])) {
      navigate(`/${pathSegments[0]}/dashboard`, { replace: true });
    }
  }, [location, navigate, appState.role]);

  // If restoring session, show nothing or loader to prevent flash
  if (localStorage.getItem('has_active_session') && appState.role === 'other') {
    return <LoadingOverlay visible={true} />;
  }

  return (
    <MasterDataProvider>
      <AppShell>
        <AppShell.Navbar w={sidebarWidth} visibleFrom="sm" style={{ transition: 'width 200ms ease' }}>
          <Navbar 
            footerElement={<UserButton isCollapsed={collapsed} />} 
            isCollapsed={collapsed}
            onToggle={toggleCollapsed}
          />
        </AppShell.Navbar>

        {/* Added bg prop here to give contrast to the white paper header */}
        <AppShell.Main pl={{ base: 0, sm: sidebarWidth }} bg="gray.0" pb={{ base: 80, sm: 0 }} style={{ transition: 'padding-left 200ms ease' }}>
          <Box p="md">

            {/* --- MODIFIED: Header Section --- */}
            <Paper
              shadow="xs"
              radius="md"
              p="md"
              mb="lg"
              bg="white" // Explicit white background in light mode
            >
              <Group justify="space-between" align="center">

                {/* Left side: Icon + Title */}
                <Group gap="sm" wrap="nowrap" style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                  <ThemeIcon variant="light" size="lg" radius="md" color="blue" style={{ flexShrink: 0 }}>
                    <IconLayoutDashboard style={{ width: rem(20), height: rem(20) }} />
                  </ThemeIcon>
                  <Title order={3} size="h4" lineClamp={1} title={pageTitle} style={{ fontFamily: 'Inter' }}>{pageTitle}</Title>
                </Group>

                {/* Right side: Actions */}
                <Group gap="sm">
                  {/* Header Actions Portal Target */}
                  <div id="header-actions"></div>

                  {/* Settings Icon */}
                  <ActionIcon
                    onClick={() => navigate('/settings')}
                    variant="subtle"
                    color="gray"
                    size="lg"
                    aria-label="Settings"
                  >
                    <IconSettings style={{ width: rem(20), height: rem(20) }} stroke={1.5} />
                  </ActionIcon>

                  {/* Avatar & Logout Menu */}
                  <Menu shadow="md" width={200} position="bottom-end">
                    <Menu.Target>
                      <Avatar
                        radius="xl"
                        color="blue"
                        variant="filled"
                        src={getFileUrl(appState.profilePhotoUrl)}
                        alt={appState.fullName}
                        name={appState.fullName} // Mantine Avatar uses name for initials
                        style={{ cursor: 'pointer' }}
                      >
                        {/* Fallback initials if no image and no name prop handled by Mantine automatically, but we can be explicit */}
                        {(!appState.profilePhotoUrl && !appState.fullName) ? <IconUser size={20} /> : null}
                      </Avatar>
                    </Menu.Target>

                    <Menu.Dropdown>
                      <Menu.Label>User Menu</Menu.Label>
                      <Menu.Item
                        color="red"
                        leftSection={<IconLogout style={{ width: rem(14), height: rem(14) }} />}
                        onClick={handleLogout}
                      >
                        Logout
                      </Menu.Item>
                    </Menu.Dropdown>
                  </Menu>
                </Group>
              </Group>
            </Paper>
            {/* --- End Header Section --- */}

            <Outlet />
          </Box>
        </AppShell.Main>
        <BottomNav />
      </AppShell>
    </MasterDataProvider>
  );
}
