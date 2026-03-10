import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export function TitleUpdater() {
    const location = useLocation();

    useEffect(() => {
        const path = location.pathname; // e.g. /admin/dashboard or /login
        const segments = path.split('/').filter(Boolean); // ['admin', 'dashboard']

        // Defaults
        let pageTitle = 'App';
        let roleDisplay = '';

        // 1. Determine Role Display from URL
        // Check if first segment is a known role
        const knownRoles = ['active', 'admin', 'staff', 'accountant'];

        // Check first segment
        if (segments.length > 0 && knownRoles.includes(segments[0])) {
            // Authenticated Route: /admin/..., /staff/...
            roleDisplay = segments[0].charAt(0).toUpperCase() + segments[0].slice(1);

            // Page is the last segment
            if (segments.length > 1) {
                const rawPage = segments[segments.length - 1];
                pageTitle = rawPage.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
            } else {
                pageTitle = 'Dashboard';
            }
        } else {
            // Public Route or Unknown: /login, /register, /home, /settings
            if (segments.length > 0) {
                const rawPage = segments[segments.length - 1];
                pageTitle = rawPage.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
            } else {
                pageTitle = 'Login';
                if (path === '/') pageTitle = 'Login';
            }
        }

        // 2. Construct Final Title
        // Pattern: IMS - {Role} {Page}

        let userFormat = 'IMS';
        if (roleDisplay) {
            userFormat += ` - ${roleDisplay} ${pageTitle}`;
        } else {
            userFormat += ` - ${pageTitle}`;
        }

        if (document.title !== userFormat) {
            document.title = userFormat;
            // console.log('Title Updated:', userFormat);
        }

    }, [location]);

    return null;
}
