import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Lock, Save, ShieldCheck, UserCircle2 } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BrandWordmark } from '@/components/brand/BrandMark';
import FormField from '@/components/ui/FormField';
import ToastNotification from '@/components/ui/ToastNotification';
import { authApi, useAuth } from '@/features/auth';
import { toApiError } from '@/lib/httpClient';

export default function ProfileSettingsPage() {
  const { user, updateUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const profileToken = (searchParams.get('profileToken') || '').trim();
  const profileConfirmStarted = useRef(false);

  const rawReturnTo = location.state?.returnTo;
  const safeReturnTo =
    typeof rawReturnTo === 'string' &&
    rawReturnTo.startsWith('/') &&
    !rawReturnTo.startsWith('//') &&
    rawReturnTo !== '/settings' &&
    !rawReturnTo.startsWith('/settings/')
      ? rawReturnTo
      : null;
  const returnSection =
    typeof location.state?.returnSection === 'string' && location.state.returnSection.trim()
      ? location.state.returnSection
      : null;
  const returnLabel =
    typeof location.state?.returnLabel === 'string' && location.state.returnLabel.trim()
      ? location.state.returnLabel
      : 'Back to previous page';

  const handleGoBack = () => {
    if (safeReturnTo) {
      navigate(safeReturnTo, {
        state: returnSection ? { restoreSection: returnSection } : undefined,
      });
      return;
    }
    if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate('/dashboard');
  };

  const initialFirst =
    user?.firstName?.trim() ||
    (user?.name ? user.name.trim().split(/\s+/)[0] : '') ||
    '';
  const initialLast =
    user?.lastName?.trim() ||
    (user?.name ? user.name.trim().split(/\s+/).slice(1).join(' ') : '') ||
    '';

  const [firstName, setFirstName] = useState(initialFirst);
  const [lastName, setLastName] = useState(initialLast);
  const [emailNotifications, setEmailNotifications] = useState(
    user?.emailNotificationsEnabled !== undefined ? Boolean(user.emailNotificationsEnabled) : true
  );
  const [profileNotice, setProfileNotice] = useState(null);
  const [profileError, setProfileError] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordNotice, setPasswordNotice] = useState(null);
  const [passwordError, setPasswordError] = useState(null);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (!profileToken || profileConfirmStarted.current) return;
    profileConfirmStarted.current = true;
    setProfileError(null);
    setProfileNotice('Verifying your profile changes...');

    authApi
      .confirmProfileChange(profileToken)
      .then((updated) => {
        if (updated) {
          setFirstName(updated.firstName || '');
          setLastName(updated.lastName || '');
          if (updated.emailNotificationsEnabled !== undefined) {
            setEmailNotifications(Boolean(updated.emailNotificationsEnabled));
          }
          updateUser({
            ...(user || {}),
            ...updated,
          });
        }
        setProfileNotice('Your profile changes have been verified and saved.');
        setSearchParams({}, { replace: true });
      })
      .catch((err) => {
        setProfileNotice(null);
        setProfileError(toApiError(err).message);
      });
  }, [profileToken, setSearchParams, updateUser, user]);

  const canSaveProfile = Boolean(firstName.trim()) && !savingProfile;
  const notifications = [
    profileNotice && { id: 'profile-success', type: 'success', message: profileNotice, onDismiss: () => setProfileNotice(null) },
    profileError && { id: 'profile-error', type: 'error', message: profileError, onDismiss: () => setProfileError(null) },
    passwordNotice && { id: 'password-success', type: 'success', message: passwordNotice, onDismiss: () => setPasswordNotice(null) },
    passwordError && { id: 'password-error', type: 'error', message: passwordError, onDismiss: () => setPasswordError(null) },
  ].filter(Boolean);

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    if (!firstName.trim()) {
      setProfileError('First name is required.');
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    setProfileNotice(null);

    const payload = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      emailNotifications,
    };

    try {
      const response = await authApi.updateProfile(payload);
      setProfileNotice(
        response?.message || 'Check your email to confirm your profile changes.'
      );
    } catch (err) {
      setProfileError(toApiError(err).message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setPasswordNotice(null);
    setPasswordError(null);

    if (!currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (!newPassword || newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Your new passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      await authApi.changePassword({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordNotice('Your password has been updated and a confirmation email was sent.');
    } catch (err) {
      setPasswordError(toApiError(err).message);
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#142543]">
      <ToastNotification notifications={notifications} />
      {/* Standalone Account Settings Top Bar */}
      <header className="sticky top-0 z-40 flex h-[68px] items-center justify-between gap-4 border-b border-[#e2e8f0] bg-white px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <BrandWordmark size={34} textClassName="text-[20px]" />
          <span aria-hidden="true" className="hidden h-5 w-px bg-[#e2e8f0] sm:block" />
          <span className="hidden truncate text-[14px] font-semibold text-[#142543] sm:inline">
            Account settings
          </span>
        </div>

        <button
          type="button"
          onClick={handleGoBack}
          className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2 text-[14px] font-semibold text-[#142543] transition hover:bg-[#f8fafc]"
        >
          <ArrowLeft className="h-4 w-4" />
          {returnLabel}
        </button>
      </header>

      <main className="mx-auto w-full max-w-[1200px] space-y-8 p-6 md:p-10">
        {/* Header */}
        <div>
          <h1 className="text-[28px] leading-[1.25] font-bold tracking-tight text-[#142543] sm:text-[32px]">
            Your profile, your preferences
          </h1>
          <p className="mt-1 text-[14px] leading-[1.45] text-[#64748b]">
            Manage your identity, notification preferences, and account security across every room.
          </p>
        </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_1fr]">
        {/* Left: Personal Information & Privacy */}
        <form
          onSubmit={handleSaveProfile}
          noValidate
          className="space-y-6 rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)]"
        >
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-[12px] bg-[#eff6ff] text-[#2563eb]">
              <UserCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[18px] font-semibold text-[#142543]">
                Personal information
              </h2>
              <p className="text-[13px] text-[#64748b]">
                Shown to proctors and peers in rooms you create or join.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="First name"
              name="firstName"
              required
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
            />
            <FormField
              label="Last name"
              name="lastName"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="Email address"
              name="email"
              type="email"
              value={user?.email || ''}
              disabled
              readOnly
              helperText="Primary account login email."
            />
            <FormField
              label="Account type"
              name="accountType"
              value={user?.role || 'USER'}
              disabled
              readOnly
              helperText="One unified account. Room roles are assigned per room."
            />
          </div>

          {/* Privacy & consent card */}
          <div className="space-y-4 rounded-[12px] border border-[#e2e8f0] bg-[#fffdf9] p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0d9488]" />
              <h3 className="text-[15px] font-semibold text-[#142543]">
                Privacy &amp; consent
              </h3>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[14px] font-medium text-[#142543]">
                  Email notifications
                </p>
                <p className="text-[12px] text-[#64748b]">
                  Receive room announcements, exam schedules, and verification reminders.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Email notifications"
                aria-checked={emailNotifications}
                onClick={() => setEmailNotifications((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition ${
                  emailNotifications ? 'bg-[#2563eb]' : 'bg-[#cbd5e1]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    emailNotifications ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <p className="border-t border-[#e2e8f0] pt-3 text-[12px] leading-[1.5] text-[#64748b]">
              Exam timing and focus telemetry consent is reviewed and confirmed before each timed
              assessment.
            </p>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!canSaveProfile}
              className="inline-flex items-center gap-2 rounded-[12px] bg-[#2563eb] px-4 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              Save changes
            </button>
          </div>
        </form>

        {/* Right: Change Password */}
        <form
          onSubmit={handleChangePassword}
          noValidate
          className="space-y-5 self-start rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)]"
        >
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-[12px] bg-[#eff6ff] text-[#2563eb]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[18px] font-semibold text-[#142543]">
                Change password
              </h2>
              <p className="text-[13px] text-[#64748b]">
                Keep your account secure with a strong password.
              </p>
            </div>
          </div>

          <FormField
            label="Current password"
            name="currentPassword"
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />

          <FormField
            label="New password"
            name="newPassword"
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            helperText="At least 8 characters."
          />

          <FormField
            label="Confirm new password"
            name="confirmPassword"
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />

          <button
            type="submit"
            disabled={savingPassword}
            className="inline-flex w-full items-center justify-center gap-2 rounded-[12px] border border-[#e2e8f0] bg-[#f8fafc] px-4 py-2.5 text-[14px] font-semibold text-[#142543] transition hover:bg-[#eff6ff] hover:text-[#2563eb] disabled:opacity-50"
          >
            Update password
          </button>
        </form>
      </div>
      </main>
    </div>
  );
}
