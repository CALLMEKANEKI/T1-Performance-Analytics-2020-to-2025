import { useEffect, useRef } from "react";
import { Lock } from "lucide-react";

export default function FeatureLockedModal({ onClose }) {
  const closeRef = useRef(null);

  useEffect(() => {
    const previous = document.activeElement;
    closeRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 animate-fade-in"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="feature-locked-title"
        className="bg-surface border border-border rounded-xl p-6 w-[calc(100%-2rem)] max-w-sm shadow-xl"
      >
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center shrink-0">
            <Lock size={16} className="text-accent" />
          </div>
          <h3 id="feature-locked-title" className="font-display font-semibold text-text">Chức năng bị khoá</h3>
        </div>
        <p className="text-sm text-textMuted leading-relaxed mb-5">
          Chức năng này hiện chưa khả dụng trong phiên bản Demo.
        </p>
        <button
          ref={closeRef}
          onClick={onClose}
          className="w-full px-4 py-2 text-sm bg-surfaceHover border border-border rounded-lg text-text hover:bg-surface transition-colors"
        >
          Đóng
        </button>
      </div>
    </div>
  );
}
