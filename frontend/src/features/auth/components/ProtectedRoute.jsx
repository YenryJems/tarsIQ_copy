import { Navigate, Outlet, useLocation } from 'react-router-dom';
import ErrorState from '@/components/ui/ErrorState';
import LoadingState from '@/components/ui/LoadingState';
import { useAuth } from '../context/useAuth';

export default function ProtectedRoute() {
  const { status, user, sessionError } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <LoadingState message="Restoring your session..." />;
  }

  if (status === 'error') {
    return (
      <ErrorState
        title="We couldn't verify your session"
        message={sessionError?.message}
        actionLabel="Try again"
        onAction={() => window.location.reload()}
      />
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
