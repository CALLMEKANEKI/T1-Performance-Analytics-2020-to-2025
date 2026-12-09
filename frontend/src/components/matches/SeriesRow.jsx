import { useEffect, useId, useState } from "react";
import { ChevronDown, Sword } from "lucide-react";
import clsx from "clsx";
import { api } from "../../lib/api";
import GameTabs from "./GameTabs";

const seriesDetailCache = new Map();
const seriesDetailRequests = new Map();

function requestSeriesDetail(seriesId) {
  if (seriesDetailCache.has(seriesId)) return Promise.resolve(seriesDetailCache.get(seriesId));
  if (seriesDetailRequests.has(seriesId)) return seriesDetailRequests.get(seriesId);

  const request = api.seriesDetail(seriesId)
    .then((data) => {
      const detail = { ...data, games: Array.isArray(data?.games) ? data.games : [] };
      seriesDetailCache.set(seriesId, detail);
      return detail;
    })
    .finally(() => seriesDetailRequests.delete(seriesId));
  seriesDetailRequests.set(seriesId, request);
  return request;
}

function formatDate(value) {
  if (!value) return "—";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year}` : "—";
}

function count(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : 0;
}

function SeriesRecord({ wins, losses }) {
  const won = wins > losses;
  const lost = losses > wins;
  return (
    <span className={`shrink-0 rounded-full border px-2.5 py-1 font-mono text-xs font-medium ${
      won ? "border-win/20 bg-win/10 text-win" : lost ? "border-loss/20 bg-loss/10 text-loss" : "border-border bg-surface text-textMuted"
    }`}>
      {wins}W {losses}L
    </span>
  );
}

export default function SeriesRow({ series }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(() => seriesDetailCache.get(series.id_series) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [activeGameId, setActiveGameId] = useState(null);
  const panelId = useId();
  const wins = count(series.t1_wins);
  const losses = count(series.t1_losses);

  useEffect(() => {
    if (!open || detail) return undefined;

    let cancelled = false;
    setLoading(true);
    setError("");
    requestSeriesDetail(series.id_series)
      .then((result) => {
        if (cancelled) return;
        setDetail(result);
        setActiveGameId(result.games[0]?.id_game ?? null);
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError?.message || "Không tải được chi tiết series.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [open, detail, series.id_series, retry]);

  const games = Array.isArray(detail?.games) ? detail.games : [];
  const detailContent = error ? (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs text-loss">
      <span>{error}</span>
      <button
        type="button"
        onClick={() => setRetry((value) => value + 1)}
        className="rounded-md border border-loss/40 px-2.5 py-1 font-medium hover:bg-loss/10"
      >
        Thử lại
      </button>
    </div>
  ) : loading || !detail ? (
    <div aria-label="Đang tải chi tiết series" className="space-y-2 py-3">
      <div className="skeleton h-4 w-32" />
      <div className="skeleton h-4 w-48" />
    </div>
  ) : games.length === 0 ? (
    <p className="py-4 text-center text-xs text-textMuted">Series này không có game nào.</p>
  ) : (
    <GameTabs games={games} activeGameId={activeGameId} onSelect={setActiveGameId} />
  );

  return (
    <div className={clsx(
      "overflow-hidden rounded-xl border border-border bg-surface transition-colors",
      open && "border-border/80"
    )}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`series-detail-${panelId}`}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full min-w-0 items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surfaceHover"
      >
        <SeriesRecord wins={wins} losses={losses} />
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <Sword size={12} aria-hidden="true" className="shrink-0 text-textMuted" />
          <span className="truncate text-sm font-medium text-text">T1 vs {series.opponent_name || "—"}</span>
        </span>
        <span className="shrink-0 font-mono text-xs text-textMuted">{formatDate(series.match_date)}</span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={clsx("shrink-0 text-textMuted transition-transform", open && "rotate-180")}
        />
      </button>

      <div
        id={`series-detail-${panelId}`}
        className={clsx("border-t border-border/50 bg-bg/20 px-4 pb-4 pt-3", !open && "hidden")}
      >
        {detailContent}
      </div>
    </div>
  );
}
