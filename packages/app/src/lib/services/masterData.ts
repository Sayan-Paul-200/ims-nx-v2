import { axios as apiClient } from '../axios';

export interface Option {
    id: string;
    name?: string;
    label?: string; // gst-percentages uses label
    value?: number; // gst-percentages uses value
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key: string]: any;
}

// Simple in-memory cache
const cache: Record<string, Option[]> = {};

export const MasterDataService = {
    getProjects: async (): Promise<Option[]> => {
        if (cache['projects']) return cache['projects'];
        try {
            const response = await apiClient.get('/api/v1/projects');
            const data = response.data;
            const result = (Array.isArray(data) ? data : (data && Array.isArray(data.data) ? data.data : []));
            cache['projects'] = result;
            return result;
        } catch {
            return [];
        }
    },

    getStates: async (): Promise<Option[]> => {
        if (cache['states']) return cache['states'];
        try {
            const response = await apiClient.get('/api/v1/master-data/states');
            const result = response.data.data;
            cache['states'] = result;
            return result;
        } catch { return []; }
    },

    getStatuses: async (): Promise<Option[]> => {
        if (cache['statuses']) return cache['statuses'];
        try {
            const response = await apiClient.get('/api/v1/master-data/invoice-statuses');
            const result = response.data.data;
            cache['statuses'] = result;
            return result;
        } catch { return []; }
    },

    getBillCategories: async (): Promise<Option[]> => {
        if (cache['billCategories']) return cache['billCategories'];
        try {
            const response = await apiClient.get('/api/v1/master-data/bill-categories');
            const result = response.data.data;
            // Sort by Name Alphabetically
            if (Array.isArray(result)) {
                result.sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''));
            }
            cache['billCategories'] = result;
            return result;
        } catch { return []; }
    },

    // key added for Preloading
    prefetchAll: async () => {
        await Promise.all([
            MasterDataService.getProjects(),
            MasterDataService.getStates(),
            MasterDataService.getStatuses(),
            MasterDataService.getBillCategories()
        ]);
    },

    clearCache: () => {
        for (const key in cache) delete cache[key];
    }
};
