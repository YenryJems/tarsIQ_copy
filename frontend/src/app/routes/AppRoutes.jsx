import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import AuthLayout from '@/app/layouts/AuthLayout';
import WorkspaceLayout from '@/app/layouts/WorkspaceLayout';
import HomePage from '@/app/pages/HomePage';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import { ExamConsentPage, TimedAssessmentPage } from '@/features/attempts';
import {
  ForgotPasswordPage,
  LoginPage,
  ProtectedRoute,
  RegisterPage,
  ResetPasswordPage,
  VerifyAccountPage,
  getWorkspacePath,
  useAuth,
} from '@/features/auth';
import { NotificationsPage } from '@/features/notifications';
import {
  CreateRoomPage,
  JoinRoomPage,
  RoomDetailPage,
  RoomsDashboardPage,
} from '@/features/rooms';
import { ProfileSettingsPage } from '@/features/settings';

function GuestRoute() {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <LoadingState message="Restoring your session..." />;
  if (user) {
    const from = location.state?.from;
    const redirectTo = from?.pathname
      ? `${from.pathname}${from.search || ''}${from.hash || ''}`
      : getWorkspacePath(user);
    return <Navigate to={redirectTo} replace />;
  }
  return <Outlet />;
}

function HomeRoute() {
  const { status, user } = useAuth();
  if (status === 'loading') return <LoadingState message="Loading your workspace..." />;
  if (status === 'error' || !user) return <HomePage />;
  return <Navigate to={getWorkspacePath(user)} replace />;
}

function NotFoundPage() {
  return (
    <AuthLayout>
      <EmptyState
        title="Page not found"
        message="The page may have moved, or the address may be incorrect."
      />
    </AuthLayout>
  );
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRoute />} />
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-account" element={<VerifyAccountPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        {/* Distraction-free exam consent & timed assessment routes */}
        <Route path="/rooms/:roomId/quizzes/:quizId/consent" element={<ExamConsentPage />} />
        <Route path="/rooms/:roomId/exams/:quizId/consent" element={<ExamConsentPage />} />
        <Route path="/exams/:quizId/consent" element={<ExamConsentPage />} />
        <Route path="/rooms/:roomId/quizzes/:quizId/take" element={<TimedAssessmentPage />} />
        <Route path="/rooms/:roomId/exams/:quizId/take" element={<TimedAssessmentPage />} />
        <Route path="/exams/:quizId/take" element={<TimedAssessmentPage />} />

        {/* Room workspace routes (RoomWorkspaceShell renders its own 224px sidebar & top bar) */}
        <Route path="/rooms/:roomId" element={<RoomDetailPage initialSection="overview" />} />
        <Route path="/rooms/:roomId/studio" element={<RoomDetailPage initialSection="studio" />} />
        <Route path="/rooms/:roomId/triage" element={<RoomDetailPage initialSection="review-attempts" />} />
        <Route path="/rooms/:roomId/insights" element={<RoomDetailPage initialSection="insights" />} />
        <Route path="/rooms/:roomId/settings" element={<RoomDetailPage initialSection="room-settings" />} />

        {/* Standalone Account settings page (returns to originating page/tab) */}
        <Route path="/settings" element={<ProfileSettingsPage />} />

        {/* Personal workspace shell routes */}
        <Route element={<WorkspaceLayout />}>
          <Route path="/dashboard" element={<RoomsDashboardPage />} />
          <Route path="/rooms/new" element={<CreateRoomPage />} />
          <Route path="/rooms/join" element={<JoinRoomPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
