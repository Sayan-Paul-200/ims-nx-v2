import { StrictMode } from 'react';
import * as ReactDOM from 'react-dom/client';
import { Buffer } from 'buffer';
import App from './app/app';

// Polyfill Buffer globally for the entire app
if (typeof window !== 'undefined') {
  window.Buffer = Buffer;
}

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement,
);

root.render(
  // <StrictMode>
  <App />
  // </StrictMode>,
);
