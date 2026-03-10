import { AppRoute } from "./utils";
import { lazy, Suspense } from "react";
import { SuspenseLoader } from "@components/loaders/SuspenseLoader";
import { AppLayout } from "@layouts/AppLayout";
// Import pages (Reused from Admin)
const AdminDashboard = lazy(() => import('@pages/admin/AdminDashboard'));
const InvoicesPage = lazy(() => import('@pages/admin/Invoices/InvoicesPage'));
const SingleInvoicePage = lazy(() => import('@pages/admin/Invoices/SingleInvoicePage'));
const DeductionsPage = lazy(() => import('@pages/admin/Deductions/DeductionsPage'));

// Projects
const Projects = lazy(() => import('@pages/admin/Projects/Projects'));

// Commons (Master Data)
const States = lazy(() => import('@pages/admin/Commons/States'));
const ProjectModes = lazy(() => import('@pages/admin/Commons/ProjectModes'));
const BillCategories = lazy(() => import('@pages/admin/Commons/BillCategories'));
const Milestones = lazy(() => import('@pages/admin/Commons/Milestones'));
const Statuses = lazy(() => import('@pages/admin/Commons/Statuses'));
const GstPercentages = lazy(() => import('@pages/admin/Commons/GstPercentages'));

// Users
const Staffs = lazy(() => import('@pages/admin/Users/Staffs'));
const Accountants = lazy(() => import('@pages/admin/Users/Accountants'));
const ManageManagers = lazy(() => import('@pages/admin/Users/ManageManagers'));

export const managerRoutes: AppRoute = {
    path: '/manager',
    element: <AppLayout />,
    children: [
        {
            label: 'Dashboard',
            path: 'dashboard',
            icon: '/dashboard.svg',
            element: (
                <Suspense fallback={<SuspenseLoader />}>
                    <AdminDashboard />
                </Suspense>
            )
        },

        {
            label: 'Invoices',
            path: 'invoices',
            icon: '/invoice.svg',
            element: (
                <Suspense fallback={<SuspenseLoader />}>
                    <InvoicesPage />
                </Suspense>
            ),
        },
        {
            label: 'Invoice Details',
            path: 'invoices/:id',
            element: (
                <Suspense fallback={<SuspenseLoader />}>
                    <SingleInvoicePage />
                </Suspense>
            ),
            hidden: true
        },

        {
            label: 'Deductions',
            path: 'deductions',
            element: (
                <Suspense fallback={<SuspenseLoader />}>
                    <DeductionsPage />
                </Suspense>
            ),
            hidden: true
        },

        {
            label: 'Projects',
            path: 'projects',
            icon: '/project.svg',
            element: (
                <Suspense fallback={<SuspenseLoader />}>
                    <Projects />
                </Suspense>
            )
        },

        {
            label: 'Commons',
            icon: '/commons.svg',
            path: 'commons', // This is a virtual grouping path
            children: [
                {
                    label: 'States',
                    path: 'states',
                    element: (
                        <Suspense fallback={<SuspenseLoader />}>
                            <States />
                        </Suspense>
                    )
                },
                {
                    label: 'Modes of Project',
                    path: 'mode-of-project',
                    element: (
                        <Suspense fallback={<SuspenseLoader />}>
                            <ProjectModes />
                        </Suspense>
                    )
                },
                {
                    label: 'Bill Categories',
                    path: 'bill-categories',
                    element: (
                        <Suspense fallback={<SuspenseLoader />}>
                            <BillCategories />
                        </Suspense>
                    )
                },
                {
                    label: 'Milestones',
                    path: 'milestones',
                    element: (
                        <Suspense fallback={<SuspenseLoader />}>
                            <Milestones />
                        </Suspense>
                    )
                },
                {
                    label: 'Status',
                    path: 'status',
                    element: (
                        <Suspense fallback={<SuspenseLoader />}>
                            <Statuses />
                        </Suspense>
                    )
                },
                {
                    label: 'GST Percentages',
                    path: 'gst-percentages',
                    element: (
                        <Suspense fallback={<SuspenseLoader />}>
                            <GstPercentages />
                        </Suspense>
                    )
                },
            ]
        },

        // Manager cannot manage admins, but can view Staff/Accountants/Other Managers (Read Only)
        // Reusing Admin components which should respect read-only if role is manager?
        // Wait, Staffs/Accountants/ManageManagers components use MasterDataPage.
        // I need to ensure those components also respect 'readOnly' like I did for Commons.
        // I will add them to the route list now and verify/update them in the next step.
        {
            label: 'Users',
            icon: '/users.svg', // Need to import this
            path: 'users',
            children: [
                {
                    label: 'Staffs',
                    path: 'staffs',
                    element: (
                        <Suspense fallback={<SuspenseLoader />}>
                            <Staffs />
                        </Suspense>
                    )
                },
                {
                    label: 'Accountants',
                    path: 'accountants',
                    element: (
                        <Suspense fallback={<SuspenseLoader />}>
                            <Accountants />
                        </Suspense>
                    )
                },
                {
                    label: 'Managers',
                    path: 'manage-managers',
                    element: (
                        <Suspense fallback={<SuspenseLoader />}>
                            <ManageManagers />
                        </Suspense>
                    )
                },
            ]
        }

    ]
}
