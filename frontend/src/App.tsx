import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from './lib/authStore';
import AppShell from './components/layout/AppShell';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import CustomersPage from './pages/customers/index';
import TransactionsPage from './pages/transactions/index';
import AlertsPage from './pages/alerts/index';
import ScreeningPage from './pages/screening/index';
import ReportsPage from './pages/reports/index';
import RegulatoryPage from './pages/regulatory/RegulatoryPage';
import BankOnePage from './pages/bankone/index';
import { UsersPage, SettingsPage } from './pages/stubs';

const qc = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30000, refetchOnWindowFocus: false } },
});

function Protected({ children, roles }: { children: React.ReactNode; roles?: string[] }) {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (roles && user && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={{
          style: { background: '#141924', color: '#c8d5e8', border: '1px solid #1e2733', fontFamily: 'DM Mono, monospace', fontSize: '13px' },
          success: { iconTheme: { primary: '#00d4aa', secondary: '#0a0d12' } },
          error: { iconTheme: { primary: '#ff6b35', secondary: '#0a0d12' } },
        }} />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route element={<Protected><AppShell /></Protected>}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/customers/*" element={<CustomersPage />} />
            <Route path="/transactions/*" element={<TransactionsPage />} />
            <Route path="/alerts/*" element={<AlertsPage />} />
            <Route path="/screening/*" element={<ScreeningPage />} />
            <Route path="/reports/*" element={<ReportsPage />} />
            <Route path="/regulatory" element={<RegulatoryPage />} />
            <Route path="/bankone/*" element={<Protected roles={['admin','compliance_officer','analyst']}><BankOnePage /></Protected>} />
            <Route path="/users" element={<Protected roles={['admin']}><UsersPage /></Protected>} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
