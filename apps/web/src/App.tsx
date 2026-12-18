import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/auth/AuthContext';
import { AdminRouteGuard, MerchantRouteGuard } from '@/auth/RouteGuards';
import { MerchantShell } from '@/components/layout/MerchantShell';
import { AdminShell } from '@/components/layout/AdminShell';

// Merchant Application (11 screens)
import { LandingPage } from '@/pages/merchant/LandingPage';
import { RegisterPage } from '@/pages/merchant/RegisterPage';
import { LoginPage } from '@/pages/merchant/LoginPage';
import { MerchantDashboardPage } from '@/pages/merchant/MerchantDashboardPage';
import { ReportFraudPage } from '@/pages/merchant/ReportFraudPage';
import { NearbyAlertsPage } from '@/pages/merchant/NearbyAlertsPage';
import { FraudMapPage } from '@/pages/merchant/FraudMapPage';
import { IncidentHistoryPage } from '@/pages/merchant/IncidentHistoryPage';
import { CommunityPage } from '@/pages/merchant/CommunityPage';
import { MerchantProfilePage } from '@/pages/merchant/MerchantProfilePage';
import { MerchantSettingsPage } from '@/pages/merchant/MerchantSettingsPage';

// Admin Application (10 screens)
import { AdminLoginPage } from '@/pages/admin/AdminLoginPage';
import { AdminOverviewPage } from '@/pages/admin/AdminOverviewPage';
import { IncidentManagementPage } from '@/pages/admin/IncidentManagementPage';
import { IncidentInvestigationPage } from '@/pages/admin/IncidentInvestigationPage';
import { FraudAnalyticsPage } from '@/pages/admin/FraudAnalyticsPage';
import { MerchantManagementPage } from '@/pages/admin/MerchantManagementPage';
import { AlertManagementPage } from '@/pages/admin/AlertManagementPage';
import { TrustEnginePage } from '@/pages/admin/TrustEnginePage';
import { AuditLogsPage } from '@/pages/admin/AuditLogsPage';
import { SystemSettingsPage } from '@/pages/admin/SystemSettingsPage';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public & Merchant Auth Routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<LoginPage />} />

          {/* Protected Merchant Application */}
          <Route element={<MerchantRouteGuard />}>
            <Route path="/merchant" element={<MerchantShell />}>
              <Route index element={<Navigate to="/merchant/dashboard" replace />} />
              <Route path="dashboard" element={<MerchantDashboardPage />} />
              <Route path="report" element={<ReportFraudPage />} />
              <Route path="alerts" element={<NearbyAlertsPage />} />
              <Route path="map" element={<FraudMapPage />} />
              <Route path="history" element={<IncidentHistoryPage />} />
              <Route path="community" element={<CommunityPage />} />
              <Route path="profile" element={<MerchantProfilePage />} />
              <Route path="settings" element={<MerchantSettingsPage />} />
            </Route>
          </Route>

          {/* Separate Admin Auth Route */}
          <Route path="/admin/login" element={<AdminLoginPage />} />

          {/* Strictly Isolated Admin Application */}
          <Route element={<AdminRouteGuard />}>
            <Route path="/admin" element={<AdminShell />}>
              <Route index element={<Navigate to="/admin/overview" replace />} />
              <Route path="overview" element={<AdminOverviewPage />} />
              <Route path="incidents" element={<IncidentManagementPage />} />
              <Route path="incidents/:incidentId" element={<IncidentInvestigationPage />} />
              <Route path="analytics" element={<FraudAnalyticsPage />} />
              <Route path="merchants" element={<MerchantManagementPage />} />
              <Route path="alerts" element={<AlertManagementPage />} />
              <Route path="trust-engine" element={<TrustEnginePage />} />
              <Route path="audit-logs" element={<AuditLogsPage />} />
              <Route path="settings" element={<SystemSettingsPage />} />
            </Route>
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
export default App;
