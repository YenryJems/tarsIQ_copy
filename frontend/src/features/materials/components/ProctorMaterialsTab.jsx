import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, FileText, Loader2, Sparkles, Trash2, Upload } from 'lucide-react';
import DataTable from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import StatusBadge from '@/components/ui/StatusBadge';
import { ToastNotice } from '@/components/ui/ToastNotification';
import { toApiError } from '@/lib/httpClient';
import { materialApi } from '../api/materialApi';
import MaterialReaderPanel from './MaterialReaderPanel';

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.pdf', '.txt', '.png', '.jpg', '.jpeg'];

const PIPELINE_STEPS = [
  {
    step: '01 Upload',
    detail: 'PDF, TXT, PNG, or JPG · Up to 20 MB',
  },
  {
    step: '02 Save original file',
    detail: 'Stores the exact file for native viewing + best-effort text extraction',
  },
  {
    step: '03 Ready for room',
    detail: 'Students can view original materials, and supported files can ground exams',
  },
];

function validateMaterialFile(file) {
  if (!file) return 'Choose a PDF, TXT, PNG, or JPG file to upload.';
  if (file.size === 0) {
    return 'Uploaded file must not be empty.';
  }
  const lowerName = String(file.name || '').toLowerCase();
  const validExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (!validExt) {
    return 'Only PDF, TXT, PNG, and JPEG files are allowed.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'File exceeds the 20 MB maximum allowed size limit.';
  }
  return null;
}

