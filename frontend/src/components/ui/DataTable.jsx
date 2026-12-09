import EmptyState from './EmptyState';
import { SkeletonTable } from './Skeleton';

export default function DataTable({
  columns,
  rows,
  getRowId = (row) => row.id,
  emptyTitle,
  loading = false,
  onRowClick,
  selectedRowId,
}) {
  if (loading) {
    return <SkeletonTable rows={4} columns={columns?.length || 4} />;
  }

  if (!rows.length) {
    return <EmptyState title={emptyTitle || 'No records to display'} />;
  }

  return (
    <div className="overflow-x-auto rounded-[16px] border border-[#e2e8f0] bg-white shadow-[var(--shadow-soft-card)]">
      <table className="w-full border-collapse text-left text-[14px]">
        <thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
          <tr>
            {columns.map((column) => (
              <th
                key={column.id}
                className={`px-4 py-3 text-[12px] leading-[1.45] font-semibold text-[#64748b] ${
                  column.align === 'right'
                    ? 'text-right'
                    : column.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                }`}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e2e8f0]/70">
          {rows.map((row) => {
            const rowId = getRowId(row);
            const isSelected = selectedRowId !== undefined && selectedRowId === rowId;
            return (
              <tr
                key={rowId}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`transition ${onRowClick ? 'cursor-pointer' : ''} ${
                  isSelected ? 'bg-[#eff6ff]' : 'hover:bg-[#f8fafc]'
                }`}
              >
                {columns.map((column) => (
                  <td
                    key={column.id}
                    className={`px-4 py-3 text-[#142543] ${
                      column.align === 'right'
                        ? 'text-right'
                        : column.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                    }`}
                  >
                    {column.render ? column.render(row) : row[column.id]}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
