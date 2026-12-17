import { useEffect, useId, useState } from "react";
import { ChevronDown, Trophy } from "lucide-react";
import clsx from "clsx";
import { api } from "../../lib/api";
import SeriesRow from "./SeriesRow";

const seriesListCache = new Map();
const seriesListRequests = new Map();

function requestTournamentSeries(tournamentId) {
  if (seriesListCache.has(tournamentId)) return Promise.resolve(seriesListCache.get(tournamentId));
  if (seriesListRequests.has(tournamentId)) return seriesListRequests.get(tournamentId);

  const request = api.matches({ tournamentId, pageSize: 100 })
    .then((data) => {
      const series = Array.isArray(data) ? data : [];
      seriesListCache.set(tournamentId, series);
      return series;
    })
    .finally(() => seriesListRequests.delete(tournamentId));
  seriesListRequests.set(tournamentId, request);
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

function TournamentRecord({ wins, losses, total }) {
  const won = wins > losses;
  const lost = losses > wins;
  const percentage = total > 0 ? `${Math.round((wins / total) * 100)}%` : "—";
  return (
    <span className={`shrink-0 rounded-full border px-2.5 py-1 font-mono text-xs font-medium ${
      won ? "border-win/20 bg-win/10 text-win" : lost ? "border-loss/20 bg-loss/10 text-loss" : "border-border bg-surface text-textMuted"
    }`}>
      {wins}W {losses}L · {percentage}
    </span>
  );
}

export default function TournamentCard({ tournament }) {
  const [open, setOpen] = useState(false);
  const [series, setSeries] = useState(() => seriesListCache.get(tournament.id_tournament) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const panelId = useId();

  useEffect(() => {
    if (!open || series !== null) return undefined;

    let cancelled = false;
    setLoading(true);
    setError("");
    requestTournamentSeries(tournament.id_tournament)
      .then((result) => {
        if (!cancelled) setSeries(result);
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError?.message || "Không tải được danh sách series.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [open, series, tournament.id_tournament, retry]);

  const wins = count(tournament.t1_wins);
  const total = count(tournament.total_games);
  const losses = Math.max(total - wins, 0);

  return (
    <article className={clsx(
      "overflow-hidden rounded-xl border transition-all duration-200",
      open ? "border-border/80 shadow-md" : "border-border"
    )}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`tournament-series-${panelId}`}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full min-w-0 items-center gap-3 bg-surface px-4 py-4 text-left transition-colors hover:bg-surfaceHover sm:gap-4 sm:px-5"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/20 bg-accent/10">
          <Trophy size={16} aria-hidden="true" className="text-accent" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-sm font-semibold text-text">
            {tournament.tournament_name || "—"}
          </span>
          <span className="mt-0.5 block truncate text-xs text-textMuted">
            {formatDate(tournament.start_date)} — {formatDate(tournament.end_date)}
            <span className="mx-1.5 text-border">·</span>
            {count(tournament.total_series)} series · {total} games
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2 sm:gap-3">
          <TournamentRecord wins={wins} losses={losses} total={total} />
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={clsx("text-textMuted transition-transform", open && "rotate-180")}
          />
        </span>
      </button>

      <div
        id={`tournament-series-${panelId}`}
        className={clsx("space-y-2 border-t border-border bg-bg/30 px-3 py-3 sm:px-4", !open && "hidden")}
      >
        {error ? (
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
        ) : loading || series === null ? (
          <div aria-label="Đang tải danh sách series" className="space-y-2 py-2">
            {[...Array(3)].map((_, index) => <div key={index} className="skeleton h-12 rounded-xl" />)}
          </div>
        ) : series.length === 0 ? (
          <p className="py-3 text-center text-xs text-textMuted">Giải đấu này chưa có series.</p>
        ) : (
          series.map((item) => <SeriesRow key={item.id_series} series={item} />)
        )}
      </div>
    </article>
  );
}
