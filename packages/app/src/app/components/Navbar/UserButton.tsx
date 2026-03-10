import { useNavigate } from 'react-router-dom';
import { Flex, Menu, Text, Tooltip, Avatar, Badge } from '@mantine/core';
import {  IconLogout2, IconSettings, IconUser } from '@tabler/icons-react';
import classes from './UserButton.module.scss';

import { useAppState } from '@lib/appState';
import { getFileUrl } from '../../utils/urlUtils';

const MAX_NAME_LENGTH = 25;

export function UserButton({ isCollapsed }: { isCollapsed?: boolean }) {
  const navigate = useNavigate();

  const appState = useAppState();

  const userContent = (
    <button className={classes.user} style={{ padding: isCollapsed ? '8px 0' : undefined, justifyContent: isCollapsed ? 'center' : 'flex-start' }}>
      <Flex gap={isCollapsed ? 0 : 10} justify={isCollapsed ? 'center' : 'flex-start'} style={{ width: '100%' }}>
        <Avatar
          src={getFileUrl(appState.profilePhotoUrl)}
          alt={appState.fullName}
          name={appState.fullName}
          radius="xl"
          size={isCollapsed ? 30 : 36}
          color="blue"
        >
          {(!appState.profilePhotoUrl && !appState.fullName) ? <IconUser size={20} /> : null}
        </Avatar>

        {!isCollapsed && (
          <div style={{ cursor: 'default', textAlign: 'left' }}>
            <Tooltip disabled={appState.fullName.length <= MAX_NAME_LENGTH} label={appState.fullName} position="bottom" withArrow>
              <Text size="sm" fw={500} lh={1.2}>
                {truncateText(appState.fullName, MAX_NAME_LENGTH)}
              </Text>
            </Tooltip>

            <Flex direction="column" gap={4} mt={4}>
              <Badge variant="light" color="blue" size="xs" radius="sm">{appState.role.toUpperCase()}</Badge>
              <Badge variant="light" color="grape" size="xs" radius="sm" style={{ textTransform: 'none' }}>
                {truncateText(appState.projectName || 'All Projects', 18)}
              </Badge>
            </Flex>
          </div>
        )}
      </Flex>
    </button>
  );

  return (
    <Menu shadow="md" width={200} trigger="click" position={isCollapsed ? 'right-end' : 'bottom'}>
      <Menu.Target>
        {isCollapsed ? (
          <Tooltip label={appState.fullName} position="right" withArrow>
            {userContent}
          </Tooltip>
        ) : userContent}
      </Menu.Target>

      <Menu.Dropdown>
        <Menu.Label>Application</Menu.Label>
        <Menu.Item
          leftSection={<IconSettings size={14} />}
          onClick={() => {
            navigate('/settings');
          }}
        >
          Settings
        </Menu.Item>
        {/* <Menu.Divider /> */}

        {/* <Menu.Label>Account</Menu.Label> */}
        {/* <Menu.Item
          leftSection={<IconCategory2 size={14} />}
          onClick={() => {
            navigate('/account-picker');
          }}
        >
          Account Picker
        </Menu.Item> */}
        <Menu.Item
          color="red"
          leftSection={<IconLogout2 size={14} />}
          onClick={() => {
            navigate('/logout');
          }}
        >
          Logout
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return text.slice(0, maxLength - 3) + '...';
}