export default function ProctorMaterialsTab({
  room,
  materials = [],
  materialsLoading = false,
  materialsError = null,
  onRetryMaterials,
  searchQuery = '',
  onGenerateFromMaterial,
  onOpenStudio,
}) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [uploadSuccess, setUploadSuccess] = useState(null);
  const [previewMaterialId, setPreviewMaterialId] = useState(null);
  const [armedDeleteId, setArmedDeleteId] = useState(null);
  const [deletedMaterialIds, setDeletedMaterialIds] = useState([]);

  useEffect(() => {
    if (armedDeleteId === null) return undefined;
    const timer = window.setTimeout(() => setArmedDeleteId(null), 6000);
    return () => window.clearTimeout(timer);
  }, [armedDeleteId]);

  const deleteMutation = useMutation({
    mutationFn: ({ materialId }) => materialApi.deleteMaterial(materialId),
    onSuccess: (_, variables) => {
      const removedId = Number(variables.materialId);
      setDeletedMaterialIds((prev) => (prev.includes(removedId) ? prev : [...prev, removedId]));
      setArmedDeleteId(null);
      if (Number(previewMaterialId) === removedId) {
        setPreviewMaterialId(null);
      }
      setUploadError(null);
      setUploadSuccess(`Deleted "${variables.filename || 'material'}" from this room.`);
      queryClient.setQueryData(['room-materials', String(room.id)], (old) =>
        Array.isArray(old) ? old.filter((item) => Number(item.id) !== removedId) : old
      );
      queryClient.invalidateQueries({ queryKey: ['room-materials', String(room.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-materials', room.id] });
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', String(room.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-quizzes', room.id] });
    },
    onError: (err) => {
      setUploadSuccess(null);
      setUploadError(toApiError(err).message);
    },
  });

  const uploadMutation = useMutation({
    mutationFn: (file) => materialApi.uploadMaterial(room.id, file),
    onSuccess: (uploaded) => {
      setUploadError(null);
      setUploadSuccess(
        `"${uploaded?.originalFilename || 'Material'}" saved and added to this room.`
      );
      queryClient.invalidateQueries({ queryKey: ['room-materials', String(room.id)] });
      queryClient.invalidateQueries({ queryKey: ['room-materials', room.id] });
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
    onError: (err) => {
      setUploadSuccess(null);
      setUploadError(toApiError(err).message);
    },
  });

  const handleSelectedFile = (file) => {
    setUploadSuccess(null);
    const validationMessage = validateMaterialFile(file);
    if (validationMessage) {
      setUploadError(validationMessage);
      return;
    }
    setUploadError(null);
    uploadMutation.mutate(file);
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    handleSelectedFile(file);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    handleSelectedFile(file);
  };

  const filteredMaterials = useMemo(() => {
    const visible = (materials || []).filter(
      (item) => !deletedMaterialIds.includes(Number(item.id))
    );
    const q = searchQuery.trim().toLowerCase();
    if (!q) return visible;
    return visible.filter((item) =>
      String(item.originalFilename || '').toLowerCase().includes(q)
    );
  }, [materials, deletedMaterialIds, searchQuery]);

  const columns = [
    {
      id: 'originalFilename',
      label: 'Material',
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#eff6ff] text-[#2563eb]">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold text-[#142543]">{row.originalFilename}</p>
            <p className="text-[12px] text-[#64748b]">
              {Math.max(1, Math.round((row.fileSize || 0) / 1024))} KB
            </p>
          </div>
        </div>
      ),
    },
    {
      id: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} variant="chip" />,
    },
    {
      id: 'extractedTextLength',
      label: 'Extracted text',
      render: (row) => (
        <span className="text-[13px] font-medium text-[#142543]">
          {row.extractedTextLength > 0
            ? `${row.extractedTextLength.toLocaleString()} chars`
            : '—'}
        </span>
      ),
    },
    {
      id: 'actions',
      label: 'Action',
      align: 'right',
      render: (row) => {
        const isCompleted = row.status === 'COMPLETED';
        const canGenerate = isCompleted;
        return (
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={!isCompleted}
              onClick={() => setPreviewMaterialId(row.id)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#142543] transition hover:bg-[#f8fafc] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Eye className="h-3.5 w-3.5" />
              View file
            </button>
            <button
              type="button"
              disabled={!canGenerate}
              onClick={() => onGenerateFromMaterial?.(row.id)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] bg-[#0d9488] px-3 py-1.5 text-[13px] font-semibold text-white transition hover:bg-[#0f766e] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate quiz
            </button>
            {Number(armedDeleteId) === Number(row.id) ? (
              <>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  aria-label={`Confirm permanent delete for ${row.originalFilename}`}
                  onClick={() =>
                    deleteMutation.mutate({ materialId: row.id, filename: row.originalFilename })
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] bg-[#dc2626] px-3 py-1.5 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#b91c1c] disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {deleteMutation.isPending ? 'Deleting...' : 'Click again to delete'}
                </button>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => setArmedDeleteId(null)}
                  className="cursor-pointer rounded-[10px] border border-[#e2e8f0] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#475569] transition hover:bg-[#f8fafc]"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={deleteMutation.isPending}
                aria-label={`Delete material ${row.originalFilename}`}
                onClick={() => {
                  setUploadSuccess(null);
                  setUploadError(null);
                  setArmedDeleteId(row.id);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#dc2626]/35 bg-white px-3 py-1.5 text-[13px] font-semibold text-[#b91c1c] transition hover:bg-[#fef2f2] disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-8">
      <ToastNotice message={uploadError} type="error" triggerKey={uploadError} />
      <ToastNotice message={uploadSuccess} type="success" triggerKey={uploadSuccess} />
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[28px] leading-[1.25] font-bold tracking-tight text-[#142543] sm:text-[32px]">
            Turn materials into assessments.
          </h1>
          <p className="mt-1 text-[14px] leading-[1.45] text-[#64748b]">
            Upload PDF, TXT, PNG, or JPG files. Extracted text and original files can power grounded AI quiz generation.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenStudio}
          className="inline-flex items-center gap-2 self-start rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#2563eb] transition hover:bg-[#eff6ff] sm:self-auto"
        >
          Open AI studio →
        </button>
      </div>

      {/* 3-step Apache Tika pipeline strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {PIPELINE_STEPS.map((item) => (
          <div
            key={item.step}
            className="rounded-[16px] border border-[#e2e8f0] bg-white p-4 shadow-[var(--shadow-soft-card)]"
          >
            <p className="text-[13px] font-semibold text-[#2563eb]">{item.step}</p>
            <p className="mt-1 text-[13px] text-[#64748b]">{item.detail}</p>
          </div>
        ))}
      </div>

      {/* Drag & drop upload area */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-start justify-between gap-4 rounded-[16px] border-2 border-dashed p-6 transition sm:flex-row sm:items-center ${
          isDragging
            ? 'border-[#2563eb] bg-[#eff6ff]'
            : 'border-[#2563eb]/35 bg-white'
        }`}
      >
        <div>
          <h2 className="text-[16px] font-semibold text-[#142543]">
            Drop room materials here
          </h2>
          <p className="mt-1 text-[13px] text-[#64748b]">
            PDF, TXT, PNG, or JPG · Up to 20 MB per file
          </p>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            aria-label="Upload study material"
            accept=".pdf,.txt,.png,.jpg,.jpeg,application/pdf,text/plain,image/png,image/jpeg"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploadMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-[12px] bg-[#2563eb] px-4 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1e3a8a] disabled:opacity-60"
          >
            {uploadMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {uploadMutation.isPending ? 'Extracting text...' : 'Select file'}
          </button>
        </div>
      </div>

      {/* Materials table */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-semibold text-[#142543]">Room materials</h2>
            <p className="text-[13px] text-[#64748b]">
              Completed materials with extracted text or supported PDF/image files are available in AI Quiz Studio.
            </p>
          </div>
          <button
            type="button"
            disabled={uploadMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
            className="rounded-[12px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#142543] transition hover:bg-[#f8fafc]"
          >
            Upload file
          </button>
        </div>

        {materialsLoading ? (
          <LoadingState message="Loading materials..." variant="table" />
        ) : materialsError ? (
          <ErrorState
            title="Could not load materials"
            message={toApiError(materialsError).message}
            actionLabel="Try again"
            onAction={onRetryMaterials}
          />
        ) : materials.length === 0 ? (
          <EmptyState
            title="No materials uploaded yet"
            message="Upload a PDF, TXT, PNG, or JPG lecture file above, then choose Generate quiz from its row."
          />
        ) : (
          <DataTable
            columns={columns}
            rows={filteredMaterials || []}
            emptyTitle="No matching materials found"
          />
        )}
      </section>

      <Modal
        open={Boolean(previewMaterialId)}
        title="Extracted material text"
        description="Direct Apache Tika text extracted from this upload."
        onClose={() => setPreviewMaterialId(null)}
        maxWidth="max-w-3xl"
      >
        <MaterialReaderPanel
          materialId={previewMaterialId}
          onClose={() => setPreviewMaterialId(null)}
        />
      </Modal>
    </div>
  );
}
