import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { AuthProvider } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import { LanguageProvider } from './hooks/useLanguage';
import { DataSourceProvider } from './hooks/useDataSource';
import { ModelSelectionProvider } from './hooks/useModelSelection';
import { AccessibilityProvider } from './hooks/useAccessibility';

import MainLayout from './components/MainLayout';
import AdminRoute from './components/AdminRoute';
import ResidentRoute from './components/ResidentRoute';
import PageLoader from './components/PageLoader';

// Each page loads when first visited, so the maps and charts on the
// dashboard are not downloaded by someone who only opens the login page.
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegistrationPage = lazy(() => import('./pages/RegistrationPage'));
const StaffPage = lazy(() => import('./pages/StaffPage'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const RainfallPage = lazy(() => import('./pages/RainfallPage'));
const KnowYourHazardsPage = lazy(() => import('./pages/KnowYourHazardsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const TeamChatPage = lazy(() => import('./pages/TeamChatPage'));
const CommunityReportsPage = lazy(() => import('./pages/CommunityReportsPage'));
const ModelPage = lazy(() => import('./pages/ModelPage'));
const AlertsLogPage = lazy(() => import('./pages/AlertsLogPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const HelpPage = lazy(() => import('./pages/HelpPage'));
const EmergencyPage = lazy(() => import('./pages/EmergencyPage'));
const ResidentRegistryPage = lazy(() => import('./pages/ResidentRegistryPage'));
const NeedsAssessmentPage = lazy(() => import('./pages/NeedsAssessmentPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function App() {
  return (
    <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <AccessibilityProvider>
      <LanguageProvider>
      <AuthProvider>
        <DataSourceProvider>
        <ModelSelectionProvider>
          <Router>
            <Suspense fallback={<PageLoader fullscreen />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />

              {/* Shared shell (Sidebar/Topbar). Public pages live here with
                  no guard — Sidebar/Topbar render a logged-out state on
                  their own (login button, nav items filtered) rather than
                  this route tree needing to know who's signed in. Only the
                  staff/admin/resident action pages below are individually
                  wrapped in an auth guard. */}
              <Route element={<MainLayout />}>
                <Route path="/"              element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard"     element={<Dashboard />} />
                <Route path="/rainfall"      element={<RainfallPage />} />
                {/* Evacuation Map was merged into Know Your Risk; keep old links/bookmarks working. */}
                <Route path="/evacuation-map" element={<Navigate to="/know-your-hazards" replace />} />
                <Route path="/know-your-hazards" element={<KnowYourHazardsPage />} />
                {/* ML Analytics and Forecast vs Actual were merged into one Model page. */}
                <Route path="/model" element={
                  <AdminRoute>
                    <ModelPage />
                  </AdminRoute>
                } />
                <Route path="/analytics" element={<Navigate to="/model?tab=how" replace />} />
                <Route path="/forecast-accuracy" element={<Navigate to="/model?tab=accuracy" replace />} />
                <Route path="/alerts-log"    element={<AlertsLogPage />} />
                <Route path="/settings"      element={<SettingsPage />} />
                <Route path="/help"          element={<HelpPage />} />
                <Route path="/emergency"     element={<EmergencyPage />} />
                <Route path="/privacy"       element={<PrivacyPage />} />

                <Route path="/reports" element={
                  <ResidentRoute>
                    <ReportsPage />
                  </ResidentRoute>
                } />

                <Route path="/community-reports" element={
                  <ResidentRoute>
                    <CommunityReportsPage />
                  </ResidentRoute>
                } />

                <Route path="/staff" element={
                  <AdminRoute>
                    <StaffPage />
                  </AdminRoute>
                } />

                <Route path="/team-chat" element={
                  <ResidentRoute>
                    <TeamChatPage />
                  </ResidentRoute>
                } />

                <Route path="/needs-assessment" element={
                  <ResidentRoute>
                    <NeedsAssessmentPage />
                  </ResidentRoute>
                } />

                <Route path="/register" element={
                  <AdminRoute>
                    <RegistrationPage />
                  </AdminRoute>
                } />

                <Route path="/residents" element={
                  <ResidentRoute>
                    <ResidentRegistryPage />
                  </ResidentRoute>
                } />

                <Route path="/add-resident" element={
                  <ResidentRoute>
                    <RegistrationPage />
                  </ResidentRoute>
                } />

                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
            </Suspense>
          </Router>
        </ModelSelectionProvider>
        </DataSourceProvider>
      </AuthProvider>
      </LanguageProvider>
      </AccessibilityProvider>
    </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;