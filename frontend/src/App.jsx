import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from './context/AuthContext';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { AcceptInvitationPage } from './pages/AcceptInvitationPage';
import { OwnerOverview } from './pages/owner/OwnerOverview';
import { DigitalVault } from './pages/owner/DigitalVault';
import { BeneficiariesPage } from './pages/owner/BeneficiariesPage';
import { TrusteesPage } from './pages/owner/TrusteesPage';
import { AccessPoliciesPage } from './pages/owner/AccessPoliciesPage';
import { CheckInTriggersPage } from './pages/owner/CheckInTriggersPage';
import { ReleaseRequestsPage } from './pages/owner/ReleaseRequestsPage';
import { AuditLogsPage } from './pages/owner/AuditLogsPage';
import { NotificationsPage } from './pages/owner/NotificationsPage';
import { SettingsPage } from './pages/owner/SettingsPage';
import { BeneficiaryDashboard } from './pages/beneficiary/BeneficiaryDashboard';
import { TrusteeDashboard } from './pages/trustee/TrusteeDashboard';
import { AdminDashboard } from './pages/admin/AdminDashboard';

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading, getDashboardRoute } = useAuth();
  const { t } = useTranslation();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9FB] text-sm text-[#64748B]">
        {t('common.verifyingSession')}
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardRoute(user.role)} replace />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
      <Route path="/accept-invitation/:token" element={<AcceptInvitationPage />} />

      {/* Owner Routes */}
      <Route path="/owner/overview" element={<ProtectedRoute allowedRoles={['Owner']}><OwnerOverview /></ProtectedRoute>} />
      <Route path="/owner/vault" element={<ProtectedRoute allowedRoles={['Owner']}><DigitalVault /></ProtectedRoute>} />
      <Route path="/owner/beneficiaries" element={<ProtectedRoute allowedRoles={['Owner']}><BeneficiariesPage /></ProtectedRoute>} />
      <Route path="/owner/trustees" element={<ProtectedRoute allowedRoles={['Owner']}><TrusteesPage /></ProtectedRoute>} />
      <Route path="/owner/policies" element={<ProtectedRoute allowedRoles={['Owner']}><AccessPoliciesPage /></ProtectedRoute>} />
      <Route path="/owner/triggers" element={<ProtectedRoute allowedRoles={['Owner']}><CheckInTriggersPage /></ProtectedRoute>} />
      <Route path="/owner/releases" element={<ProtectedRoute allowedRoles={['Owner']}><ReleaseRequestsPage /></ProtectedRoute>} />
      <Route path="/owner/audit" element={<ProtectedRoute allowedRoles={['Owner']}><AuditLogsPage /></ProtectedRoute>} />
      <Route path="/owner/notifications" element={<ProtectedRoute allowedRoles={['Owner']}><NotificationsPage /></ProtectedRoute>} />
      <Route path="/owner/settings" element={<ProtectedRoute allowedRoles={['Owner']}><SettingsPage /></ProtectedRoute>} />

      {/* Beneficiary Routes */}
      <Route path="/beneficiary" element={<ProtectedRoute allowedRoles={['Beneficiary']}><BeneficiaryDashboard /></ProtectedRoute>} />
      <Route path="/beneficiary/notifications" element={<ProtectedRoute allowedRoles={['Beneficiary']}><BeneficiaryDashboard view="notifications" /></ProtectedRoute>} />
      <Route path="/beneficiary/settings" element={<ProtectedRoute allowedRoles={['Beneficiary']}><BeneficiaryDashboard view="settings" /></ProtectedRoute>} />

      {/* Trustee Routes */}
      <Route path="/trustee" element={<ProtectedRoute allowedRoles={['Trustee']}><TrusteeDashboard /></ProtectedRoute>} />
      <Route path="/trustee/notifications" element={<ProtectedRoute allowedRoles={['Trustee']}><TrusteeDashboard view="notifications" /></ProtectedRoute>} />
      <Route path="/trustee/settings" element={<ProtectedRoute allowedRoles={['Trustee']}><TrusteeDashboard view="settings" /></ProtectedRoute>} />

      {/* Admin Routes */}
      <Route path="/admin" element={<ProtectedRoute allowedRoles={['Admin']}><AdminDashboard /></ProtectedRoute>} />
      <Route path="/admin/audit" element={<ProtectedRoute allowedRoles={['Admin']}><AdminDashboard view="audit" /></ProtectedRoute>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
