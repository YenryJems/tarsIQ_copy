import AuthLayout from '@/app/layouts/AuthLayout';
import LoginForm from '../components/LoginForm';

export default function LoginPage() {
  return (
    <AuthLayout
      variant="split"
      welcomeEyebrow="WARM WELCOME"
      welcomeTitle={'One account.\nEvery exam room.'}
      welcomeSubtitle="Sign in once to manage rooms you proctor or take locked assessments in rooms you joined."
      welcomeBadge="FAST EXAMS. FAIR RESULTS."
    >
      <LoginForm />
    </AuthLayout>
  );
}
