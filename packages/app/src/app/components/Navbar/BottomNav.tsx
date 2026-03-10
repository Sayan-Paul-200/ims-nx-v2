
import { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Paper, Group, Text, ThemeIcon, Menu, rem, UnstyledButton } from '@mantine/core';
import { generateNavbarMenu } from '@routes/utils';
import { adminRoutes } from '@routes/routes.admin';
import { staffRoutes } from '@routes/routes.staff';
import { accountantRoutes } from '@routes/routes.accountant';
import { managerRoutes } from '@routes/routes.manager';
import { tokenManager } from '@lib/axios';
import { useAppState } from '@lib/appState';

export function BottomNav() {
    const location = useLocation();
    const navigate = useNavigate();
    const { permissions } = useAppState();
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

    if (!navbarMenu || navbarMenu.length === 0) return null;

    return (
        <Paper
            pos="fixed"
            bottom={0}
            left={0}
            right={0}
            h={65} // Reduced height from 80
            p={4} // Reduced padding from xs
            shadow="xl"
            style={{ zIndex: 1000, borderTop: '1px solid var(--mantine-color-gray-3)' }}
            hiddenFrom="sm"
        >
            <Group justify="space-between" align="center" h="100%" wrap="nowrap" gap={0}>
                {navbarMenu.map((item) => {
                    const submenus = item.submenus;
                    const hasSubmenus = !!submenus && submenus.length > 0;
                    const isActive = (!!item.link && location.pathname.includes(item.link)) || (hasSubmenus && submenus.some(s => location.pathname === s.link));
                    const color = isActive ? 'blue' : 'gray';

                    if (hasSubmenus && submenus) {
                        return (
                            <Menu key={item.label} position="top" withArrow withinPortal>
                                <Menu.Target>
                                    <UnstyledButton style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 50, flex: 1 }}>
                                        <ThemeIcon variant={isActive ? 'light' : 'subtle'} color={color} size="md" radius="md">
                                            {typeof item.icon === 'string' ? (
                                                <img 
                                                    src={item.icon} 
                                                    alt="" 
                                                    style={{ 
                                                        width: rem(18), 
                                                        height: rem(18),
                                                        filter: isActive ? 'brightness(0) invert(37%) sepia(93%) saturate(1352%) hue-rotate(185deg) brightness(90%) contrast(101%)' : 'none'
                                                    }} 
                                                />
                                            ) : (
                                                <item.icon style={{ width: rem(18), height: rem(18) }} />
                                            )}
                                        </ThemeIcon>
                                        <Text size="xs" mt={2} fw={500} c={isActive ? 'blue' : 'dimmed'} truncate w="100%" ta="center" style={{ fontSize: '0.60rem', lineHeight: 1.1 }}>
                                            {item.label}
                                        </Text>
                                    </UnstyledButton>
                                </Menu.Target>
                                <Menu.Dropdown>
                                    {submenus.map((sub) => (
                                        <Menu.Item
                                            key={sub.link}
                                            onClick={() => navigate(sub.link)}
                                            data-active={location.pathname === sub.link || undefined}
                                            color={location.pathname === sub.link ? 'blue' : undefined}
                                        >
                                            {sub.label}
                                        </Menu.Item>
                                    ))}
                                </Menu.Dropdown>
                            </Menu>
                        );
                    }

                    return (
                        <UnstyledButton
                            key={item.label}
                            onClick={() => navigate(item.link || '#')}
                            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 50, flex: 1 }}
                        >
                            <ThemeIcon variant={isActive ? 'light' : 'subtle'} color={color} size="md" radius="md">
                                {typeof item.icon === 'string' ? (
                                    <img 
                                        src={item.icon} 
                                        alt="" 
                                        style={{ 
                                            width: rem(18), 
                                            height: rem(18),
                                            filter: isActive ? 'brightness(0) invert(37%) sepia(93%) saturate(1352%) hue-rotate(185deg) brightness(90%) contrast(101%)' : 'none'
                                        }} 
                                    />
                                ) : (
                                    <item.icon style={{ width: rem(18), height: rem(18) }} />
                                )}
                            </ThemeIcon>
                            <Text size="xs" mt={2} fw={500} c={isActive ? 'blue' : 'dimmed'} truncate w="100%" ta="center" style={{ fontSize: '0.60rem', lineHeight: 1.1 }}>
                                {item.label}
                            </Text>
                        </UnstyledButton>
                    );
                })}
            </Group>
        </Paper>
    );
}
