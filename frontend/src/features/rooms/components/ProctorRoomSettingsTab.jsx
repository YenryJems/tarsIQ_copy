import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import FormField from '@/components/ui/FormField';
import { ToastNotice } from '@/components/ui/ToastNotification';
import { toApiError } from '@/lib/httpClient';
import { roomApi } from '../api/roomApi';

export default function ProctorRoomSettingsTab({ room }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(room?.title || '');
  const [description, setDescription] = useState(room?.description || '');
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    setTitle(room?.title || '');
    setDescription(room?.description || '');
  }, [room?.id, room?.title, room?.description]);

  const handleSaveSettings = async (event) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    const errors = {};

    if (!trimmedTitle) {
      errors.title = 'Room title is required.';
    } else if (trimmedTitle.length > 255) {
      errors.title = 'Room title must not exceed 255 characters.';
    }
    if (trimmedDescription.length > 2000) {
      errors.description = 'Description must not exceed 2000 characters.';
    }

    setFieldErrors(errors);
    setStatusMessage(null);
    setErrorMessage(null);
    if (Object.keys(errors).length > 0 || !room?.id) {
      return;
    }

    setSaving(true);
    try {
      const updatedRoom = await roomApi.updateRoom(room.id, {
        title: trimmedTitle,
        description: trimmedDescription || null,
      });
      queryClient.setQueryData(['room-detail', String(room.id)], updatedRoom);
      queryClient.setQueryData(['room-detail', room.id], updatedRoom);
      queryClient.invalidateQueries({ queryKey: ['room-detail', String(room.id)] });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['my-rooms'] });
      setTitle(updatedRoom?.title || trimmedTitle);
      setDescription(updatedRoom?.description || '');
      setStatusMessage('Room settings updated and saved.');
    } catch (err) {
      const apiError = toApiError(err);
      setErrorMessage(apiError.message || 'Could not save room settings.');
      if (apiError.fieldErrors && Object.keys(apiError.fieldErrors).length > 0) {
        setFieldErrors(apiError.fieldErrors);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-8">
      <ToastNotice message={errorMessage} type="error" triggerKey={errorMessage} />
      <ToastNotice message={statusMessage} type="success" triggerKey={statusMessage} />
      <div>
        <p className="text-[12px] font-bold tracking-wider text-[#2563eb] uppercase">
          Proctor configuration
        </p>
        <h1 className="mt-1 text-[28px] leading-[1.25] font-bold tracking-tight text-[#142543] sm:text-[32px]">
          Room settings &amp; access
        </h1>
        <p className="mt-1 text-[14px] leading-[1.45] text-[#64748b]">
          Manage room details, join code visibility, and access permissions for {room?.title}.
        </p>
      </div>

      <form
        onSubmit={handleSaveSettings}
        className="space-y-5 rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)]"
      >
        <FormField
          label="Room title"
          name="title"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            if (fieldErrors.title) setFieldErrors((prev) => ({ ...prev, title: '' }));
          }}
          error={fieldErrors.title}
          required
        />

        <FormField
          label="Room description"
          name="description"
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            if (fieldErrors.description) setFieldErrors((prev) => ({ ...prev, description: '' }));
          }}
          error={fieldErrors.description}
        />

        <div className="rounded-[12px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
          <p className="text-[12px] font-semibold tracking-wider text-[#64748b] uppercase">
            Active 6-character join code
          </p>
          <p className="mt-1 font-mono text-[20px] font-extrabold tracking-widest text-[#2563eb]">
            {room?.joinCode}
          </p>
        </div>

        <div className="space-y-2 rounded-[12px] border border-[#e2e8f0] bg-[#fffdf9] p-4">
          <div className="flex items-center gap-2 text-[#1e3a8a]">
            <ShieldCheck className="h-4 w-4 text-[#0d9488]" />
            <h2 className="text-[15px] font-semibold text-[#142543]">Role boundaries</h2>
          </div>
          <p className="text-[13px] font-semibold text-[#2563eb]">Your role: Proctor</p>
          <p className="text-[13px] text-[#64748b]">
            Only the room proctor can upload materials, generate or edit exams, view join codes, and
            triage test-taker attempts.
          </p>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="rounded-[12px] bg-[#2563eb] px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1e3a8a] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save room settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
