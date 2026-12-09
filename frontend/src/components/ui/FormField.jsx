export default function FormField({
  label,
  name,
  error,
  invalid = false,
  helperText,
  select = false,
  children,
  className = '',
  ...props
}) {
  const isInvalid = Boolean(error || invalid);
  const inputClasses = `w-full rounded-[12px] border px-3.5 py-2.5 text-[14px] leading-[1.45] text-[#142543] transition outline-none placeholder:text-[#64748b] focus:ring-2 disabled:cursor-not-allowed disabled:bg-[#f8fafc] disabled:text-[#64748b] disabled:opacity-50 ${
    isInvalid
      ? 'border-[#ef4444] bg-[#fff1f2]/40 focus:border-[#ef4444] focus:ring-[#fff1f2]'
      : 'border-[#e2e8f0] bg-white focus:border-[#2563eb] focus:ring-[#eff6ff]'
  } ${className}`;

  return (
    <div className="w-full">
      {label ? (
        <label
          htmlFor={name}
          className="mb-1.5 block text-[12px] leading-[1.45] font-semibold text-[#64748b]"
        >
          {label}
          {props.required ? <span className="ml-0.5 text-[#ef4444]">*</span> : null}
        </label>
      ) : null}
      {select ? (
        <select
          id={name}
          name={name}
          aria-invalid={isInvalid || undefined}
          className={inputClasses}
          {...props}
        >
          {children}
        </select>
      ) : (
        <input
          id={name}
          name={name}
          aria-invalid={isInvalid || undefined}
          className={inputClasses}
          {...props}
        />
      )}
      {error || helperText ? (
        <p
          className={`mt-1.5 text-[12px] leading-[1.45] ${
            error ? 'font-semibold text-[#b91c1c]' : 'text-[#64748b]'
          }`}
        >
          {error || helperText}
        </p>
      ) : null}
    </div>
  );
}
