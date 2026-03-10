import { Outlet } from 'react-router-dom';
import { TitleUpdater } from '../components/TitleUpdater';

export function RootLayout() {
    return (
        <>
            <TitleUpdater />
            <Outlet />
        </>
    );
}
