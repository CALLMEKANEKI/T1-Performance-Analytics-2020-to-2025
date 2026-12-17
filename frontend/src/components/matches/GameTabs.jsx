import { Youtube } from "lucide-react";
import GameDetail from "../GameDetail";

export default function GameTabs({ games, activeGameId, onSelect }) {
  const activeGame = games.find((game) => game.id_game === activeGameId) ?? games[0];
  if (!activeGame) return <p className="py-4 text-center text-xs text-textMuted">Series không có game nào.</p>;

  const vodUrl = typeof activeGame.link === "string" ? activeGame.link.trim() : "";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Games in this series" className="flex flex-wrap gap-2">
          {games.map((game) => {
            const selected = game.id_game === activeGame.id_game;
            const won = game.t1_result === "WIN";
            return (
              <button
                key={game.id_game}
                id={`game-tab-${game.id_game}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`game-panel-${game.id_game}`}
                aria-label={`Game ${game.game_number}, T1 ${won ? "win" : "loss"}`}
                onClick={() => onSelect(game.id_game)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-xs transition-colors ${
                  selected
                    ? "border-accent/40 bg-accent/10 text-accent"
                    : "border-border bg-surface text-textMuted hover:text-text"
                }`}
              >
                Game {game.game_number}
                <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${won ? "bg-win" : "bg-loss"}`} />
              </button>
            );
          })}
        </div>

        {vodUrl && (
          <a
            href={vodUrl}
            target="_blank"
            rel="noreferrer"
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-textMuted transition-colors hover:border-accent/30 hover:text-accent"
          >
            <Youtube size={13} aria-hidden="true" /> Open VOD
          </a>
        )}
      </div>

      {games.map((game) => {
        const selected = game.id_game === activeGame.id_game;
        return (
          <div
            key={game.id_game}
            id={`game-panel-${game.id_game}`}
            role="tabpanel"
            aria-labelledby={`game-tab-${game.id_game}`}
            hidden={!selected}
          >
            {selected && <GameDetail gameId={game.id_game} />}
          </div>
        );
      })}
    </div>
  );
}
