import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Box, Collapse, Group, ThemeIcon, Tooltip } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import { NavbarMenu } from '@routes/utils';
import classes from './LinksGroup.module.scss';

interface LinksGroupProps extends NavbarMenu {
  isCollapsed?: boolean;
}

export function LinksGroup({ icon: Icon, label, initiallyOpened, link, submenus, isCollapsed }: LinksGroupProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const hasSubmenus = !!submenus && Array.isArray(submenus);
  
  // Auto-expand if a submenu is currently active
  const isSubmenuActive = hasSubmenus && submenus.some(s => s.link === location.pathname);
  const [opened, setOpened] = useState(initiallyOpened || isSubmenuActive || false);

  useEffect(() => {
    if (isSubmenuActive) {
      setOpened(true);
    }
  }, [location.pathname, isSubmenuActive]);

  const handleMainLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    
    if (hasSubmenus) {
      setOpened((o) => !o);
    } else if (link) {
      navigate(link);
    }
  };

  const items = (hasSubmenus ? submenus : []).map((submenu) => (
    <a 
      className={classes.link} 
      // FIX: Add '#' manually for visual href, but submenu.link is now a clean path
      href={`#${submenu.link}`} 
      key={submenu.label}
      data-active={location.pathname === submenu.link || undefined}
      onClick={(e) => {
        e.preventDefault();
        navigate(submenu.link);
      }}
    >
      {submenu.label}
    </a>
  ));

  return (
    <>
      <Tooltip label={label} position="right" withArrow disabled={!isCollapsed}>
        <a 
          // FIX: Add '#' manually for visual href
          href={link ? `#${link}` : '#'} 
          className={classes.control} 
          onClick={handleMainLinkClick}
          data-active={location.pathname === link || undefined}
          style={{ justifyContent: isCollapsed ? 'center' : 'stretch' }}
        >
          <Group justify={isCollapsed ? 'center' : 'space-between'} gap={0} style={{ width: '100%' }}>
            <Box style={{ display: 'flex', alignItems: 'center' }}>
              <ThemeIcon variant="transparent" size={30} className={classes.icon}>
                {typeof Icon === 'string' ? (
                  <img 
                    src={Icon} 
                    alt="" 
                    style={{ 
                      width: 20, 
                      height: 20,
                      filter: location.pathname === link ? 'brightness(0) invert(1)' : 'none',
                      opacity: location.pathname === link ? 1 : 0.7
                    }} 
                  />
                ) : (
                  <Icon size={20} stroke={2} />
                )}
              </ThemeIcon>
              {!isCollapsed && <Box ml="xs" style={{ fontFamily: "'Outfit', sans-serif" }}>{label}</Box>}
            </Box>
            {hasSubmenus && !isCollapsed && (
              <IconChevronRight 
                className={classes.chevron} 
                stroke={2.5} 
                size={14} 
                style={{ transform: opened ? 'rotate(90deg)' : 'none' }} 
              />
            )}
          </Group>
        </a>
      </Tooltip>
      {hasSubmenus && !isCollapsed ? <Collapse in={opened}>{items}</Collapse> : null}
    </>
  );
}