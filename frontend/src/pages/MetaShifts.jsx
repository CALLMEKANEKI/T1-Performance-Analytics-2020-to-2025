import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Search, TrendingUp } from "lucide-react";
import { api } from "../lib/api";
import { CHART_COLORS, LEGEND_PROPS, legendFormatter } from "../lib/chartUtils";
import ChampionAvatar from "../components/ChampionAvatar";
import Panel from "../components/Panel";
import StatCard from "../components/StatCard";
import clsx from "clsx";

function errorMessage(error, fallback) {
  return error?.message || fallback;
}

function bucketKey(value) {
  return String(value ?? "").trim();
}

function formatBucket(value) {
  const key = bucketKey(value).slice(0, 10);
  if (!key) return "—";
  const [year, month, day] = key.split("-");
  return year && month && day ? `${day}/${month}/${year}` : rawBucket(value);
}

function rawBucket(value) {
  return String(value ?? "—");
}

function finiteNumber(value) {
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function bucketAverage(rows) {
  const valid = rows
    .map((row) => finiteNumber(row.win_rate))
    .filter((value) => value !== null);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
}

function eventRangeData(event, chartData) {
  const start = bucketKey(event.start_bucket);
  const end = bucketKey(event.end_bucket);
  const startIndex = chartData.findIndex((row) => bucketKey(row.bucket) === start);
  const endIndex = chartData.findIndex((row) => bucketKey(row.bucket) === end);
  if (startIndex < 0 || endIndex < 0) return null;

  const from = Math.min(startIndex, endIndex);
  const to = Math.max(startIndex, endIndex);
  return {
    x1: chartData[from].bucket,
    x2: chartData[to].bucket,
    rows: chartData.slice(from, to + 1),
  };
}

function eventWinRate(event, chartData) {
  const range = eventRangeData(event, chartData);
  if (range) {
    const hasCounts = range.rows.every(
      (row) => finiteNumber(row.picks) !== null && finiteNumber(row.wins) !== null
    );
    if (hasCounts) {
      const picks = range.rows.reduce((sum, row) => sum + row.picks, 0);
      const wins = range.rows.reduce((sum, row) => sum + row.wins, 0);
      if (picks > 0) return { value: wins / picks, label: "Pooled: wins / picks" };
    }
  }

  const fallback = finiteNumber(event.avg_win_rate);
  return fallback === null
    ? { value: null, label: "Win rate" }
    : { value: fallback, label: "Trung bình theo bucket" };
}

function formatPercent(value, digits = 1) {
  const numeric = finiteNumber(value);
  return numeric === null ? "—" : `${(numeric * 100).toFixed(digits)}%`;
}

function formatScore(value) {
  const numeric = finiteNumber(value);
  return numeric === null ? "—" : numeric.toFixed(2);
}

function count(value) {
  const numeric = finiteNumber(value);
  return numeric === null ? 0 : numeric;
}

function EventTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const values = Object.fromEntries(payload.map((item) => [item.dataKey, item.value]));
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text shadow-lg">
      <div className="mb-1 font-mono text-text">{formatBucket(label)}</div>
      <div>Win rate: {values.win_rate == null ? "—" : `${values.win_rate}%`}</div>
      <div>Presence rate: {values.presence_rate == null ? "—" : `${values.presence_rate}%`}</div>
      <div>Picks: {values.picks ?? "—"}</div>
      <div>Bans: {values.bans ?? "—"}</div>
    </div>
  );
}

function RetryNotice({ message, onRetry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-loss/30 bg-loss/10 px-3 py-2 text-sm text-loss">
      <span>{message}</span>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md border border-loss/40 px-3 py-1.5 font-medium hover:bg-loss/10"
      >
        Thử lại
      </button>
    </div>
  );
}

function ChampionLink({ champion, onSelect, subtitle }) {
  const championId = champion?.champion_id;
  const name = champion?.name || champion?.champion_name || `Champion ${championId ?? "—"}`;
  return (
    <button
      type="button"
      onClick={() => onSelect(championId)}
      className="flex w-full min-w-0 items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surfaceHover focus:outline-none focus:ring-2 focus:ring-accent"
    >
      <ChampionAvatar
        imageUrl={champion?.image_url}
        championName={name}
        size={32}
        className="rounded-lg"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-text">{name}</span>
        {subtitle && <span className="block truncate text-xs text-textMuted">{subtitle}</span>}
      </span>
    </button>
  );
}

