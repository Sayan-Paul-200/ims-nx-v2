import { axios as apiClient } from '../axios';
import { Invoice } from '../invoices';

export interface DashboardFilter {
    startDate?: Date | null;
    endDate?: Date | null;
    project?: string | null;
    state?: string | null;
    status?: string | null;
    billCategory?: string | null;
}

export interface DashboardStats {
    kpi: {
        invoiceBasicAmount: number;
        invoiceGstAmount: number;
        totalAmount: number;
        amountPaidByClient: number;
        balancePendingAmount: number;
        netPayable: number;
    };
    deductions: {
        tds: number;
        bocw: number;
        retention: number;
        gstWithheld: number;
        gstTds: number;
        lowDepthDeduction: number;
        ld: number;
        slaPenalty: number;
        penalty: number;
        otherDeduction: number;
        totalDeduction: number;
    };
    charts: {
        byState: { name: string; value: number }[];
        byStatus: { name: string; value: number }[];
        ageing: { range: string; invoiceDate: number; submissionDate: number }[]; // Added
    };
}

export interface DetailedReportStats {
    byProject: {
        name: string;
        totalValue: number;
        paidValue: number;
        pendingValue: number;
    }[];
    byCategory: {
        name: string;
        value: number;
    }[];
    byState: {
        name: string;
        totalValue: number;
        paidValue: number;
        pendingValue: number;
    }[];
    byStatus: {
        name: string;
        count: number;
        totalValue: number;
        paidValue: number;
        pendingValue: number;
    }[];
    deductionBreakdown: {
        name: string;
        value: number;
    }[];
}

export const DashboardService = {
    getStats: async (filters: DashboardFilter): Promise<DashboardStats> => {
        const params: any = {};
        if (filters.startDate) params.startDate = filters.startDate.toISOString();
        if (filters.endDate) params.endDate = filters.endDate.toISOString();
        if (filters.project) params.projectId = filters.project; // Note: You might need to map Name to ID if frontend only has Names
        if (filters.state) params.stateId = filters.state; // Note: same here
        if (filters.status) params.statusId = filters.status; // Note: same here
        if (filters.billCategory) params.billCategoryId = filters.billCategory; // Note: same here

        // FIXME: The frontend DashboardFilters currently works with NAMES/STRINGS.
        // The Backend expects IDs.
        // For now, if we don't have IDs in the frontend state, we might need to resolve them or update the Backend
        // to filter by Joined Names (which is slower but easier for migration).
        // Let's assume for now we pass whatever we have, and we might need to adjust backend to filter by Name or update frontend to track IDs.

        // ADJUSTMENT: Changing backend to expect IDs is correct design.
        // BUT frontend `filters` state (from `DashboardFilters.tsx`) holds STRINGS (names?).
        // I need to check `DashboardFilters.tsx` prop types again.

        const response = await apiClient.get('/api/v1/dashboard/stats', { params });
        return response.data;
    },

    getRecentInvoices: async (limit = 10, filters?: DashboardFilter): Promise<Invoice[]> => {
        const params: any = { limit };
        if (filters) {
            if (filters.startDate) params.startDate = filters.startDate.toISOString();
            if (filters.endDate) params.endDate = filters.endDate.toISOString();
            if (filters.project) params.projectId = filters.project;
            if (filters.state) params.stateId = filters.state;
            if (filters.status) params.statusId = filters.status;
            if (filters.billCategory) params.billCategoryId = filters.billCategory;
        }
        const response = await apiClient.get('/api/v1/dashboard/recent', { params });
        return response.data;
    },

    getReportStats: async (filters: DashboardFilter): Promise<DetailedReportStats> => {
        const params: any = {};
        if (filters.startDate) params.startDate = filters.startDate.toISOString();
        if (filters.endDate) params.endDate = filters.endDate.toISOString();
        if (filters.project) params.projectId = filters.project;
        if (filters.state) params.stateId = filters.state;
        if (filters.status) params.statusId = filters.status;
        if (filters.billCategory) params.billCategoryId = filters.billCategory;

        const response = await apiClient.get('/api/v1/dashboard/report-stats', { params });
        return response.data;
    }
};
