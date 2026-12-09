import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, FileText, Image as ImageIcon, Search, X } from 'lucide-react';

function getFileTypeTag(material) {
  const ct = String(material?.contentType || '').toLowerCase();
  const fn = String(material?.originalFilename || '').toLowerCase();
  if (ct.includes('pdf') || fn.endsWith('.pdf')) return 'PDF';
  if (ct.startsWith('image/') || fn.endsWith('.png') || fn.endsWith('.jpg') || fn.endsWith('.jpeg')) {
    return 'IMG';
  }
  return 'TXT';
}

export default function MaterialPicker({
  materials = [],
  selectedIds = [],
  onChangeSelectedIds,
  maxSelection = null,
  label = 'Room materials',
  emptyMessage = 'No room materials uploaded yet.',
  onGoToMaterials,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);

  const normalizedSelected = useMemo(
    () => (selectedIds || []).map((id) => Number(id)),
    [selectedIds]
  );

  const readyMaterials = useMemo(
    () => (materials || []).filter((m) => m.status === 'COMPLETED' || Number(m.extractedTextLength || 0) > 0),
    [materials]
  );

  const selectedMaterials = useMemo(
    () => readyMaterials.filter((m) => normalizedSelected.includes(Number(m.id))),
    [readyMaterials, normalizedSelected]
  );

  const filteredMaterials = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return readyMaterials;
    return readyMaterials.filter((m) =>
      String(m.originalFilename || '').toLowerCase().includes(q)
    );
  }, [readyMaterials, query]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const maxReached = Boolean(maxSelection && normalizedSelected.length >= maxSelection);

  const toggleId = (matId) => {
    const numId = Number(matId);
    if (normalizedSelected.includes(numId)) {
      onChangeSelectedIds?.(normalizedSelected.filter((id) => id !== numId));
      return;
    }
    if (maxSelection && normalizedSelected.length >= maxSelection) return;
    onChangeSelectedIds?.([...normalizedSelected, numId]);
  };

  if (readyMaterials.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-dashed border-[#cbd5e1] bg-white px-3.5 py-2.5 text-[12px] text-[#64748b]">
        <span>{emptyMessage}</span>
        {onGoToMaterials ? (
          <button
            type="button"
            onClick={onGoToMaterials}
            className="cursor-pointer font-semibold text-[#2563eb] hover:underline"
          >
            Go to Materials →
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-[#cbd5e1] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#142543] shadow-2xs transition hover:border-[#2563eb] hover:bg-[#f8fafc]"
        >
          <FileText className="h-4 w-4 text-[#2563eb]" />
          <span>
            {selectedMaterials.length > 0
              ? `Attached materials (${selectedMaterials.length}${maxSelection ? `/${maxSelection}` : ''})`
              : `Select ${label.toLowerCase()}`}
          </span>
          <ChevronDown
            className={`h-4 w-4 text-[#64748b] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {selectedMaterials.length > 0 ? (
          <button
            type="button"
            onClick={() => onChangeSelectedIds?.([])}
            className="cursor-pointer text-[12px] font-semibold text-[#64748b] hover:text-[#142543] hover:underline"
          >
            Clear selection
          </button>
        ) : null}
      </div>

      {/* Compact Selected Chips */}
      {selectedMaterials.length > 0 ? (
        <div className="flex flex-wrap gap-1.5" aria-label="Selected materials">
          {selectedMaterials.map((mat) => {
            const tag = getFileTypeTag(mat);
            return (
              <span
                key={mat.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2563eb]/30 bg-[#eff6ff] py-1 pr-2 pl-2.5 text-[12px] font-medium text-[#1e3a8a]"
              >
                <span className="rounded bg-white px-1 py-0.5 text-[10px] font-bold text-[#2563eb]">
                  {tag}
                </span>
                <span className="max-w-[200px] truncate">{mat.originalFilename}</span>
                <button
                  type="button"
                  aria-label={`Remove ${mat.originalFilename}`}
                  onClick={() => toggleId(mat.id)}
                  className="cursor-pointer rounded-full p-0.5 text-[#2563eb] hover:bg-[#dbeafe]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      ) : null}

      {/* Searchable Scrollable Picker Popover */}
      {open ? (
        <div
          role="dialog"
          aria-label={`Select ${label}`}
          className="absolute left-0 z-30 mt-1 w-full max-w-md rounded-[14px] border border-[#e2e8f0] bg-white p-3 shadow-xl"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#94a3b8]" />
            <input
              type="search"
              aria-label="Search room materials"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Search ${readyMaterials.length} material${readyMaterials.length === 1 ? '' : 's'}...`}
              className="w-full rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] py-2 pr-3 pl-8 text-[13px] text-[#142543] outline-none placeholder:text-[#94a3b8] focus:border-[#2563eb] focus:bg-white"
            />
          </div>

          <div
            role="listbox"
            aria-multiselectable="true"
            className="mt-2.5 max-h-60 space-y-1 overflow-y-auto pr-1"
          >
            {filteredMaterials.length === 0 ? (
              <p className="py-4 text-center text-[12px] text-[#64748b]">
                No materials match &ldquo;{query}&rdquo;.
              </p>
            ) : (
              filteredMaterials.map((mat) => {
                const numId = Number(mat.id);
                const selected = normalizedSelected.includes(numId);
                const disabled = !selected && maxReached;
                const tag = getFileTypeTag(mat);

                return (
                  <button
                    key={mat.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    disabled={disabled}
                    onClick={() => toggleId(numId)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13px] transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      selected
                        ? 'bg-[#eff6ff] font-semibold text-[#1e3a8a]'
                        : 'text-[#142543] hover:bg-[#f8fafc]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {tag === 'IMG' ? (
                        <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[#7c3aed]" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#2563eb]" />
                      )}
                      <span className="truncate">{mat.originalFilename}</span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="rounded bg-[#f1f5f9] px-1.5 py-0.5 text-[10px] font-bold text-[#64748b]">
                        {tag}
                      </span>
                      <span
                        className={`grid h-4 w-4 place-items-center rounded border ${
                          selected
                            ? 'border-[#2563eb] bg-[#2563eb] text-white'
                            : 'border-[#cbd5e1] bg-white'
                        }`}
                      >
                        {selected ? <Check className="h-3 w-3" /> : null}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-[#e2e8f0] pt-2 text-[11px] text-[#64748b]">
            <span>
              {maxSelection
                ? `${normalizedSelected.length}/${maxSelection} max selected`
                : `${normalizedSelected.length} selected`}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="cursor-pointer rounded-[8px] bg-[#2563eb] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[#1e3a8a]"
            >
              Done
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
