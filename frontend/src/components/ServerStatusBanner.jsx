import { useEffect, useState } from "react";

export default function ServerStatusBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const show = () => setVisible(true);
    const hide = () => setVisible(false);
    window.addEventListener("api:slow-start", show);
    window.addEventListener("api:slow-end", hide);
    return () => {
      window.removeEventListener("api:slow-start", show);
      window.removeEventListener("api:slow-end", hide);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-4 rounded-lg border border-border bg-surface px-4 py-3 text-sm text-textMuted"
    >
      Server đang khởi động, vui lòng chờ…
    </div>
  );
}
