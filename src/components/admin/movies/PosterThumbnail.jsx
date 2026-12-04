import { useMemo, useState } from "react";
import { Film } from "lucide-react";

/**
 * Movie poster thumbnail with graceful initials/film fallback when image URL fails.
 */
export default function PosterThumbnail({ src, title, size = "md" }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const showFallback = !src || failedSrc === src;

  const initials = useMemo(() => {
    const words = String(title || "CL")
      .replace(/[^a-zA-Z0-9\s]/g, "")
      .trim()
      .split(/\s+/);
    return words
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("");
  }, [title]);

  const sizeClass =
    size === "lg"
      ? "w-14 h-20 rounded-xl"
      : size === "sm"
        ? "w-9 h-12 rounded-lg"
        : "w-11 h-16 rounded-lg";

  if (showFallback) {
    return (
      <div
        className={`${sizeClass} border border-[#1E2638] bg-gradient-to-br from-[#181F30] to-[#111622] flex flex-col items-center justify-center shrink-0 text-[#FFC174]`}
        aria-hidden="true"
      >
        <Film className="w-3.5 h-3.5 mb-0.5 text-[#F59E0B]" />
        <span className="text-[9px] font-mono font-bold tracking-wider">
          {initials || "CL"}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title}
      onError={() => setFailedSrc(src)}
      className={`${sizeClass} object-cover border border-[#1E2638] bg-[#181F30] shrink-0`}
    />
  );
}
