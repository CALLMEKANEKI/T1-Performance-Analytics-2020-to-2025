import { useState } from "react";
import { STATIC_BASE } from "../lib/api";
import ChampionAvatar from "./ChampionAvatar";

function displayPosition(value) {
  const position = String(value ?? "").trim();
  return !position || position.toLowerCase() === "nan" ? "—" : position.toUpperCase();
}

export default function LineupRow({ pick }) {
  const [playerImgError, setPlayerImgError] = useState(false);
  const playerName = String(pick?.ingame_name ?? "").trim();
  const championName = String(pick?.champion_name ?? "").trim();

  return (
    <div className="flex items-center gap-3 py-1.5">
      <ChampionAvatar championName={championName} size={36} className="rounded-lg" />

      {playerImgError || !playerName ? (
        <div
          role="img"
          aria-label={`${playerName || "Unknown player"} player avatar`}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-bg"
        >
          <span className="font-display text-[10px] font-bold text-textMuted">
            {playerName.charAt(0).toUpperCase() || "?"}
          </span>
        </div>
      ) : (
        <img
          src={`${STATIC_BASE}/static/players/${encodeURIComponent(playerName)}.png`}
          alt={`${playerName} player avatar`}
          className="h-7 w-7 shrink-0 rounded-full border border-border bg-bg object-cover"
          onError={() => setPlayerImgError(true)}
        />
      )}

      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-text">{playerName || "—"}</div>
        <div className="truncate text-xs text-textMuted">{championName || "—"}</div>
      </div>

      <span className="shrink-0 rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] uppercase text-textMuted">
        {displayPosition(pick?.position)}
      </span>
    </div>
  );
}