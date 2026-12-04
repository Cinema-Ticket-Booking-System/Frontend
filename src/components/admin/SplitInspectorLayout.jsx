import { X } from "lucide-react";

function formatInspectorWidth(width) {
  if (typeof width === "number") return `${width}px`;
  if (typeof width === "string" && width.trim()) return width.trim();
  return "360px";
}

/**
 * Responsive two-column admin workspace with fluid main content on the left
 * and a ~360px sticky right-hand inspector drawer.
 */
export default function SplitInspectorLayout({
  children,
  inspector = null,
  inspectorTitle,
  inspectorSubtitle,
  inspectorBadge = null,
  inspectorHeaderActions = null,
  onCloseInspector,
  emptyInspector = null,
  hideWhenEmpty = false,
  inspectorWidth = 360,
  stickyInspector = true,
  topAccent = true,
  className = "",
  mainClassName = "",
  inspectorClassName = "",
  inspectorHeaderClassName = "",
}) {
  const hasInspectorContent = Boolean(inspector);
  const showAside = hasInspectorContent || (!hideWhenEmpty && Boolean(emptyInspector));
  const resolvedWidth = formatInspectorWidth(inspectorWidth);

  return (
    <div
      className={`flex flex-col lg:flex-row lg:items-start gap-6 min-w-0 ${className}`.trim()}
    >
      {/* Main Workspace (Left) */}
      <div className={`flex-1 min-w-0 space-y-4 ${mainClassName}`.trim()}>
        {children}
      </div>

      {/* Right Inspector (~360px on lg+) */}
      {showAside && (
        <aside
          aria-label={inspectorTitle || "Detail inspector"}
          style={{ "--inspector-width": resolvedWidth }}
          className={`w-full lg:w-[var(--inspector-width)] shrink-0 rounded-xl border border-[#1E2638] bg-[#111622] overflow-hidden ${
            stickyInspector
              ? "lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:flex lg:flex-col"
              : ""
          } ${inspectorClassName}`.trim()}
        >
          {topAccent && (
            <div
              aria-hidden="true"
              className={`h-0.5 w-full bg-gradient-to-r from-transparent via-[#F59E0B]/70 to-transparent shrink-0 ${inspectorHeaderClassName}`.trim()}
            />
          )}

          {(inspectorTitle || inspectorBadge || inspectorHeaderActions || onCloseInspector) && (
            <div
              className={`px-4 py-3.5 border-b border-[#1E2638] flex items-start justify-between gap-3 shrink-0 ${inspectorHeaderClassName}`.trim()}
            >
              <div className="min-w-0 space-y-0.5">
                {inspectorTitle && (
                  <h2 className="text-sm font-semibold text-[#F8FAFC] truncate">
                    {inspectorTitle}
                  </h2>
                )}
                {inspectorSubtitle && (
                  <p className="text-[11px] font-mono text-[#94A3B8] truncate">
                    {inspectorSubtitle}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {inspectorBadge}
                {inspectorHeaderActions}
                {onCloseInspector && (
                  <button
                    type="button"
                    onClick={onCloseInspector}
                    aria-label="Close inspector"
                    className="p-1 rounded-lg text-slate-400 hover:text-[#F8FAFC] hover:bg-[#161B26] transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div
            className={
              stickyInspector ? "flex-1 overflow-y-auto min-h-0" : ""
            }
          >
            {hasInspectorContent ? inspector : emptyInspector}
          </div>
        </aside>
      )}
    </div>
  );
}
