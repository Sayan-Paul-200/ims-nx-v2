import { Navigate } from "react-router-dom";
import { AppRoute } from "./utils";
import { lazy, Suspense } from "react";
import { SuspenseLoader } from "@components/loaders/SuspenseLoader";
import { AppLayout } from "@layouts/AppLayout"
const Login = lazy(() => import('@pages/default/Login'));
const ForgotPassword = lazy(() => import('@pages/default/ForgotPassword'));
const Logout = lazy(() => import('@pages/default/Logout'));
// const AccountPicker = lazy(() => import('@pages/default/AccountPicker'));
const NotFoundPage = lazy(() => import('@pages/default/NotFoundPage'));
const SettingsPage = lazy(() => import('@pages/default/SettingsPage'));


export const defaultRoutes: AppRoute[] = [
    {
        path: '/',
        element: <Navigate to='/login' />,
    },
    {
        path: '/login',
        element: (
            <Suspense fallback={<SuspenseLoader />}>
                <Login />
            </Suspense>
        )
    },
    {
        path: '/forgot-password',
        element: (
            <Suspense fallback={<SuspenseLoader />}>
                <ForgotPassword />
            </Suspense>
        )
    },
    {
        path: '/logout',
        element: (
            <Suspense fallback={<SuspenseLoader />}>
                <Logout />
            </Suspense>
        )
    },
    {
        path: '/',
        element: <AppLayout />,
        children: [
            {
                path: 'settings',
                label: 'Settings',
                element: (
                    <Suspense fallback={<SuspenseLoader />}>
                        <SettingsPage />
                    </Suspense>
                )
            }
        ]
    },

    {
        path: '*',
        element: (
            <Suspense fallback={<SuspenseLoader />}>
                <NotFoundPage />
            </Suspense>
        )
    },
]
