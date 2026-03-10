import { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ActionIcon, Group, ScrollArea, Image, Text, Stack, Tooltip, rem } from '@mantine/core';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { LinksGroup } from './LinksGroup';

// import { Logo } from './Logo';
import classes from './Navbar.module.scss';

import { generateNavbarMenu } from '@routes/utils';

import { adminRoutes } from '@routes/routes.admin';
import { staffRoutes } from '@routes/routes.staff';
import { accountantRoutes } from '@routes/routes.accountant';
import { managerRoutes } from '@routes/routes.manager';
import { tokenManager } from '@lib/axios';
import { useAppState } from '@lib/appState';
// import { ownerRoutes } from '@routes/routes.owner';
// import { tenantRoutes } from '@routes/routes.tenant';
// import { settingsRoutes } from '@routes/settings';

type NavbarProps = {
  footerElement: React.ReactNode;
  isCollapsed: boolean;
  onToggle: () => void;
};

export function Navbar({ footerElement, isCollapsed, onToggle }: NavbarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { permissions } = useAppState(); // Get permissions

  // FIX: If on settings page, show the menu corresponding to the user's role
  const role = tokenManager.getCurrentRole();
  const effectivePath = location.pathname.startsWith('/settings') ? `/${role}` : location.pathname;

  const navbarMenu = useMemo(
    () => generateNavbarMenu([
      role === 'manager' ? managerRoutes : adminRoutes,
      staffRoutes,
      accountantRoutes,
    ], effectivePath, permissions),
    [effectivePath, permissions, role],
  );

  // Return null if no menu items are available
  if (!navbarMenu || navbarMenu.length === 0) {
    return <div />;
  }

  const links = navbarMenu.map((item) => (
    <LinksGroup {...item} key={item.label} isCollapsed={isCollapsed} />
  ));

  return (
    <nav className={classes.navbar} style={{ width: isCollapsed ? '60px' : '240px', transition: 'width 200ms ease' }}>
      <div className={classes.header}>
        <Group wrap="nowrap" gap={isCollapsed ? 0 : 8} px={isCollapsed ? 'xs' : 'xs'} py="xs">
          <Group 
            wrap="nowrap" 
            gap={8} 
            onClick={() => {
              if (role === 'accountant') {
                navigate('/accountant/invoices');
              } else {
                navigate(`/${role}/dashboard`);
              }
            }}
            style={{ cursor: 'pointer', display: isCollapsed ? 'none' : 'flex', flex: 1, overflow: 'hidden' }}
          >
            <Image src="/logo.png" h={36} w="auto" fit="contain" />
            <Stack gap={0} style={{ overflow: 'hidden' }}>
              <Text size="sm" fw={700} lh={1.2} style={{ whiteSpace: 'nowrap', fontFamily: "'Outfit', sans-serif", color: '#1e293b' }}>Annu Projects Ltd.</Text>
              <Text size="xs" c="#64748b" lh={1.1} fz={9} fw={500}>v4.1.0</Text>
            </Stack>
          </Group>

          {isCollapsed && (
            <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
               <Image src="/logo.png" h={24} w="auto" fit="contain" onClick={() => {
                 if (role === 'accountant') {
                   navigate('/accountant/invoices');
                 } else {
                   navigate(`/${role}/dashboard`);
                 }
               }} style={{ cursor: 'pointer' }} />
            </div>
          )}
        </Group>

        {/* Floating Toggle Button */}
        <Tooltip label={isCollapsed ? 'Expand' : 'Collapse'} position="right" withArrow>
          <ActionIcon 
            onClick={onToggle} 
            variant="default" 
            size="sm" 
            className={classes.toggleButton}
            style={{ 
              position: 'absolute', 
              right: rem(-14), 
              top: rem(20), 
              zIndex: 100,
              borderRadius: '50%',
              boxShadow: 'var(--mantine-shadow-xs)',
              border: '1px solid light-dark(#e2e8f0, var(--mantine-color-dark-4))',
              backgroundColor: 'light-dark(#ffffff, var(--mantine-color-dark-8))'
            }}
          >
            {isCollapsed ? <IconChevronRight size={14} /> : <IconChevronLeft size={14} />}
          </ActionIcon>
        </Tooltip>
      </div>

      <ScrollArea className={classes.links}>
        <div className={classes.linksInner}>{links}</div>
      </ScrollArea>

      <div className={classes.footer}>{footerElement}</div>
    </nav>
  );
}
