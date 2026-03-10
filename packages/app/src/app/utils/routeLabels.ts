import { adminRoutes } from '@routes/routes.admin';
import { staffRoutes } from '@routes/routes.staff';
import { accountantRoutes } from '@routes/routes.accountant';
import { normalizePath } from '@routes/utils';

/**
 * Builds a comprehensive mapping of URL paths to route labels.
 * This allows the AppLayout header to display proper page titles
 * instead of formatted URL segments.
 */
export function buildRouteLabelsMap(): Record<string, string> {
    const labelsMap: Record<string, string> = {};

    // Process all route configurations
    const allRoutes = [adminRoutes, staffRoutes, accountantRoutes];

    allRoutes.forEach((route) => {
        const basePath = normalizePath(route.path);

        // Process children routes
        route.children?.forEach((child) => {
            if (child.label) {
                const childPath = `${basePath}/${normalizePath(child.path)}`;
                labelsMap[childPath] = child.label;

                // Process nested children (e.g., Commons submenu items)
                child.children?.forEach((subChild) => {
                    if (subChild.label) {
                        const subChildPath = `${basePath}/${normalizePath(child.path)}/${normalizePath(subChild.path)}`;
                        labelsMap[subChildPath] = subChild.label;
                    }
                });
            }
        });
    });

    // Add special routes
    labelsMap['settings'] = 'Settings';

    return labelsMap;
}

// Pre-build the map for performance
export const ROUTE_LABELS = buildRouteLabelsMap();

/**
 * Gets the proper page title for a given pathname.
 * Falls back to formatting the last path segment if no label is found.
 */
export function getPageTitle(pathname: string): string {
    // Normalize the pathname (remove leading/trailing slashes, lowercase)
    const normalizedPath = normalizePath(pathname);

    // Try to find exact match in route labels
    if (ROUTE_LABELS[normalizedPath]) {
        return ROUTE_LABELS[normalizedPath];
    }

    // Try to match dynamic routes (e.g., /admin/invoices/:id)
    // Replace any UUID-like segment with :id for matching
    const pathWithPlaceholder = normalizedPath.replace(
        /\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i,
        '/:id'
    );

    if (ROUTE_LABELS[pathWithPlaceholder]) {
        return ROUTE_LABELS[pathWithPlaceholder];
    }

    // Fallback: format the last segment
    const segments = normalizedPath.split('/').filter(Boolean);
    if (segments.length > 0) {
        const lastSegment = segments[segments.length - 1];
        return lastSegment
            .split('-')
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    }

    return 'Dashboard';
}
