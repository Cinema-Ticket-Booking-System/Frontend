import { ChevronDown, Search, X } from "lucide-react";

/**
 * Unified search input, quick filter pills, optional dropdown selects, and right-aligned action controls.
 *
 * Layout: a top row with the search field plus selects/actions, then a full-width
 * pill row so status chips never wrap unevenly against the search input.
 */
export default function SearchFilterBar({
  searchValue = "",
  onSearchChange,
  searchPlaceholder = "Search...",
  searchAriaLabel = "Filter records",
  filters = [],
  activeFilter,
  onFilterChange,
  selects = [],
  actions = null,
  children = null,
  className = "",
}) {
  const hasFilters = Array.isArray(filters) && filters.length > 0;
  const hasSelects = Array.isArray(selects) && selects.length > 0;
  const hasActions = Boolean(actions);
  const hasTopRow = Boolean(onSearchChange) || hasSelects || hasActions;

  return (
    <div
      className={`rounded-xl border border-[#1E2638] bg-[#111622] p-3 space-y-2.5 ${className}`.trim()}
    >
      {hasTopRow && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          {/* Search Input */}
          {onSearchChange && (
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchAriaLabel}
                className="w-full bg-[#161B26] border border-[#1E2638] rounded-lg pl-9 pr-8 py-2 text-xs sm:text-[13px] text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60 transition"
              />
              {searchValue && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear filter search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-[#F8FAFC] transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Compact Dropdown Filters + Right Actions */}
          {(hasSelects || hasActions) && (
            <div className="flex items-center gap-2 flex-wrap sm:ml-auto shrink-0">
              {selects.map((select) => (
                <label
                  key={select.id}
                  className="relative inline-flex items-center gap-1.5 bg-[#161B26] border border-[#1E2638] rounded-lg pl-2.5 pr-7 py-2 text-xs text-[#94A3B8] focus-within:border-[#F59E0B]/60 cursor-pointer"
                >
                  {select.label && (
                    <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                      {select.label}:
                    </span>
                  )}
                  <select
                    value={select.value}
                    onChange={(e) => select.onChange?.(e.target.value)}
                    aria-label={select.ariaLabel || select.label || select.id}
                    className="appearance-none bg-transparent text-xs text-[#F8FAFC] focus:outline-none cursor-pointer pr-0"
                  >
                    {(select.options || []).map((opt) => (
                      <option
                        key={opt.value}
                        value={opt.value}
                        className="bg-[#111622] text-[#F8FAFC]"
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                </label>
              ))}

              {hasActions && (
                <div className="flex items-center gap-2 flex-wrap sm:ml-auto shrink-0">
                  {actions}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Quick Filter Pills */}
      {hasFilters && (
        <div
          role="group"
          aria-label="Status filters"
          className="flex items-center gap-1.5 flex-wrap"
        >
          {filters.map((filter) => {
            const isActive = activeFilter === filter.id;
            const Icon = filter.icon || null;
            return (
              <button
                key={filter.id}
                type="button"
                onClick={() => onFilterChange?.(filter.id)}
                aria-pressed={isActive}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border transition ${
                  isActive
                    ? "bg-[#F59E0B] text-[#0B0E14] border-[#F59E0B] font-semibold shadow-[0_0_16px_-5px_rgba(245,158,11,0.45)]"
                    : "bg-[#161B26] text-[#94A3B8] border-[#1E2638] hover:text-[#F8FAFC] hover:border-[#2A344B]"
                }`}
              >
                {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
                <span>{filter.label}</span>
                {filter.count !== undefined && filter.count !== null && (
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full leading-none ${
                      isActive
                        ? "bg-[#0B0E14]/20 text-[#0B0E14]"
                        : "bg-[#111622] text-slate-400"
                    }`}
                  >
                    {filter.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {children}
    </div>
  );
}
