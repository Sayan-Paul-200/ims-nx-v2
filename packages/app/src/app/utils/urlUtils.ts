
export const getFileUrl = (path: string | null | undefined): string => {
    if (!path) return '';
    if (path.startsWith('http://') || path.startsWith('https://')) {
        return path;
    }
    // If it's a relative path (e.g. /api/v1/storage/file/...), prepend the API URL
    const apiUrl = import.meta.env.VITE_API_URL || '';
    // Remove trailing slash from API URL if present, and leading slash from path if present, to avoid double slashes?
    // Actually, VITE_API_URL usually doesn't have trailing slash.
    // Path usually starts with /.
    // Let's be safe.

    const baseUrl = apiUrl.replace(/\/$/, '');
    const cleanPath = path.startsWith('/') ? path : `/${path}`;

    return `${baseUrl}${cleanPath}`;
};
