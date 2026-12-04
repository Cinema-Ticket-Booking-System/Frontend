const WIDTHS = {
  narrow: "max-w-3xl",
  default: "max-w-7xl",
  wide: "max-w-[1440px]",
};

/**
 * Shared horizontal container for customer-facing pages (T-21 page containers).
 */
export function PageContainer({
  as: Tag = "div",
  size = "default",
  className = "",
  children,
  ...rest
}) {
  return (
    <Tag
      className={`mx-auto w-full ${WIDTHS[size] || WIDTHS.default} px-4 sm:px-6 lg:px-8 ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export function PageHeader({
  eyebrow = "",
  title,
  description = "",
  actions = null,
  className = "",
}) {
  return (
    <div
      className={`flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between ${className}`}
    >
      <div className="space-y-1.5">
        {eyebrow && (
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#94A3B8]">
            {eyebrow}
          </p>
        )}
        <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC] sm:text-2xl">
          {title}
        </h1>
        {description && (
          <p className="max-w-2xl text-[13px] leading-relaxed text-[#94A3B8]">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

export function SectionHeading({ title, meta = "", action = null, className = "" }) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 ${className}`}
    >
      <div className="flex items-center gap-2">
        <h2 className="text-[15px] font-bold tracking-tight text-[#F8FAFC]">
          {title}
        </h2>
        {meta && (
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#64748B]">
            {meta}
          </span>
        )}
      </div>
      {action}
    </div>
  );
}

export default PageContainer;
