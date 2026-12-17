import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { CHART_COLORS } from "../lib/chartUtils";
import LineupRow from "./LineupRow";
import BansStrip from "./BansStrip";

const gameDetailCache = new Map();
const gameDetailRequests = new Map();

function requestGameDetail(gameId) {
  if (gameDetailCache.has(gameId)) return Promise.resolve(gameDetailCache.get(gameId));
  if (gameDetailRequests.has(gameId)) return gameDetailRequests.get(gameId);

  const request = api.gameDetail(gameId)
    .then((data) => {
      gameDetailCache.set(gameId, data);
      return data;
    })
    .finally(() => gameDetailRequests.delete(gameId));
  gameDetailRequests.set(gameId, request);
  return request;
}

export default function GameDetail({ gameId }) {
  const [data, setData] = useState(() => gameDetailCache.get(gameId) ?? null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const cached = gameDetailCache.get(gameId);
    if (cached) {
      setData(cached);
      setError("");
      setLoading(false);
      return undefined;
    }

    setData(null);
    setError("");
    setLoading(true);
    requestGameDetail(gameId)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError?.message || "Không tải được dữ liệu game.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [gameId, retry]);

  if (error) return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-loss/30 bg-loss/10 px-3 py-2 text-xs text-loss">
      <span>{error}</span>
      <button
        type="button"
        onClick={() => setRetry((value) => value + 1)}
        className="rounded-md border border-loss/40 px-2.5 py-1 font-medium hover:bg-loss/10"
      >
        Thử lại
      </button>
    </div>
  );
  if (loading || !data) return (
    <div aria-label="Đang tải chi tiết game" className="animate-pulse space-y-2">
      <div className="skeleton h-4 w-24" />
      <div className="skeleton h-32 rounded-xl" />
    </div>
  );

  const teams = Array.isArray(data.teams) ? data.teams : [];
  const t1Team = teams.find((team) => team.team_id === 1);
  const opponentTeam = teams.find((team) => team.team_id !== 1);
  if (!t1Team || !opponentTeam) {
    return <p className="py-4 text-center text-xs text-textMuted">Không có đủ dữ liệu đội hình cho game này.</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 px-1 py-3 md:grid-cols-2">
      {[t1Team, opponentTeam].map((team) => {
        const side = String(team.side ?? "").toUpperCase();
        const sideColor = side === "BLUE" ? CHART_COLORS.blue : side === "RED" ? CHART_COLORS.redSide : CHART_COLORS.textMuted;
        const result = String(team.result ?? "").toUpperCase();
        const resultClass = result === "WIN"
          ? "border-win/30 bg-win/10 text-win"
          : result === "LOSS"
            ? "border-loss/30 bg-loss/10 text-loss"
            : "border-border bg-surface text-textMuted";
        const lineup = Array.isArray(team.lineup) ? team.lineup : [];
        const bans = Array.isArray(team.bans) ? team.bans : [];

        return (
          <section key={team.id_game_team ?? team.team_id} className="min-w-0 space-y-2.5">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <span className="truncate font-display text-sm font-semibold text-text">{team.team_name || "—"}</span>
              <div className="flex shrink-0 items-center gap-1.5">
                <span
                  className="rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase"
                  style={{ color: sideColor, borderColor: sideColor }}
                >
                  {side || "—"}
                </span>
                <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${resultClass}`}>
                  {result || "—"}
                </span>
              </div>
            </div>

            <div className="divide-y divide-border/40 rounded-xl border border-border bg-bg px-3 py-1.5">
              {lineup.map((pick, index) => (
                <LineupRow key={pick.pick_order ?? pick.id_player ?? index} pick={pick} />
              ))}
            </div>

            <BansStrip bans={bans} label={`${team.team_name || "Team"} bans`} />
          </section>
        );
      })}
    </div>
  );
}