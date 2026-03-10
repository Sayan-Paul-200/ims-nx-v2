import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { axios } from '@lib/axios'; // Adjust import based on your axios location
import { sortStatuses } from '@lib/constants'; // Adjust import
import { LoadingOverlay, Button } from '@mantine/core';

// Types
export interface Option {
    label: string;
    value: string;
    [key: string]: any;
}

interface MasterDataContextType {
    projects: Option[];
    states: Option[];
    statuses: Option[];
    billCategories: Option[];
    milestones: Option[];
    gstPercentages: Option[];
    projectModes: Option[];
    loading: boolean;
    refresh: () => Promise<void>;
}

const MasterDataContext = createContext<MasterDataContextType | undefined>(undefined);

export const MasterDataProvider = ({ children }: { children: ReactNode }) => {
    const [data, setData] = useState<{
        projects: Option[];
        states: Option[];
        statuses: Option[];
        billCategories: Option[];
        milestones: Option[];
        gstPercentages: Option[];
        projectModes: Option[];
    }>({
        projects: [],
        states: [],
        statuses: [],
        billCategories: [],
        milestones: [],
        gstPercentages: [],
        projectModes: [],
    });

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState<string | null>(null);

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const [projRes, stateRes, catRes, mileRes, statRes, gstRes, modeRes] = await Promise.all([
                axios.get('/api/v1/projects'),
                axios.get('/api/v1/master-data/states'),
                axios.get('/api/v1/master-data/bill-categories'),
                axios.get('/api/v1/master-data/milestones'),
                axios.get('/api/v1/master-data/invoice-statuses'),
                axios.get('/api/v1/master-data/gst-percentages'),
                axios.get('/api/v1/master-data/project-modes'),
            ]);

            const projects = projRes.data.data.map((p: any) => ({
                label: p.name,
                value: p.id,
                modeId: p.modeOfProjectId,
                stateIds: p.stateIds,
                billCategoryIds: p.billCategoryIds,
                milestoneIds: p.milestoneIds,
            }));

            const states = stateRes.data.data
                .map((s: any) => ({ label: s.name, value: s.id }))
                .sort((a: any, b: any) => a.label.localeCompare(b.label));

            const billCategories = catRes.data.data
                .map((c: any) => ({ label: c.name, value: c.id }))
                .sort((a: any, b: any) => a.label.localeCompare(b.label));

            const milestones = mileRes.data.data
                .map((m: any) => ({ label: m.name, value: m.id }));

            const statuses = sortStatuses(statRes.data.data.map((s: any) => ({ label: s.name, value: s.id })));

            const gstPercentages = gstRes.data.data
                .map((g: any) => ({ label: `${g.value}%`, value: g.id, raw: g.value }));

            const projectModes = modeRes?.data?.data
                ? modeRes.data.data.map((m: any) => ({ label: m.name, value: m.id }))
                : [];

            setData({
                projects,
                states,
                statuses,
                billCategories,
                milestones,
                gstPercentages,
                projectModes,
            });
        } catch (error: any) {
            // Ignore cancelled errors (happens on strict mode re-mounts or navigation)
            if (error.code === 'ERR_CANCELED' || error.name === 'CanceledError') {
                return;
            }
            console.error("Failed to load master data:", error);
            setError("Failed to load necessary data. Please check your connection and try again.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    if (loading) {
        return (
            <div style={{ height: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                <LoadingOverlay visible={true} zIndex={1000} overlayProps={{ radius: "sm", blur: 2 }} loaderProps={{ type: 'bars' }} />
            </div>
        );
    }

    if (error) {
        return (
            <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: '1rem' }}>
                <div style={{ color: 'red', fontWeight: 500 }}>{error}</div>
                <Button onClick={fetchData} variant="outline" color="red">Retry</Button>
            </div>
        );
    }

    return (
        <MasterDataContext.Provider value={{ ...data, loading, refresh: fetchData }}>
            {children}
        </MasterDataContext.Provider>
    );
};

export const useMasterData = () => {
    const context = useContext(MasterDataContext);
    if (context === undefined) {
        throw new Error('useMasterData must be used within a MasterDataProvider');
    }
    return context;
};
