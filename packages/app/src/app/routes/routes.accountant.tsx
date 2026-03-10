import { AppRoute } from "./utils";
import { lazy, Suspense } from "react";
import { SuspenseLoader } from "@components/loaders/SuspenseLoader";
import { AppLayout } from "@layouts/AppLayout";
// Import pages
const AccountantDashboard = lazy(() => import("../pages/accountant/AccountantDashboard"));
const SingleInvoicePage = lazy(() => import("@pages/accountant/SingleInvoicePage"));

export const accountantRoutes: AppRoute = {
    path: '/accountant',
    element: <AppLayout />,
    children: [
        {
            label: 'Invoices',
            path: 'invoices',
            icon: '/invoice.svg',
            element: (
                <Suspense fallback={<SuspenseLoader />}>
                    <AccountantDashboard />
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
                    <SingleInvoicePage />
                </Suspense>
            )
        },
    ]
}
