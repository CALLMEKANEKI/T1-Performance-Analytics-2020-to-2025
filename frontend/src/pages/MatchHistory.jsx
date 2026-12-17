import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Panel from "../components/Panel";
import TournamentCard from "../components/matches/TournamentCard";
import { api } from "../lib/api";

const PAGE_SIZE = 10;
const TOURNAMENT_OPTIONS_PAGE_SIZE = 100;
const REQUEST_DEBOUNCE_MS = 120;

export default function MatchHistory() {
  const [tournaments, setTournaments] = useState([]);
  const [page, setPage] = useState(1);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedTournamentId, setSelectedTournamentId] = useState("");
  const [tournamentOptions, setTournamentOptions] = useState([]);
  const [optionsDateKey, setOptionsDateKey] = useState("");
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [optionsRetry, setOptionsRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [listRetry, setListRetry] = useState(0);

  const dateFilterKey = `${startDate}|${endDate}`;

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setOptionsLoading(true);
    setOptionsError("");

    const timer = setTimeout(() => {
      api.matchesTournaments({
        startDate,
        endDate,
        page: 1,
        pageSize: TOURNAMENT_OPTIONS_PAGE_SIZE,
      }, { signal: controller.signal })
        .then((data) => {
          if (cancelled) return;
          setTournamentOptions(Array.isArray(data) ? data : []);
          setOptionsDateKey(dateFilterKey);
        })
        .catch((requestError) => {
          if (cancelled || requestError?.name === "AbortError") return;
          setTournamentOptions([]);
          setOptionsDateKey(dateFilterKey);
          setOptionsError(requestError?.message || "Không tải được danh sách giải đấu.");
        })
        .finally(() => {
          if (!cancelled) setOptionsLoading(false);
        });
    }, REQUEST_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [startDate, endDate, optionsRetry]);

  useEffect(() => {
    if (optionsLoading || optionsDateKey !== dateFilterKey || optionsError) return;
    if (selectedTournamentId && !tournamentOptions.some(
      (tournament) => String(tournament.id_tournament) === selectedTournamentId
    )) {
      setSelectedTournamentId("");
      setPage(1);
    }
  }, [
    selectedTournamentId,
    tournamentOptions,
    optionsDateKey,
    dateFilterKey,
    optionsLoading,
    optionsError,
  ]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setTournaments([]);
    setError("");

    if (optionsLoading || optionsDateKey !== dateFilterKey) {
      return () => {
        cancelled = true;
        controller.abort();
      };
    }

    const timer = setTimeout(() => {
      api.matchesTournaments({
        startDate,
        endDate,
        tournamentId: selectedTournamentId || undefined,
        page,
        pageSize: PAGE_SIZE,
      }, { signal: controller.signal })
        .then((data) => {
          if (!cancelled) setTournaments(Array.isArray(data) ? data : []);
        })
        .catch((requestError) => {
          if (!cancelled && requestError?.name !== "AbortError") {
            setError(requestError?.message || "Không tải được dữ liệu giải đấu.");
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, REQUEST_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    page,
    startDate,
    endDate,
    selectedTournamentId,
    optionsDateKey,
    optionsLoading,
    dateFilterKey,
    listRetry,
  ]);

  function clearFilters() {
    setStartDate("");
    setEndDate("");
    setSelectedTournamentId("");
    setPage(1);
  }

  const noFilters = !startDate && !endDate && !selectedTournamentId;

  return (
    <div className="space-y-6">
      <header className="animate-fade-in">
        <h1 className="font-display text-2xl font-bold tracking-tight text-text">Match History</h1>
        <p className="mt-1 text-sm text-textMuted">Lịch sử thi đấu T1. Nhấn vào tournament để xem series.</p>
      </header>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:min-w-[180px]">
            <label htmlFor="matches-start-date">Từ ngày</label>
            <input
              id="matches-start-date"
              type="date"
              aria-label="From date"
              value={startDate}
              onChange={(event) => {
                setStartDate(event.target.value);
                setPage(1);
              }}
              className="w-full min-w-0 rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
              style={{ colorScheme: "dark" }}
            />
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:min-w-[180px]">
            <label htmlFor="matches-end-date">Đến ngày</label>
            <input
              id="matches-end-date"
              type="date"
              aria-label="To date"
              value={endDate}
              onChange={(event) => {
                setEndDate(event.target.value);
                setPage(1);
              }}
              className="w-full min-w-0 rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
              style={{ colorScheme: "dark" }}
            />
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:min-w-[220px]">
            <label htmlFor="matches-tournament">Giải đấu</label>
            <select
              id="matches-tournament"
              aria-label="Tournament"
              value={selectedTournamentId}
              disabled={optionsLoading || !!optionsError}
              onChange={(event) => {
                setSelectedTournamentId(event.target.value);
                setPage(1);
              }}
              className="w-full min-w-0 rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              style={{ colorScheme: "dark" }}
            >
              <option value="">
                {optionsLoading ? "Đang tải giải đấu…" : tournamentOptions.length ? "Tất cả" : "Không có giải đấu phù hợp"}
              </option>
              {tournamentOptions.map((tournament) => (
                <option key={tournament.id_tournament} value={String(tournament.id_tournament)}>
                  {tournament.tournament_name}
                </option>
              ))}
            </select>
            {optionsLoading && <span role="status" className="text-xs text-textMuted">Đang tải lựa chọn giải đấu…</span>}
            {optionsError && (
              <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-loss">
                <span>{optionsError}</span>
                <button
                  type="button"
                  onClick={() => setOptionsRetry((value) => value + 1)}
                  className="rounded border border-loss/40 px-2 py-1 font-medium hover:bg-loss/10"
                >
                  Thử lại
                </button>
              </div>
            )}
          </div>

          {!noFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg px-3 py-2 text-sm text-textMuted transition-colors hover:bg-surfaceHover hover:text-accent"
            >
              Xóa filter
            </button>
          )}

          <span aria-live="polite" className="ml-auto shrink-0 text-xs text-textMuted">
            {tournaments.length} tournament hiện tại
          </span>
        </div>
      </Panel>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-loss/30 bg-loss/10 px-4 py-3 text-sm text-loss">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setListRetry((value) => value + 1)}
            className="rounded-md border border-loss/40 px-3 py-1.5 font-medium hover:bg-loss/10"
          >
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Tournament results" className="space-y-3">
        {loading ? (
          [...Array(4)].map((_, index) => <div key={index} aria-hidden="true" className="skeleton h-16 rounded-xl" />)
        ) : error ? null : tournaments.length > 0 ? (
          tournaments.map((tournament) => (
            <TournamentCard key={tournament.id_tournament} tournament={tournament} />
          ))
        ) : page > 1 ? (
          <p className="rounded-xl border border-border bg-surface px-4 py-8 text-center text-sm text-textMuted">
            Không còn dữ liệu
          </p>
        ) : (
          <p className="rounded-xl border border-border bg-surface px-4 py-8 text-center text-sm text-textMuted">
            Không có giải đấu nào trong khoảng này
          </p>
        )}
      </section>

      <nav aria-label="Tournament pagination" className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={() => setPage((value) => Math.max(1, value - 1))}
          disabled={page === 1 || loading}
          className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-textMuted transition-colors hover:bg-surfaceHover hover:text-text disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronLeft size={16} aria-hidden="true" /> Trước
        </button>
        <span aria-live="polite" className="font-mono text-xs text-textMuted">Trang {page}</span>
        <button
          type="button"
          onClick={() => setPage((value) => value + 1)}
          disabled={loading || !!error || tournaments.length < PAGE_SIZE}
          className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-textMuted transition-colors hover:bg-surfaceHover hover:text-text disabled:cursor-not-allowed disabled:opacity-30"
        >
          Sau <ChevronRight size={16} aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}
