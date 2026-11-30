
import { LayoutDashboard } from 'lucide-react';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter, useLocation } from 'react-router-dom';
import App from './App.jsx';
import { store } from './store';
import './styles/global.css';
import { ThemeProvider } from './theme/ThemeProvider';
import { ErrorBoundary } from './ui/ErrorBoundary';

function AdminShortcut() {
  const { pathname } = useLocation();

  return /^\/admin(?:\/|$)/.test(pathname) ? null : (
    <a
      href="/admin"
      aria-label="Admin panel"
      title="Admin panel"
      className="admin-shortcut pointer-events-auto fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 z-[2147483647] flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 text-primary-foreground shadow-lg transition-all duration-200 hover:opacity-90 focus-visible:ring-2"
    >
      <LayoutDashboard size={20} />

      <span className="text-sm font-semibold">
        Admin
      </span>
    </a>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <AdminShortcut />
        <ErrorBoundary>
          <Provider store={store}>
            <App />
          </Provider>
        </ErrorBoundary>
      </BrowserRouter>
    </ThemeProvider>
  </React.StrictMode>,
);
