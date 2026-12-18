import { AppProvider, useApp } from './context/AppContext';
import { IncidentDetailModal } from './components/IncidentDetailModal';
import { ToastContainer } from './components/ToastContainer';
import { LandingPage } from './views/LandingPage';
import { MerchantShell } from './views/merchant/MerchantShell';
import { MerchantDashboard } from './views/merchant/MerchantDashboard';
import { ReportFraudWizard } from './views/merchant/ReportFraudWizard';
import { FraudIntelligenceMap } from './views/merchant/FraudIntelligenceMap';
import {
  CommunityView,
  IncidentHistoryView,
  NearbyAlertsView,
  ShopSettingsView,
  SupportView,
} from './views/merchant/MerchantSecondaryViews';
import { MobileAppExperience } from './views/mobile/MobileAppExperience';
import { AdminShell } from './views/admin/AdminShell';
import { AdminOverview } from './views/admin/AdminOverview';
import {
  AdminAlertManagementView,
  AdminAnalyticsView,
  AdminAuditLogsView,
  AdminIncidentManagement,
  AdminIncidentReview,
  AdminMerchantsView,
  AdminSettingsView,
  AdminTrustEngineView,
} from './views/admin/AdminSecondaryViews';

function AppRouter() {
  const { portal, merchantPage, adminPage } = useApp();

  if (portal === 'landing') {
    return (
      <>
        <LandingPage />
        <ToastContainer />
      </>
    );
  }

  if (portal === 'mobile') {
    return (
      <>
        <MobileAppExperience />
        <ToastContainer />
      </>
    );
  }

  if (portal === 'admin') {
    return (
      <>
        <AdminShell>
          {adminPage === 'overview' && <AdminOverview />}
          {adminPage === 'incidents' && <AdminIncidentManagement />}
          {adminPage === 'review' && <AdminIncidentReview />}
          {adminPage === 'analytics' && <AdminAnalyticsView />}
          {adminPage === 'trust' && <AdminTrustEngineView />}
          {adminPage === 'merchants' && <AdminMerchantsView />}
          {adminPage === 'alerts' && <AdminAlertManagementView />}
          {adminPage === 'audit' && <AdminAuditLogsView />}
          {adminPage === 'settings' && <AdminSettingsView />}
        </AdminShell>
        <IncidentDetailModal mode="admin" />
        <ToastContainer />
      </>
    );
  }

  return (
    <>
      <MerchantShell>
        {merchantPage === 'dashboard' && <MerchantDashboard />}
        {merchantPage === 'report' && <ReportFraudWizard />}
        {merchantPage === 'alerts' && <NearbyAlertsView />}
        {merchantPage === 'map' && <FraudIntelligenceMap />}
        {merchantPage === 'history' && <IncidentHistoryView />}
        {merchantPage === 'community' && <CommunityView />}
        {merchantPage === 'shop' && <ShopSettingsView mode="shop" />}
        {merchantPage === 'settings' && <ShopSettingsView mode="settings" />}
        {merchantPage === 'support' && <SupportView />}
      </MerchantShell>
      <IncidentDetailModal mode="merchant" />
      <ToastContainer />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}
