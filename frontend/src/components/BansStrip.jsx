import ChampionAvatar from "./ChampionAvatar";

export default function BansStrip({ bans, label }) {
  return (
    <div>
      <div className="mb-1.5 text-[10px] font-medium uppercase tracking-wider text-textMuted">
        {label}
      </div>
      {Array.isArray(bans) && bans.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {bans.map((ban, index) => {
            const championName = String(ban?.champion_name ?? "").trim();
            return (
              <span
                key={ban?.ban_order ?? championName ?? index}
                className="group relative"
                title={championName || "Champion bị ban"}
                role="img"
                aria-label={`${championName || "Champion"} bị ban`}
              >
                <ChampionAvatar
                  championName={championName}
                  size={28}
                  className="rounded-lg opacity-40 grayscale"
                />
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="absolute h-px w-[90%] rotate-45 bg-loss" />
                  <span className="absolute h-px w-[90%] -rotate-45 bg-loss" />
                </span>
              </span>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-textMuted">Không có bans.</p>
      )}
    </div>
  );
}