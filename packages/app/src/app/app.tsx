import './app.module.scss';
import { RouterProvider } from 'react-router-dom';
import { createTheme, MantineProvider, Loader } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { useState, useEffect } from 'react';
import { tokenManager } from '@lib/axios';
// import { MasterDataProvider } from './context/MasterDataContext';

import { appRouter } from './routes';

import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import '@mantine/charts/styles.css';
import '@mantine/dates/styles.css';

const theme = createTheme({
  fontFamily: 'Inter, sans-serif',
  headings: { fontFamily: 'Inter, sans-serif' },
});

export function App() {
  const [isRestoringSession, setIsRestoringSession] = useState(
    !!localStorage.getItem('has_active_session')
  );

  useEffect(() => {
    // Attempt to restore session if hint exists
    if (isRestoringSession) {
      tokenManager.retrieveCurrentToken()
        .catch(() => {
          // If refresh fails, clear the hint so we don't try again
          localStorage.removeItem('has_active_session');
        })
        .finally(() => {
          setIsRestoringSession(false);
        });
    }
  }, []);

  if (isRestoringSession) {
    return (
      <MantineProvider theme={theme} forceColorScheme="light">
        <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Loader size="xl" />
        </div>
      </MantineProvider>
    )
  }

  return (
    <MantineProvider theme={theme} forceColorScheme="light">
      <Notifications position="bottom-left" />
      <RouterProvider router={appRouter} />
    </MantineProvider>
  );
}

export default App;
