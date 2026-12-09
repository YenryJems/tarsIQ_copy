import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileText, Image as ImageIcon } from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import LoadingState from '@/components/ui/LoadingState';
import { toApiError } from '@/lib/httpClient';
import { materialApi } from '../api/materialApi';

function isPdfMaterial(filename = '', contentType = '') {
  return (
    String(contentType).toLowerCase().includes('pdf') ||
    String(filename).toLowerCase().endsWith('.pdf')
  );
}

function isImageMaterial(filename = '', contentType = '') {
  const ct = String(contentType).toLowerCase();
  const fn = String(filename).toLowerCase();
  return (
    ct.startsWith('image/') ||
    fn.endsWith('.png') ||
    fn.endsWith('.jpg') ||
    fn.endsWith('.jpeg')
  );
}

export default function MaterialReaderPanel({ materialId, onClose }) {
  const [viewMode, setViewMode] = useState('file');
  const [blobUrl, setBlobUrl] = useState(null);

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['material-text', materialId],
    queryFn: () => materialApi.getMaterialText(materialId),
    enabled: Boolean(materialId),
  });

  const filename = data?.originalFilename || 'Study material';
  const contentType = data?.contentType || '';
  const extractedText = String(data?.extractedText ?? '');
  const isPdf = isPdfMaterial(filename, contentType);
  const isImage = isImageMaterial(filename, contentType);
  const supportsNativeFile = isPdf || isImage;

  const {
    data: fileBlob,
    isLoading: fileLoading,
    isError: fileError,
  } = useQuery({
    queryKey: ['material-file', materialId],
    queryFn: () => materialApi.getMaterialFileBlob(materialId),
    enabled: Boolean(materialId && data && supportsNativeFile),
    retry: false,
  });

  useEffect(() => {
    setViewMode('file');
  }, [materialId]);

  useEffect(() => {
    if (!fileBlob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      setBlobUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(fileBlob);
    setBlobUrl(url);
    return () => {
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(url);
      }
    };
  }, [fileBlob]);

  const handleDownload = async () => {
    try {
      const blob = fileBlob || (await materialApi.getMaterialFileBlob(materialId));
      if (!blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    } catch {
      // ignore download failure
    }
  };

  if (!materialId) {
    return (
      <EmptyState
        title="Select a material to read"
        message="Choose any uploaded room material to view the original file or study text."
      />
    );
  }

  if (isLoading) {
    return <LoadingState message="Loading material..." variant="page" />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Could not load material"
        message={toApiError(error).message}
        actionLabel="Try again"
        onAction={refetch}
      />
    );
  }

  const showNativeView = supportsNativeFile && viewMode === 'file' && !fileError;

  return (
    <section
      aria-label="Material reader"
      className="space-y-4 rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e2e8f0] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#eff6ff] text-[#2563eb]">
            {isImage ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
          </div>
          <div>
            <h3 className="text-[16px] font-semibold text-[#142543]">{filename}</h3>
            <p className="text-[12px] text-[#64748b]">
              {isPdf
                ? 'Original PDF file'
                : isImage
                  ? 'Original image file'
                  : `${extractedText.length.toLocaleString()} characters`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPdf && extractedText.trim() ? (
            <div className="inline-flex rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-0.5 text-[12px] font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('file')}
                className={`cursor-pointer rounded-[8px] px-2.5 py-1 transition ${
                  viewMode === 'file' ? 'bg-white text-[#2563eb] shadow-2xs' : 'text-[#64748b]'
                }`}
              >
                Original PDF
              </button>
              <button
                type="button"
                onClick={() => setViewMode('text')}
                className={`cursor-pointer rounded-[8px] px-2.5 py-1 transition ${
                  viewMode === 'text' ? 'bg-white text-[#2563eb] shadow-2xs' : 'text-[#64748b]'
                }`}
              >
                Text view
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#142543] transition hover:bg-[#f8fafc]"
          >
            <Download className="h-3.5 w-3.5 text-[#2563eb]" />
            Download
          </button>

          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-[10px] border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#64748b] transition hover:bg-[#f8fafc] hover:text-[#142543]"
            >
              Close reader
            </button>
          ) : null}
        </div>
      </div>

      {showNativeView ? (
        fileLoading ? (
          <LoadingState message="Loading original file..." variant="page" />
        ) : blobUrl ? (
          isPdf ? (
            <iframe
              title={filename}
              src={blobUrl}
              className="h-[68vh] w-full rounded-[12px] border border-[#e2e8f0] bg-[#f8fafc]"
            />
          ) : (
            <div className="flex max-h-[68vh] items-center justify-center overflow-auto rounded-[12px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <img
                src={blobUrl}
                alt={filename}
                className="max-h-[62vh] max-w-full rounded-[8px] object-contain"
              />
            </div>
          )
        ) : (
          <EmptyState
            title="Preview unavailable"
            message="Use the Download button above to open this file."
          />
        )
      ) : extractedText.trim() ? (
        <pre className="max-h-[60vh] overflow-y-auto whitespace-pre-wrap rounded-[12px] border border-[#e2e8f0] bg-[#f8fafc] p-4 font-sans text-[14px] leading-[1.6] text-[#142543]">
          {extractedText}
        </pre>
      ) : (
        <EmptyState
          title="Visual file — no plain text extracted"
          message="Use Original PDF view or Download above to inspect this file."
        />
      )}
    </section>
  );
}
