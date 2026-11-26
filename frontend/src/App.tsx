import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminRoute, AppLayout, ErrorBoundary, ProtectedRoute } from '@/components';
import { AuthProvider } from '@/context/AuthContext';
import { SystemStatusProvider } from '@/context/SystemStatusContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AboutPage } from '@/pages/AboutPage';
import { AdminPage } from '@/pages/AdminPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from '@/pages/AuthPages';
import { AwarenessPage } from '@/pages/AwarenessPage';
import { BulkScannerPage } from '@/pages/BulkScannerPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { EmailAnalyzerPage } from '@/pages/EmailAnalyzerPage';
import { ExplorerPage } from '@/pages/ExplorerPage';
import { HistoryPage } from '@/pages/HistoryPage';
import { LandingPage } from '@/pages/LandingPage';
import { NotificationsPage } from '@/pages/NotificationsPage';
import { PasswordCheckerPage } from '@/pages/PasswordCheckerPage';
import { ProfileSettingsPage } from '@/pages/ProfileSettingsPage';
import { QrScannerPage } from '@/pages/QrScannerPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { ScannerPage } from '@/pages/ScannerPage';
import { ThreatIntelligencePage } from '@/pages/ThreatIntelligencePage';
import { VerificationPage } from '@/pages/VerificationPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <SystemStatusProvider>
              <ErrorBoundary>
                <BrowserRouter>
                  <Routes>
                    {/* Public Landing & Authentication */}
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                    <Route path="/reset-password" element={<ResetPasswordPage />} />

                    {/* Application Workspace */}
                    <Route element={<AppLayout />}>
                      {/* Accessible Educational & Transparency Modules */}
                      <Route path="/ml-analytics" element={<AnalyticsPage />} />
                      <Route path="/analytics" element={<Navigate to="/ml-analytics" replace />} />
                      <Route path="/password-checker" element={<PasswordCheckerPage />} />
                      <Route path="/awareness" element={<AwarenessPage />} />
                      <Route path="/about" element={<AboutPage />} />

                      {/* Authenticated Analyst Modules */}
                      <Route
                        path="/dashboard"
                        element={
                          <ProtectedRoute>
                            <DashboardPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/scanner"
                        element={
                          <ProtectedRoute>
                            <ScannerPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/bulk-scanner"
                        element={
                          <ProtectedRoute>
                            <BulkScannerPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/email-analyzer"
                        element={
                          <ProtectedRoute>
                            <EmailAnalyzerPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/qr-scanner"
                        element={
                          <ProtectedRoute>
                            <QrScannerPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/history"
                        element={
                          <ProtectedRoute>
                            <HistoryPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/threat-intelligence"
                        element={
                          <ProtectedRoute>
                            <ThreatIntelligencePage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/blockchain"
                        element={
                          <ProtectedRoute>
                            <ExplorerPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route path="/explorer" element={<Navigate to="/blockchain" replace />} />
                      <Route
                        path="/verification"
                        element={
                          <ProtectedRoute>
                            <VerificationPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/reports"
                        element={
                          <ProtectedRoute>
                            <ReportsPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/notifications"
                        element={
                          <ProtectedRoute>
                            <NotificationsPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/profile"
                        element={
                          <ProtectedRoute>
                            <ProfileSettingsPage />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/settings"
                        element={
                          <ProtectedRoute>
                            <ProfileSettingsPage />
                          </ProtectedRoute>
                        }
                      />

                      {/* Admin Governance Module */}
                      <Route
                        path="/admin"
                        element={
                          <AdminRoute>
                            <AdminPage />
                          </AdminRoute>
                        }
                      />
                    </Route>

                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </BrowserRouter>
              </ErrorBoundary>
            </SystemStatusProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
