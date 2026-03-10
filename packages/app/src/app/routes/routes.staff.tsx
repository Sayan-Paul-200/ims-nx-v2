import { AppRoute } from "./utils";
import { lazy, Suspense } from "react";
import { SuspenseLoader } from "@components/loaders/SuspenseLoader";
import { AppLayout } from "@layouts/AppLayout";
// Import pages
const StaffDashboard = lazy(() => import('@pages/staff/StaffDashboard'));
const StaffInvoicesPage = lazy(() => import('@pages/staff/Invoices/StaffInvoicesPage'));
const StaffSingleInvoicePage = lazy(() => import('@pages/staff/Invoices/SingleInvoicePage'));

export const staffRoutes: AppRoute = {
    path: '/staff',
    element: <AppLayout />,
    children: [
        {
            label: 'Dashboard',
            path: 'dashboard',
            icon: '/dashboard.svg',
            element: (
                <Suspense fallback={<SuspenseLoader />}>
                    <StaffDashboard />
                </Suspense>
            )
        },
        {
            label: 'Invoices',
            path: 'invoices',
            icon: '/invoice.svg',
            element: (
                <Suspense fallback={<SuspenseLoader />}>
                    <StaffInvoicesPage />
                </Suspense>
            )
        },
        {
            path: 'invoice/:id',
            label: 'Invoice Details',
            hidden: true,
            icon: '/invoice.svg',
            element: (
                <Suspense fallback={<SuspenseLoader />}>
                    <StaffSingleInvoicePage />
                </Suspense>
            )
        },
    ]
}
