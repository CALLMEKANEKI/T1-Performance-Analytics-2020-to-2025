import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  Filter,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import { CHART_COLORS, TOOLTIP_STYLE } from "../lib/chartUtils";
import ChampionAvatar from "../components/ChampionAvatar";
import Panel from "../components/Panel";
import StatCard from "../components/StatCard";

const TYPE_LABELS = {
  carry_damage: "Sát thương chủ lực",
  tank_engage: "Chống chịu / mở giao tranh",
  utility_support: "Hỗ trợ",
  assassin_skirmisher: "Sát thủ / giao tranh",
  poke_control: "Cấu rỉa / kiểm soát",
  unknown: "Chưa phân loại",
};

function finiteNumber(value) {
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatLift(value) {
  const parsed = finiteNumber(value);
  return parsed === null ? "—" : `${parsed.toFixed(2)}×`;
}

function formatPercent(value) {
  const parsed = finiteNumber(value);
  return parsed === null ? "—" : `${(parsed * 100).toFixed(1)}%`;
}

function deriveBaseline(rows) {
  const pair = rows.find((row) => {
    const wr = finiteNumber(row?.synergy_wr);
    const lift = finiteNumber(row?.lift);
    return wr !== null && lift !== null && lift > 0;
  });
  if (!pair) return null;
  const baseline = finiteNumber(pair.synergy_wr) / finiteNumber(pair.lift);
  return Number.isFinite(baseline) ? baseline : null;
}

function championImage(champion) {
  const url = champion?.image_url;
  return typeof url === "string" && url.trim() && url !== "NaN" ? url : undefined;
}

function TypeBadge({ type }) {
  const normalized = type || "unknown";
  const label = TYPE_LABELS[normalized] || normalized.replace(/_/g, " ");
  return (
    <span className="inline-flex max-w-full items-center rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-textMuted">
      {label}
    </span>
  );
}

function PairRow({ pair, rank, championByName }) {
  const games = finiteNumber(pair.co_games);
  const wins = finiteNumber(pair.co_wins);
  const losses = games !== null && wins !== null ? Math.max(0, games - wins) : null;
  const rawWinRate = games !== null && games > 0 && wins !== null ? wins / games : null;
  const championA = championByName.get(String(pair.champion_a).toLowerCase());
  const championB = championByName.get(String(pair.champion_b).toLowerCase());

  return (
    <tr className="border-b border-border/50 last:border-0 transition-colors hover:bg-surfaceHover/30">
      <td className="w-10 py-3 pl-3 pr-2 font-mono text-xs text-textMuted">{rank}</td>
      <td className="min-w-[220px] py-3 pr-3">
        <div className="flex items-center gap-2">
          <ChampionAvatar
            imageUrl={championImage(championA)}
            championName={pair.champion_a}
            size={30}
            className="rounded-md"
          />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-medium text-text">{pair.champion_a}</span>
              <TypeBadge type={pair.type_a} />
            </span>
            <span className="my-1 block h-px w-5 bg-border" aria-hidden="true" />
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-medium text-text">{pair.champion_b}</span>
              <TypeBadge type={pair.type_b} />
            </span>
          </span>
          <ChampionAvatar
            imageUrl={championImage(championB)}
            championName={pair.champion_b}
            size={30}
            className="rounded-md"
          />
        </div>
        <div className="mt-2 text-[10px] text-textMuted">
          {pair.type_a === pair.type_b ? "Cùng loại" : "Khác loại"}
        </div>
      </td>
      <td className="whitespace-nowrap py-3 pr-3 font-mono text-xs text-textMuted">
        {games === null ? "—" : games}
        {games !== null && games < 10 && (
          <span className="ml-2 inline-flex rounded-full border border-border px-2 py-0.5 font-sans text-[10px] text-textMuted">
            Ít mẫu
          </span>
        )}
      </td>
      <td className="whitespace-nowrap py-3 pr-3">
        <span className="block font-mono text-sm text-text">{formatPercent(rawWinRate)}</span>
        <span className="text-[10px] text-textMuted">
          {wins === null || losses === null ? "W–L —" : `${wins}W–${losses}L`}
        </span>
      </td>
      <td className="whitespace-nowrap py-3 pr-4">
        <span
          className="font-mono text-sm font-semibold text-text"
          title={`Win rate đã smoothing: ${formatPercent(pair.synergy_wr)}`}
        >
          {formatLift(pair.lift)}
        </span>
      </td>
    </tr>
  );
}

function PairTable({ rows, championByName, emptyText }) {
  if (!rows.length) {
    return <p role="status" className="py-8 text-center text-sm text-textMuted">{emptyText}</p>;
  }

  return (
    <div className="max-h-[36rem] overflow-auto">
      <table className="w-full min-w-[660px] text-left">
        <thead className="sticky top-0 z-10 bg-surface">
          <tr className="border-b border-border">
            {["#", "Champion pair", "Games", "Win rate thô", "Lift"].map((heading) => (
              <th key={heading} scope="col" className="pb-3 pt-1 pr-3 text-xs font-medium uppercase tracking-wide text-textMuted">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((pair, index) => (
            <PairRow
              key={`${pair.champion_a}-${pair.champion_b}-${pair.year ?? "all"}`}
              pair={pair}
              rank={index + 1}
              championByName={championByName}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PartnerTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 font-medium text-text">{item.partner}</div>
      <div className="text-textMuted">Lift: {formatLift(item.lift)}</div>
      <div className="text-textMuted">Games: {item.co_games}</div>
    </div>
  );
}

function RetryNotice({ message, onRetry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-loss/30 bg-loss/10 px-3 py-2 text-sm text-loss">
      <span>{message}</span>
      <button type="button" onClick={onRetry} className="rounded-md border border-loss/40 px-3 py-1.5 font-medium hover:bg-loss/10">
        Thử lại
      </button>
    </div>
  );
}

export default function Synergy() {
  const [synergyPairs, setSynergyPairs] = useState([]);
  const [antiPairs, setAntiPairs] = useState([]);
  const [filterPairs, setFilterPairs] = useState([]);
  const [year, setYear] = useState("");
  const [minGames, setMinGames] = useState(5);
  const [championInput, setChampionInput] = useState("");
  const [debouncedChampion, setDebouncedChampion] = useState("");
  const [filterRevision, setFilterRevision] = useState(0);
  const [champions, setChampions] = useState([]);
  const [championsError, setChampionsError] = useState("");
  const [championsRetry, setChampionsRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const debounceTimerRef = useRef(null);
  const initialSearchEffectRef = useRef(true);
  const skipNextDebounceRef = useRef(false);
  const debouncedChampionRef = useRef("");
  const dataRequestPendingRef = useRef(false);

  useEffect(() => {
    if (initialSearchEffectRef.current) {
      initialSearchEffectRef.current = false;
      return undefined;
    }
    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false;
      return undefined;
    }
    debounceTimerRef.current = window.setTimeout(() => {
      const next = championInput.trim();
      if (next.toLowerCase() === debouncedChampionRef.current.toLowerCase()) {
        setLoading(dataRequestPendingRef.current);
        return;
      }
      debouncedChampionRef.current = next;
      setDebouncedChampion(championInput.trim());
      setFilterRevision((value) => value + 1);
    }, 300);
    return () => window.clearTimeout(debounceTimerRef.current);
  }, [championInput]);

  useEffect(() => {
    const controller = new AbortController();
    setChampionsError("");
    api.champions()
      .then((data) => {
        if (!controller.signal.aborted) {
          setChampions(Array.isArray(data) ? data : []);
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setChampions([]);
          setChampionsError(requestError?.message || "Không tải được danh sách champion.");
        }
      });
    return () => controller.abort();
  }, [championsRetry]);

  useEffect(() => {
    if (championInput.trim() !== debouncedChampion) return undefined;
    const controller = new AbortController();
    dataRequestPendingRef.current = true;
    const filtered = Boolean(year || debouncedChampion);
    setLoading(true);
    setError("");
    setSynergyPairs([]);
    setAntiPairs([]);
    setFilterPairs([]);

    const requests = filtered
      ? [
          api.synergy({
            year: year ? Number(year) : undefined,
            minGames,
            champion: debouncedChampion || undefined,
          }, { signal: controller.signal }),
        ]
      : [
          api.synergyTopPairs({ limit: 100, mode: "synergy", minGames }, { signal: controller.signal }),
          api.synergyTopPairs({ limit: 100, mode: "anti", minGames }, { signal: controller.signal }),
        ];

    Promise.allSettled(requests).then((results) => {
      if (controller.signal.aborted) return;
      if (filtered) {
        const [result] = results;
        if (result.status === "rejected") {
          setError(result.reason?.message || "Không tải được dữ liệu synergy.");
          return;
        }
        const rows = Array.isArray(result.value) ? result.value : [];
        setFilterPairs(rows);
        setSynergyPairs(rows);
        if (rows.length < 100) {
          setAntiPairs([...rows].sort((a, b) => (finiteNumber(a.lift) ?? Infinity) - (finiteNumber(b.lift) ?? Infinity)));
        }
        return;
      }

      const [topResult, antiResult] = results;
      const failures = [];
      if (topResult.status === "fulfilled") {
        setSynergyPairs(Array.isArray(topResult.value) ? topResult.value : []);
      } else {
        failures.push(topResult.reason?.message || "Không tải được Top Synergy.");
      }
      if (antiResult.status === "fulfilled") {
        setAntiPairs(Array.isArray(antiResult.value) ? antiResult.value : []);
      } else {
        failures.push(antiResult.reason?.message || "Không tải được Top Anti Synergy.");
      }
      if (failures.length) setError(failures.join(" "));
    }).finally(() => {
      if (!controller.signal.aborted) {
        dataRequestPendingRef.current = false;
        setLoading(false);
      }
    });

    return () => {
      controller.abort();
      dataRequestPendingRef.current = false;
    };
  }, [year, minGames, championInput, debouncedChampion, filterRevision, retry]);

  const championByName = useMemo(() => {
    const map = new Map();
    champions.forEach((champion) => map.set(String(champion.name ?? "").toLowerCase(), champion));
    return map;
  }, [champions]);

  const suggestions = useMemo(() => {
    const query = championInput.trim().toLowerCase();
    if (!query) return [];
    return champions
      .filter((champion) => String(champion.name ?? "").toLowerCase().includes(query))
      .slice(0, 8);
  }, [champions, championInput]);

  const baseline = deriveBaseline(
    filterPairs.length ? filterPairs : synergyPairs.length ? synergyPairs : antiPairs
  );
  const antiIncomplete = Boolean(year || debouncedChampion) && filterPairs.length >= 100;
  const visibleCount = synergyPairs.length + (antiIncomplete ? 0 : antiPairs.length);
  const topPair = synergyPairs[0];
  const partnerRows = useMemo(() => {
    if (!debouncedChampion) return [];
    return filterPairs
      .filter((pair) =>
        String(pair.champion_a).toLowerCase() === debouncedChampion.toLowerCase()
        || String(pair.champion_b).toLowerCase() === debouncedChampion.toLowerCase()
      )
      .map((pair) => ({
        partner: String(pair.champion_a).toLowerCase() === debouncedChampion.toLowerCase()
          ? pair.champion_b
          : pair.champion_a,
        co_games: finiteNumber(pair.co_games) ?? 0,
        lift: finiteNumber(pair.lift),
      }))
      .filter((pair) => pair.lift !== null)
      .sort((a, b) => b.co_games - a.co_games)
      .slice(0, 10)
      .map((pair) => ({ ...pair, partnerLabel: `${pair.partner} · ${pair.co_games} games` }));
  }, [debouncedChampion, filterPairs]);

  function retryData() {
    setRetry((value) => value + 1);
  }

  function chooseChampion(name) {
    window.clearTimeout(debounceTimerRef.current);
    setChampionInput(name);
    setSuggestionsOpen(false);
    if (name.trim().toLowerCase() === debouncedChampionRef.current.toLowerCase()) {
      if (name !== championInput) skipNextDebounceRef.current = true;
      setLoading(dataRequestPendingRef.current);
      return;
    }
    if (name !== championInput) skipNextDebounceRef.current = true;
    debouncedChampionRef.current = name.trim();
    setDebouncedChampion(name.trim());
    setFilterRevision((value) => value + 1);
    setLoading(true);
    setError("");
  }

  function clearChampion() {
    window.clearTimeout(debounceTimerRef.current);
    if (!debouncedChampionRef.current) {
      if (championInput) skipNextDebounceRef.current = true;
      setChampionInput("");
      setSuggestionsOpen(false);
      setLoading(dataRequestPendingRef.current);
      return;
    }
    if (championInput) skipNextDebounceRef.current = true;
    debouncedChampionRef.current = "";
    setChampionInput("");
    setDebouncedChampion("");
    setFilterRevision((value) => value + 1);
    setLoading(true);
    setError("");
    setSuggestionsOpen(false);
  }

  return (
    <div className="space-y-6">
      <header className="animate-fade-in">
        <h1 className="font-display text-2xl font-bold tracking-tight text-text">Champion Synergy Network</h1>
        <p className="mt-1 text-sm text-textMuted">
          Lift so sánh win rate cặp đã smoothing với win rate trung bình của T1.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Baseline"
          value={loading ? "—" : formatPercent(baseline)}
          sublabel="Win rate trung bình của T1 trên toàn dataset"
        />
        <article className="group relative overflow-hidden rounded-xl border border-border bg-surface px-5 py-4">
          <div className="mb-2 text-xs font-medium uppercase tracking-widest text-textMuted">Top synergy pair</div>
          <div className="font-display text-3xl font-bold tabular-nums text-accent">
            {loading ? "—" : topPair ? formatLift(topPair.lift) : "—"}
          </div>
          <div className="mt-1 text-xs text-textMuted">
            {!loading && topPair
              ? `${topPair.champion_a} + ${topPair.champion_b} · ${finiteNumber(topPair.co_games) ?? "—"} games`
              : loading ? "Đang tải…" : "Chưa có dữ liệu"}
          </div>
        </article>
        <StatCard
          label="Cặp đang hiển thị"
          value={loading ? "—" : String(visibleCount)}
          sublabel="Tổng số hàng trong hai bảng"
        />
      </div>

      <Panel title="Cách đọc" variant="glass">
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-textMuted">
          <li>Lift &gt; 1: win rate cặp đã smoothing cao hơn mức trung bình T1; lift &lt; 1: thấp hơn.</li>
          <li>Win rate cặp dùng Bayesian smoothing với α=3, kéo kết quả về 50%; cột Win rate thô hiển thị co-wins / co-games.</li>
          <li>Chỉ tính các trận T1 pick cả hai champion và thỏa minimum games.</li>
          <li>Chưa có kiểm định ý nghĩa thống kê; kết quả không tách riêng sức mạnh champion, phong độ người chơi, patch hoặc đối thủ.</li>
          <li>Các cặp đứng đầu có thể chỉ có ít trận nên kết quả có thể do may mắn.</li>
        </ul>
      </Panel>

      <Panel title="Bộ lọc" subtitle="Mỗi lần đổi bộ lọc sẽ tải lại đúng nguồn dữ liệu tương ứng.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="block text-xs font-medium text-textMuted">
            Năm
            <select
              value={year}
              onChange={(event) => {
                setLoading(true);
                setYear(event.target.value);
              }}
              className="mt-1.5 block w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
            >
              <option value="">Toàn thời gian</option>
              {[2020, 2021, 2022, 2023, 2024, 2025].map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-textMuted">
            Minimum games
            <span className="mt-1.5 flex items-center gap-2 rounded-lg border border-border bg-bg px-3">
              <Filter size={14} aria-hidden="true" />
              <select
                value={minGames}
                onChange={(event) => {
                setLoading(true);
                setMinGames(Number(event.target.value));
                }}
                className="w-full bg-transparent py-2 text-sm text-text focus:outline-none"
              >
                {[5, 8, 10, 15, 20].map((value) => (
                  <option key={value} value={value}>{value} trận</option>
                ))}
              </select>
            </span>
          </label>

          <div className="relative">
            <label htmlFor="synergy-champion-search" className="block text-xs font-medium text-textMuted">
              Tìm champion
            </label>
            <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-border bg-bg px-3 focus-within:border-accent">
              <Search size={14} aria-hidden="true" className="shrink-0 text-textMuted" />
              <input
                id="synergy-champion-search"
                type="text"
                value={championInput}
                onChange={(event) => {
                  setChampionInput(event.target.value);
                  setLoading(true);
                  setError("");
                  setSuggestionsOpen(true);
                }}
                onFocus={() => setSuggestionsOpen(true)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    window.clearTimeout(debounceTimerRef.current);
                    const next = championInput.trim();
                    setSuggestionsOpen(false);
                    if (next.toLowerCase() === debouncedChampionRef.current.toLowerCase()) return;
                    debouncedChampionRef.current = next;
                    setDebouncedChampion(next);
                    setFilterRevision((value) => value + 1);
                    setLoading(true);
                    setError("");
                    setSuggestionsOpen(false);
                  }
                  if (event.key === "Escape") setSuggestionsOpen(false);
                }}
                autoComplete="off"
                aria-autocomplete="list"
                aria-controls="synergy-champion-suggestions"
                aria-expanded={suggestionsOpen && suggestions.length > 0}
                placeholder="Ví dụ: Azir"
                className="min-w-0 flex-1 bg-transparent py-2 text-sm text-text placeholder:text-textMuted focus:outline-none"
              />
              {championInput && (
                <button type="button" onClick={clearChampion} aria-label="Xóa tìm kiếm champion" className="text-textMuted hover:text-text">
                  <X size={15} />
                </button>
              )}
            </div>
            {suggestionsOpen && championInput.trim() && (
              <div
                id="synergy-champion-suggestions"
                role="listbox"
                className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-xl"
              >
                {championsError ? (
                  <div className="p-2 text-xs text-textMuted">
                    {championsError}
                    <button type="button" onClick={() => setChampionsRetry((value) => value + 1)} className="ml-2 text-accent underline">
                      Thử lại
                    </button>
                  </div>
                ) : suggestions.length ? suggestions.map((champion) => (
                  <button
                    key={champion.champion_id}
                    type="button"
                    role="option"
                    aria-selected={debouncedChampion.toLowerCase() === String(champion.name).toLowerCase()}
                    onClick={() => chooseChampion(champion.name)}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-text hover:bg-surfaceHover"
                  >
                    <ChampionAvatar imageUrl={championImage(champion)} championName={champion.name} size={24} className="rounded-md" />
                    {champion.name}
                  </button>
                )) : (
                  <p className="p-2 text-xs text-textMuted">Không tìm thấy champion phù hợp.</p>
                )}
              </div>
            )}
          </div>
        </div>
        {championsError && !suggestionsOpen && (
          <p role="status" className="mt-3 text-xs text-textMuted">
            {championsError}
            <button type="button" onClick={() => setChampionsRetry((value) => value + 1)} className="ml-2 text-accent underline">
              Thử lại
            </button>
          </p>
        )}
        {loading && (
          <div role="status" className="mt-3 flex items-center gap-2 text-xs text-textMuted">
            <span className="skeleton h-3 w-24 rounded" />
            Đang cập nhật bộ lọc…
          </div>
        )}
        {error && <div className="mt-4"><RetryNotice message={error} onRetry={retryData} /></div>}
      </Panel>

      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel
          title="Top Synergy"
          subtitle="Sắp xếp theo lift giảm dần."
          loading={loading}
        >
          {error ? (
            <RetryNotice message={error} onRetry={retryData} />
          ) : (
            <PairTable rows={synergyPairs} championByName={championByName} emptyText="Không có cặp phù hợp với bộ lọc hiện tại." />
          )}
        </Panel>

        <Panel
          title="Top Anti Synergy"
          subtitle="Sắp xếp theo lift tăng dần; không suy luận quan hệ nhân quả."
          loading={loading}
        >
          {error ? (
            <RetryNotice message={error} onRetry={retryData} />
          ) : antiIncomplete ? (
            <div role="status" className="space-y-3 rounded-lg border border-amber/30 bg-amber/10 p-4 text-sm text-text">
              <div className="flex items-start gap-2">
                <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-amber" />
                <p>Chỉ hiển thị 100 cặp có lift cao nhất; không thể xác định đầy đủ Anti Synergy từ tập dữ liệu này.</p>
              </div>
              <p className="text-xs text-textMuted">Hãy thu hẹp bộ lọc năm hoặc champion để có thể xác định thứ tự lift thấp nhất.</p>
            </div>
          ) : (
            <PairTable rows={antiPairs} championByName={championByName} emptyText="Không có cặp phù hợp với bộ lọc hiện tại." />
          )}
        </Panel>
      </div>

      {debouncedChampion && (
        <Panel
          title={`Đối tác của ${debouncedChampion}`}
          subtitle="Tối đa 10 cặp được xếp theo số games giảm dần; thanh biểu thị lift."
          loading={loading}
        >
          {error ? (
            <RetryNotice message={error} onRetry={retryData} />
          ) : partnerRows.length === 0 ? (
            <p role="status" className="py-8 text-center text-sm text-textMuted">
              Không có cặp phù hợp. Có thể do năm hoặc minimum games đang chọn.
            </p>
          ) : (
            <div className="min-w-0">
              {filterPairs.length >= 100 && (
                <p role="status" className="mb-3 text-xs text-amber">
                  Danh sách API bị giới hạn 100 cặp theo lift; thứ tự số games của đối tác chỉ áp dụng trong dữ liệu đã nhận.
                </p>
              )}
              <div role="img" aria-label={`Lift của tối đa 10 đối tác của ${debouncedChampion}, sắp xếp theo số games`}>
                <ResponsiveContainer width="100%" height={Math.max(260, partnerRows.length * 38)}>
                  <BarChart
                    data={partnerRows}
                    layout="vertical"
                    margin={{ top: 8, right: 12, bottom: 8, left: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.border} horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 10, fill: CHART_COLORS.textMuted }}
                      axisLine={{ stroke: CHART_COLORS.border }}
                      tickLine={false}
                      tickFormatter={(value) => `${Number(value).toFixed(1)}×`}
                    />
                    <YAxis
                      type="category"
                      dataKey="partnerLabel"
                      width={145}
                      tick={{ fontSize: 10, fill: CHART_COLORS.text }}
                      axisLine={{ stroke: CHART_COLORS.border }}
                      tickLine={false}
                    />
                    <ReferenceLine x={1} stroke={CHART_COLORS.textMuted} strokeDasharray="4 4" label={{ value: "1.0×", fill: CHART_COLORS.textMuted, fontSize: 10, position: "insideTop" }} />
                    <Tooltip
                      {...TOOLTIP_STYLE}
                      content={<PartnerTooltip />}
                    />
                    <Bar dataKey="lift" name="Lift" radius={[0, 4, 4, 0]}>
                      {partnerRows.map((row) => (
                        <Cell
                          key={row.partner}
                          fill={row.lift >= 1 ? CHART_COLORS.partnerHigh : CHART_COLORS.partnerLow}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-xs text-textMuted">
                Nhãn ghi số games; lift ≥ 1.0× dùng tím, lift &lt; 1.0× dùng xám.
              </p>
            </div>
          )}
        </Panel>
      )}

      <p className="text-xs text-textMuted">
        Baseline = win rate trung bình của T1 trên toàn dataset. Loại champion được phân loại thủ công và có thể chưa chính xác.
      </p>
    </div>
  );
}