export default function MetaShifts() {
  const [champions, setChampions] = useState([]);
  const [championsLoading, setChampionsLoading] = useState(true);
  const [championsError, setChampionsError] = useState("");
  const [championsRetry, setChampionsRetry] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [search, setSearch] = useState("");

  const [timeseries, setTimeseries] = useState([]);
  const [events, setEvents] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailErrors, setDetailErrors] = useState({ timeseries: "", events: "" });
  const [detailRetry, setDetailRetry] = useState(0);

  const [topEvents, setTopEvents] = useState([]);
  const [topPresence, setTopPresence] = useState([]);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewErrors, setOverviewErrors] = useState({ events: "", presence: "" });
  const [overviewRetry, setOverviewRetry] = useState(0);
  const [activeEventKey, setActiveEventKey] = useState("");

  useEffect(() => {
    let cancelled = false;
    setChampionsLoading(true);
    setChampionsError("");
    api.champions()
      .then((data) => {
        if (!cancelled) setChampions(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        if (!cancelled) {
          setChampions([]);
          setChampionsError(errorMessage(error, "Không tải được danh sách champion."));
        }
      })
      .finally(() => {
        if (!cancelled) setChampionsLoading(false);
      });
    return () => { cancelled = true; };
  }, [championsRetry]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setOverviewLoading(true);
    setOverviewErrors({ events: "", presence: "" });

    Promise.allSettled([
      api.model2ShiftEvents({ limit: 10 }, { signal: controller.signal }),
      api.model2TopPresence(10, { signal: controller.signal }),
    ]).then(([eventResult, presenceResult]) => {
      if (cancelled) return;
      if (eventResult.status === "fulfilled") {
        setTopEvents(Array.isArray(eventResult.value) ? eventResult.value : []);
      } else {
        setTopEvents([]);
      }
      if (presenceResult.status === "fulfilled") {
        setTopPresence(Array.isArray(presenceResult.value) ? presenceResult.value : []);
      } else {
        setTopPresence([]);
      }
      setOverviewErrors({
        events: eventResult.status === "rejected"
          ? errorMessage(eventResult.reason, "Không tải được shift events.")
          : "",
        presence: presenceResult.status === "rejected"
          ? errorMessage(presenceResult.reason, "Không tải được presence.")
          : "",
      });
    }).finally(() => {
      if (!cancelled) setOverviewLoading(false);
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [overviewRetry]);

  useEffect(() => {
    if (selectedId === null) return undefined;
    let cancelled = false;
    const controller = new AbortController();
    setTimeseries([]);
    setEvents([]);
    setDetailErrors({ timeseries: "", events: "" });
    setDetailLoading(true);

    Promise.allSettled([
      api.model2Timeseries(selectedId),
      api.model2ShiftEvents({ championId: selectedId, limit: 20 }, { signal: controller.signal }),
    ]).then(([seriesResult, eventResult]) => {
      if (cancelled) return;
      setTimeseries(
        seriesResult.status === "fulfilled" && Array.isArray(seriesResult.value)
          ? seriesResult.value
          : []
      );
      setEvents(
        eventResult.status === "fulfilled" && Array.isArray(eventResult.value)
          ? eventResult.value
          : []
      );
      setDetailErrors({
        timeseries: seriesResult.status === "rejected"
          ? errorMessage(seriesResult.reason, "Không tải được time series.")
          : "",
        events: eventResult.status === "rejected"
          ? errorMessage(eventResult.reason, "Không tải được shift events.")
          : "",
      });
    }).finally(() => {
      if (!cancelled) setDetailLoading(false);
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selectedId, detailRetry]);

  const selectedChampion = champions.find(
    (champion) => String(champion.champion_id) === String(selectedId)
  );
  const selectedName = selectedChampion?.name || `Champion ${selectedId ?? ""}`;
  const filteredChampions = champions.filter((champion) =>
    String(champion.name ?? "").toLowerCase().includes(search.trim().toLowerCase())
  );

  const chartData = useMemo(() => timeseries.map((row) => ({
    bucket: String(row.bucket ?? ""),
    win_rate: finiteNumber(row.win_rate) === null ? null : Number((row.win_rate * 100).toFixed(1)),
    presence_rate: finiteNumber(row.presence_rate) === null ? null : Number((row.presence_rate * 100).toFixed(1)),
    picks: finiteNumber(row.picks),
    bans: finiteNumber(row.bans),
    wins: finiteNumber(row.wins),
  })), [timeseries]);

  const totalPicks = timeseries.reduce((sum, row) => sum + count(row.picks), 0);
  const totalWins = timeseries.reduce((sum, row) => sum + count(row.wins), 0);
  const canPoolOverallRate = timeseries.length > 0
    && timeseries.every((row) => finiteNumber(row.picks) !== null && finiteNumber(row.wins) !== null);
  const avgRate = bucketAverage(timeseries);
  const overallRate = canPoolOverallRate && totalPicks > 0
    ? { value: totalWins / totalPicks, label: "Pooled: tổng wins / picks" }
    : avgRate !== null
      ? { value: avgRate, label: "Trung bình theo bucket" }
      : { value: null, label: "Chưa có dữ liệu" };

  const championById = useMemo(() => {
    const map = new Map();
    champions.forEach((champion) => map.set(String(champion.champion_id), champion));
    return map;
  }, [champions]);

  const chartEvents = events.map((event) => ({
    event,
    range: eventRangeData(event, chartData),
    key: `${event.champion_id}-${event.start_bucket}-${event.end_bucket}`,
  }));
  function retryDetails() {
    setDetailRetry((value) => value + 1);
  }

  function selectEventChampion(event) {
    setSelectedId(event.champion_id);
    setActiveEventKey(`${event.champion_id}-${event.start_bucket}-${event.end_bucket}`);
  }

  function renderEventRows(sourceEvents, inChart = false) {
    if (!sourceEvents.length) {
      return <p className="py-4 text-center text-sm text-textMuted">Không có shift event nào.</p>;
    }

    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-border">
              {["Giai đoạn", "Kéo dài", "Win rate TB", "Score", "Total picks", "Total bans"].map((heading) => (
                <th key={heading} scope="col" className="pb-3 pr-4 text-left text-xs font-medium uppercase tracking-wide text-textMuted">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sourceEvents.map((event) => {
              const winRate = eventWinRate(event, chartData);
              const duration = finiteNumber(event.duration_buckets);
              const key = `${event.champion_id}-${event.start_bucket}-${event.end_bucket}`;
              const active = key === activeEventKey;
              return (
                <tr
                  key={key}
                  className={clsx(
                    "border-b border-border/50 last:border-0 transition-colors",
                    active && "bg-accent/10",
                    inChart && "hover:bg-surfaceHover/40"
                  )}
                  onMouseEnter={() => inChart && setActiveEventKey(key)}
                >
                  <td className="py-3 pr-4 font-mono text-text">
                    <button
                      type="button"
                      onClick={() => {
                        if (!inChart) selectEventChampion(event);
                        else setActiveEventKey(key);
                      }}
                      className="text-left hover:text-accent focus:outline-none focus:ring-2 focus:ring-accent"
                      aria-label={inChart ? `Highlight event ${formatBucket(event.start_bucket)} to ${formatBucket(event.end_bucket)}` : `Select champion ${event.name || event.champion_name || event.champion_id}`}
                    >
                      {formatBucket(event.start_bucket)}
                      {bucketKey(event.start_bucket) !== bucketKey(event.end_bucket) && (
                        <span className="text-textMuted"> → {formatBucket(event.end_bucket)}</span>
                      )}
                    </button>
                  </td>
                  <td className="py-3 pr-4 text-textMuted">
                    {duration === null ? "—" : `${duration} bucket${duration === 1 ? "" : "s"} (~${duration * 2} tuần)`}
                  </td>
                  <td className="py-3 pr-4 text-textMuted">
                    <span>{formatPercent(winRate.value, 1)}</span>
                    <span className="ml-1 block text-[10px]">{winRate.label}</span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-accent">{formatScore(event.max_composite_score)}</td>
                  <td className="py-3 pr-4 font-mono text-textMuted">{count(event.total_picks)}</td>
                  <td className="py-3 font-mono text-textMuted">{count(event.total_bans)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="animate-fade-in">
        <h1 className="font-display text-2xl font-bold tracking-tight text-text">Meta Shift Detection</h1>
        <p className="mt-1 text-sm text-textMuted">
          Champion metrics theo bucket thời gian 14 ngày; bucket không phải patch.
        </p>
      </header>

      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Panel title="Champions" className="h-fit min-w-0">
          <div className="relative mb-3">
            <Search size={14} aria-hidden="true" className="absolute left-2.5 top-1/2 -translate-y-1/2 text-textMuted" />
            <label className="sr-only" htmlFor="meta-champion-search">Tìm champion</label>
            <input
              id="meta-champion-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm champion..."
              className="w-full rounded-lg border border-border bg-bg py-2 pl-8 pr-3 text-sm text-text placeholder:text-textMuted focus:border-accent focus:outline-none"
            />
          </div>

          {championsError && (
            <RetryNotice
              message={championsError}
              onRetry={() => setChampionsRetry((value) => value + 1)}
            />
          )}
          {championsLoading ? (
            <div role="status" aria-label="Đang tải champion" className="space-y-2 py-2">
              {[...Array(5)].map((_, index) => <div key={index} className="skeleton h-10 rounded-lg" />)}
            </div>
          ) : !championsError && filteredChampions.length === 0 ? (
            <p className="py-5 text-center text-sm text-textMuted">
              {champions.length ? "Không tìm thấy champion phù hợp." : "Chưa có dữ liệu champion."}
            </p>
          ) : (
            <div className="max-h-[520px] space-y-0.5 overflow-y-auto">
              {filteredChampions.map((champion) => (
                <button
                  key={champion.champion_id}
                  type="button"
                  aria-pressed={String(selectedId) === String(champion.champion_id)}
                  onClick={() => {
                    setSelectedId(champion.champion_id);
                    setActiveEventKey("");
                  }}
                  className={clsx(
                    "flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-accent",
                    String(selectedId) === String(champion.champion_id)
                      ? "bg-accent/10 text-accent"
                      : "text-textMuted hover:bg-surfaceHover hover:text-text"
                  )}
                >
                  <ChampionAvatar
                    imageUrl={champion.image_url}
                    championName={champion.name}
                    size={28}
                    className="rounded-md"
                  />
                  <span className="truncate">{champion.name}</span>
                </button>
              ))}
            </div>
          )}
        </Panel>

        <section className="min-w-0 space-y-6">
          {selectedId === null ? (
            <>
              <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-2">
                <Panel title="Top shift events" subtitle="Các event có composite score cao nhất">
                  {overviewErrors.events && (
                    <RetryNotice
                      message={overviewErrors.events}
                      onRetry={() => setOverviewRetry((value) => value + 1)}
                    />
                  )}
                  {overviewLoading ? (
                    <div role="status" aria-label="Đang tải top shift events" className="space-y-2">
                      {[...Array(4)].map((_, index) => <div key={index} className="skeleton h-12 rounded-lg" />)}
                    </div>
                  ) : !overviewErrors.events && topEvents.length === 0 ? (
                    <p className="py-6 text-center text-sm text-textMuted">Chưa có shift event.</p>
                  ) : (
                    <div className="divide-y divide-border/60">
                      {topEvents.map((event) => {
                        const champion = championById.get(String(event.champion_id)) || event;
                        const name = champion.name || champion.champion_name || `Champion ${event.champion_id}`;
                        return (
                          <ChampionLink
                            key={`${event.champion_id}-${event.start_bucket}-${event.end_bucket}`}
                            champion={{ ...champion, champion_id: event.champion_id }}
                            subtitle={`${formatBucket(event.start_bucket)} · score ${formatScore(event.max_composite_score)}`}
                            onSelect={() => selectEventChampion(event)}
                          />
                        );
                      })}
                    </div>
                  )}
                </Panel>

                <Panel title="Presence cao nhất" subtitle="Presence rate trung bình theo toàn bộ dataset">
                  {overviewErrors.presence && (
                    <RetryNotice
                      message={overviewErrors.presence}
                      onRetry={() => setOverviewRetry((value) => value + 1)}
                    />
                  )}
                  {overviewLoading ? (
                    <div role="status" aria-label="Đang tải presence" className="space-y-2">
                      {[...Array(4)].map((_, index) => <div key={index} className="skeleton h-12 rounded-lg" />)}
                    </div>
                  ) : !overviewErrors.presence && topPresence.length === 0 ? (
                    <p className="py-6 text-center text-sm text-textMuted">Chưa có dữ liệu presence.</p>
                  ) : (
                    <div className="divide-y divide-border/60">
                      {topPresence.map((item) => {
                        const champion = championById.get(String(item.champion_id)) || item;
                        return (
                          <ChampionLink
                            key={item.champion_id}
                            champion={{ ...champion, champion_id: item.champion_id }}
                            subtitle={`Presence ${formatPercent(item.presence_rate)}`}
                            onSelect={() => {
                              setSelectedId(item.champion_id);
                              setActiveEventKey("");
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </Panel>
              </div>
              <Panel title="Cách đọc">
                <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-textMuted">
                  <li>Event là điểm bất thường thống kê dựa trên composite z-score.</li>
                  <li>Baseline so với 6 bucket trước đó (~12 tuần); từ bucket thứ 7 mới có thể tính điểm.</li>
                  <li>Chỉ tính khi bucket có ít nhất 5 picks+bans và baseline có ít nhất 15.</li>
                  <li>Ngưỡng composite score lớn hơn 2.0; event không cho biết chiều thay đổi.</li>
                  <li>Champion ít xuất hiện có thể không có event.</li>
                  <li>Chưa được đối chiếu với patch notes thực tế.</li>
                </ul>
              </Panel>
            </>
          ) : (
            <>
              {detailLoading ? (
                <div aria-hidden="true" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {[...Array(3)].map((_, index) => (
                    <div key={index} className="rounded-xl border border-border bg-surface px-5 py-4">
                      <div className="skeleton mb-3 h-3 w-24 rounded" />
                      <div className="skeleton h-9 w-20 rounded" />
                      <div className="skeleton mt-2 h-3 w-32 rounded" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <StatCard
                    label="Win rate"
                    value={detailErrors.timeseries ? "—" : formatPercent(overallRate.value)}
                    sublabel={detailErrors.timeseries ? "Time series chưa tải được" : overallRate.label}
                  />
                  <StatCard
                    label="Total picks"
                    value={detailErrors.timeseries ? "—" : String(totalPicks)}
                    sublabel="Tổng picks trong các bucket"
                  />
                  <StatCard
                    label="Shift events"
                    value={detailErrors.events ? "—" : String(events.length)}
                    sublabel="Event đã được backend gộp"
                    accent
                  />
                </div>
              )}

              {detailErrors.timeseries && (
                <RetryNotice message={detailErrors.timeseries} onRetry={retryDetails} />
              )}
              {detailErrors.events && (
                <RetryNotice message={detailErrors.events} onRetry={retryDetails} />
              )}

              <Panel
                title={selectedChampion?.name || selectedName}
                subtitle="Win rate, presence rate và picks/bans theo bucket thời gian 14 ngày"
              >
                {detailLoading ? (
                  <div role="status" aria-label="Đang tải dữ liệu champion" className="space-y-3">
                    <div className="skeleton h-5 w-48 rounded" />
                    <div className="skeleton h-[280px] rounded-xl" />
                  </div>
                ) : detailErrors.timeseries ? null : chartData.length === 0 ? (
                  <p className="py-12 text-center text-sm text-textMuted">
                    Champion này chưa có dữ liệu time series.
                  </p>
                ) : (
                  <div role="img" aria-label={`Win rate, presence rate, picks and bans for ${selectedName} by 14-day bucket`}>
                    <ResponsiveContainer width="100%" height={320}>
                      <ComposedChart data={chartData} margin={{ top: 10, right: 4, left: -12, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.border} />
                        <XAxis
                          dataKey="bucket"
                          tickFormatter={formatBucket}
                          tick={{ fontSize: 10, fill: CHART_COLORS.textMuted }}
                          tickLine={false}
                          axisLine={{ stroke: CHART_COLORS.border }}
                          minTickGap={24}
                        />
                        <YAxis
                          yAxisId="rate"
                          domain={[0, 100]}
                          tick={{ fontSize: 10, fill: CHART_COLORS.textMuted }}
                          tickLine={false}
                          axisLine={{ stroke: CHART_COLORS.border }}
                          tickFormatter={(value) => `${value}%`}
                        />
                        <YAxis
                          yAxisId="volume"
                          orientation="right"
                          allowDecimals={false}
                          tick={{ fontSize: 10, fill: CHART_COLORS.textMuted }}
                          tickLine={false}
                          axisLine={{ stroke: CHART_COLORS.border }}
                        />
                        <Tooltip content={<EventTooltip />} />
                        <Legend
                          {...LEGEND_PROPS}
                          formatter={legendFormatter({
                            win_rate: "Win rate",
                            presence_rate: "Presence rate",
                            picks: "Picks",
                            bans: "Bans",
                          })}
                        />
                        {chartEvents.map(({ key, range }) => range && (
                          <ReferenceArea
                            key={key}
                            x1={range.x1}
                            x2={range.x2}
                            yAxisId="rate"
                            fill={CHART_COLORS.accent}
                            fillOpacity={key === activeEventKey ? 0.22 : 0.08}
                            stroke={CHART_COLORS.accent}
                            strokeOpacity={key === activeEventKey ? 0.65 : 0.25}
                          />
                        ))}
                        <Bar yAxisId="volume" dataKey="picks" stackId="volume" fill={CHART_COLORS.gray} fillOpacity={0.48} name="picks" />
                        <Bar yAxisId="volume" dataKey="bans" stackId="volume" fill={CHART_COLORS.gray} fillOpacity={0.2} name="bans" />
                        <Line
                          yAxisId="rate"
                          type="monotone"
                          dataKey="win_rate"
                          stroke={CHART_COLORS.purple}
                          strokeWidth={2}
                          dot={false}
                          name="win_rate"
                          connectNulls={false}
                        />
                        <Line
                          yAxisId="rate"
                          type="monotone"
                          dataKey="presence_rate"
                          stroke={CHART_COLORS.amber}
                          strokeWidth={2}
                          dot={false}
                          name="presence_rate"
                          connectNulls={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                    <p className="mt-2 text-xs text-textMuted">
                      Trục trái: tỷ lệ (%). Trục phải: picks + bans. Vùng màu biểu thị event đã gộp; không biểu thị chiều thay đổi.
                    </p>
                  </div>
                )}
              </Panel>

              <Panel
                title="Shift events"
                subtitle={`${events.length} event cho ${selectedChampion?.name || selectedName}; win rate event là pooled khi có thể tính, nếu không ghi rõ trung bình bucket`}
              >
                {detailLoading ? (
                  <div role="status" aria-label="Đang tải shift events" className="space-y-2">
                    {[...Array(3)].map((_, index) => <div key={index} className="skeleton h-10 rounded-lg" />)}
                  </div>
                ) : detailErrors.events ? null : renderEventRows(events, true)}
              </Panel>

              <Panel title="Cách đọc">
                <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-textMuted">
                  <li>Event là điểm bất thường thống kê dựa trên composite z-score.</li>
                  <li>Baseline so với 6 bucket trước đó (~12 tuần); từ bucket thứ 7 mới có thể tính điểm.</li>
                  <li>Chỉ tính khi bucket có ít nhất 5 picks+bans và baseline có ít nhất 15.</li>
                  <li>Ngưỡng composite score lớn hơn 2.0; event không cho biết chiều thay đổi.</li>
                  <li>Champion ít xuất hiện có thể không có event.</li>
                  <li>Chưa được đối chiếu với patch notes thực tế.</li>
                </ul>
              </Panel>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
