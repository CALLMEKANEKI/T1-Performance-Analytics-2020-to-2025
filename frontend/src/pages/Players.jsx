import { useEffect, useMemo, useState } from "react";
import { api, STATIC_BASE } from "../lib/api";
import { CHART_COLORS, LEGEND_PROPS, TOOLTIP_STYLE, axisProps, legendFormatter } from "../lib/chartUtils";
import Panel from "../components/Panel";
import StatCard from "../components/StatCard";
import ChampionAvatar from "../components/ChampionAvatar";
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LineChart, ScatterChart, Scatter, ZAxis, Legend,
} from "recharts";
import clsx from "clsx";

const POSITION_ORDER = ["TOP", "JUNGLER", "MID", "ADC", "SUPPORT"];
const CLUSTER_COLORS = {
  "Core Roster": CHART_COLORS.accent,
  Veteran: CHART_COLORS.amber,
  Outlier: "#94a3b8",
};
const TABS = [
  { id: "stats", label: "Player Stats" },
  { id: "clustering", label: "Career Clustering" },
  { id: "vs", label: "Vs Opponent" },
];

function displayPosition(value) {
  const normalized = String(value ?? "").trim();
  return !normalized || normalized.toLowerCase() === "nan" ? "—" : normalized.toUpperCase();
}

function safeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function PlayerAvatar({ name, size = "md" }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [name]);
  const sizeClass = size === "lg" ? "h-16 w-16 text-lg" : "h-8 w-8 text-xs";
  const initial = String(name ?? "?").trim().charAt(0).toUpperCase() || "?";
  if (failed || !name) {
    return <span className={clsx(sizeClass, "flex shrink-0 items-center justify-center rounded-full border border-border bg-accent/10 font-display font-bold text-accent")}>{initial}</span>;
  }
  return (
    <img
      src={`${STATIC_BASE}/static/players/${encodeURIComponent(name)}.png`}
      alt={name}
      className={clsx(sizeClass, "shrink-0 rounded-full border border-border bg-bg object-cover")}
      onError={() => setFailed(true)}
    />
  );
}

function ErrorMessage({ children }) {
  return <div role="alert" className="rounded-lg border border-loss/30 bg-loss/10 px-3 py-2 text-xs text-loss">{children}</div>;
}

function Roster({ players, selected, onSelect, loading, error }) {
  return (
    <Panel title="Roster T1" className="h-fit min-w-0" loading={loading}>
      {error ? <ErrorMessage>{error}</ErrorMessage> : players.length === 0 ? (
        <p className="py-5 text-center text-sm text-textMuted">Không có dữ liệu roster.</p>
      ) : (
        <div className="flex max-h-[560px] flex-col gap-0.5 overflow-y-auto max-lg:max-h-none max-lg:flex-row max-lg:overflow-x-auto max-lg:pb-2">
          {players.map((player) => {
            const position = displayPosition(player.position);
            const winRate = Number.isFinite(Number(player.win_rate)) ? `${(Number(player.win_rate) * 100).toFixed(0)}%` : "—";
            return (
              <button
                key={player.id_player}
                type="button"
                onClick={() => onSelect(player)}
                aria-pressed={selected?.id_player === player.id_player}
                className={clsx(
                  "flex w-full min-w-0 items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors max-lg:min-w-[165px] max-lg:flex-col max-lg:items-start",
                  selected?.id_player === player.id_player ? "bg-accent/10 text-accent" : "text-textMuted hover:bg-surfaceHover hover:text-text"
                )}
              >
                <PlayerAvatar name={player.ingame_name} />
                <span className="min-w-0 flex-1 max-lg:w-full">
                  <span className="block truncate text-sm font-medium">{player.ingame_name || "—"}</span>
                  <span className="mt-0.5 inline-flex rounded border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-textMuted">{position}</span>
                </span>
                <span className="shrink-0 font-mono text-xs max-lg:pl-1">{winRate}</span>
              </button>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

export default function Players() {
  const [players, setPlayers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [clusters, setClusters] = useState([]);
  const [opponents, setOpponents] = useState([]);
  const [selectedOpponent, setSelectedOpponent] = useState(null);
  const [vsData, setVsData] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingClusters, setLoadingClusters] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingOpponents, setLoadingOpponents] = useState(true);
  const [loadingVs, setLoadingVs] = useState(false);
  const [rosterError, setRosterError] = useState("");
  const [clusterError, setClusterError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [opponentError, setOpponentError] = useState("");
  const [vsError, setVsError] = useState("");
  const [champLimit, setChampLimit] = useState(20);
  const [activeTab, setActiveTab] = useState("stats");

  useEffect(() => {
    let cancelled = false;
    const ctrl = new AbortController();
    api.playerWinrates({ signal: ctrl.signal })
      .then((data) => {
        if (cancelled) return;
        const sorted = [...(Array.isArray(data) ? data : [])].sort((a, b) => {
          const ai = POSITION_ORDER.indexOf(displayPosition(a.position));
          const bi = POSITION_ORDER.indexOf(displayPosition(b.position));
          if (ai !== bi) return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
          return safeNumber(b.total_games) - safeNumber(a.total_games);
        });
        setPlayers(sorted);
        setSelected(sorted.find((p) => p.ingame_name === "Faker") ?? sorted[0] ?? null);
      })
      .catch((error) => {
        if (!cancelled && error?.name !== "AbortError") setRosterError(error?.message || "Không tải được roster.");
      })
      .finally(() => { if (!cancelled) setLoadingList(false); });
    return () => { cancelled = true; ctrl.abort(); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.playerClusters()
      .then((data) => { if (!cancelled) setClusters(Array.isArray(data) ? data : []); })
      .catch((error) => { if (!cancelled) setClusterError(error?.message || "Không tải được dữ liệu clustering."); })
      .finally(() => { if (!cancelled) setLoadingClusters(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const ctrl = new AbortController();
    api.opponents({ signal: ctrl.signal })
      .then((data) => {
        if (!cancelled) setOpponents([...(Array.isArray(data) ? data : [])].sort((a, b) => safeNumber(b.total_games) - safeNumber(a.total_games)));
      })
      .catch((error) => { if (!cancelled && error?.name !== "AbortError") setOpponentError(error?.message || "Không tải được danh sách đối thủ."); })
      .finally(() => { if (!cancelled) setLoadingOpponents(false); });
    return () => { cancelled = true; ctrl.abort(); };
  }, []);

  useEffect(() => {
    if (!selected) { setDetail(null); setDetailError(""); setLoadingDetail(false); return undefined; }
    let cancelled = false;
    const ctrl = new AbortController();
    setLoadingDetail(true);
    setDetail(null);
    setDetailError("");
    api.playerDetail(selected.id_player, { signal: ctrl.signal })
      .then((data) => { if (!cancelled) setDetail(data); })
      .catch((error) => { if (!cancelled && error?.name !== "AbortError") setDetailError(error?.message || "Không tải được hồ sơ player."); })
      .finally(() => { if (!cancelled) setLoadingDetail(false); });
    return () => { cancelled = true; ctrl.abort(); };
  }, [selected]);

  useEffect(() => {
    if (!selected || !selectedOpponent) {
      setVsData([]);
      setVsError("");
      setLoadingVs(false);
      return undefined;
    }
    let cancelled = false;
    const ctrl = new AbortController();
    setLoadingVs(true);
    setVsData([]);
    setVsError("");
    api.playerVsOpponent(selected.id_player, selectedOpponent.id_team, { signal: ctrl.signal })
      .then((data) => { if (!cancelled) setVsData(Array.isArray(data) ? data : []); })
      .catch((error) => { if (!cancelled && error?.name !== "AbortError") setVsError(error?.message || "Không tải được dữ liệu matchup."); })
      .finally(() => { if (!cancelled) setLoadingVs(false); });
    return () => { cancelled = true; ctrl.abort(); };
  }, [selected, selectedOpponent]);

  const allChamps = detail?.champion_pool ?? [];
  const champData = allChamps.slice(0, champLimit).map((champion) => ({
    name: champion.champion_name,
    wins: safeNumber(champion.wins),
    losses: Math.max(safeNumber(champion.games_played) - safeNumber(champion.wins), 0),
    games: safeNumber(champion.games_played),
    win_rate: Number.isFinite(Number(champion.win_rate)) ? Number((Number(champion.win_rate) * 100).toFixed(1)) : 0,
  }));
  const yearlyData = (detail?.yearly_stats ?? []).map((year) => ({
    year: String(Math.round(safeNumber(year.year))),
    win_rate: Number.isFinite(Number(year.win_rate)) ? Number((Number(year.win_rate) * 100).toFixed(1)) : 0,
    games: safeNumber(year.total_games),
  }));
  const topVsData = useMemo(() => [...vsData].sort((a, b) => safeNumber(b.games_played) - safeNumber(a.games_played)).slice(0, 15), [vsData]);
  const clusterGroups = useMemo(() => ["Core Roster", "Veteran", "Outlier"].map((label) => ({
    label,
    color: CLUSTER_COLORS[label],
    data: clusters.filter((item) => item.cluster_label === label),
  })), [clusters]);

  const tabs = (
    <div role="tablist" aria-label="Player analysis sections" className="flex min-w-0 gap-1 overflow-x-auto border-b border-border">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          id={`players-tab-${tab.id}`}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          aria-controls={`players-panel-${tab.id}`}
          onClick={() => setActiveTab(tab.id)}
          className={clsx("shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors sm:px-4", activeTab === tab.id ? "border-accent text-accent" : "border-transparent text-textMuted hover:text-text")}
        >{tab.label}</button>
      ))}
    </div>
  );

  return (
    <div className="min-w-0 space-y-6">
      <header className="animate-fade-in">
        <h1 className="font-display text-2xl font-bold tracking-tight text-text">Player Dashboard</h1>
        <p className="mt-1 text-sm text-textMuted">Stats cá nhân, champion pool và hồ sơ sự nghiệp.</p>
      </header>
      {tabs}

      {activeTab === "stats" && (
        <section id="players-panel-stats" role="tabpanel" aria-labelledby="players-tab-stats" className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
          <Roster players={players} selected={selected} onSelect={setSelected} loading={loadingList} error={rosterError} />
          <div className="min-w-0 space-y-5">
            {!selected ? (
              <Panel><div className="py-16 text-center text-sm text-textMuted">{loadingList ? "Đang tải roster…" : "Chọn player để xem chi tiết."}</div></Panel>
            ) : loadingDetail ? (
              <Panel title="Player profile" loading><div className="h-36" /></Panel>
            ) : detailError ? <ErrorMessage>{detailError}</ErrorMessage> : detail ? (
              <>
                <div className="flex min-w-0 items-center gap-4">
                  <PlayerAvatar name={selected.ingame_name} size="lg" />
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-xl font-bold text-text">{selected.ingame_name || "—"}</h2>
                    <p className="text-sm text-textMuted">{detail.info?.full_name || "—"}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium uppercase text-textMuted">{displayPosition(selected.position)}</span>
                      <span className="text-xs text-textMuted">{detail.info?.country || "—"}</span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <StatCard label="Tổng số trận" value={safeNumber(selected.total_games)} sublabel="Toàn bộ 2020–2025" />
                  <StatCard label="Win rate" value={Number.isFinite(Number(selected.win_rate)) ? `${(Number(selected.win_rate) * 100).toFixed(1)}%` : "—"} sublabel={`${safeNumber(selected.wins)} thắng / ${Math.max(safeNumber(selected.total_games) - safeNumber(selected.wins), 0)} thua`} accent />
                  <StatCard label="Champion pool" value={allChamps.length} sublabel="Champions đã chơi" />
                </div>
                <Panel title="Win rate theo năm" subtitle="Tooltip hiển thị cả số trận">
                  {yearlyData.length ? <ResponsiveContainer width="100%" height={220}>
                    <LineChart data={yearlyData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.border} />
                      <XAxis dataKey="year" {...axisProps(11)} />
                      <YAxis domain={[0, 100]} tickFormatter={(value) => `${value}%`} {...axisProps(11)} />
                      <Tooltip {...TOOLTIP_STYLE} formatter={(value, _name, point) => [`${value}% (${point.payload.games} games)`, "Win rate"]} />
                      <Line type="monotone" dataKey="win_rate" name="Win rate" stroke={CHART_COLORS.accent} strokeWidth={2} dot={{ fill: CHART_COLORS.accent, r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer> : <p className="py-8 text-center text-sm text-textMuted">Chưa có dữ liệu win rate theo năm.</p>}
                </Panel>
                <Panel
                  title="Champion pool"
                  subtitle="Top champion theo số game"
                  action={<div className="flex items-center gap-2"><label htmlFor="champion-limit" className="text-xs text-textMuted">Hiển thị</label><select id="champion-limit" aria-label="Giới hạn champion hiển thị" value={champLimit} onChange={(event) => setChampLimit(Number(event.target.value))} className="max-w-[112px] rounded-lg border border-border bg-bg px-2 py-1 text-xs text-text focus:border-accent focus:outline-none">{[10, 20, 30, 50, 999].map((n) => <option key={n} value={n}>{n === 999 ? "Tất cả" : n}</option>)}</select></div>}
                >
                  {champData.length ? <div className="overflow-y-auto" style={{ maxHeight: 480 }}>
                    <div style={{ height: Math.max(260, champData.length * 32), minWidth: 0 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={champData} layout="vertical" margin={{ top: 4, right: 48, left: 68, bottom: 4 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.border} horizontal={false} />
                          <XAxis type="number" {...axisProps(10)} />
                          <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: CHART_COLORS.text }} axisLine={{ stroke: CHART_COLORS.border }} tickLine={false} width={64} />
                          <YAxis yAxisId="wr" orientation="right" type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} {...axisProps(10)} width={42} />
                          <Tooltip {...TOOLTIP_STYLE} formatter={(value, name) => name === "wins" ? [`${value} thắng`, "Thắng"] : name === "losses" ? [`${value} thua`, "Thua"] : [`${value}%`, "Win rate"]} />
                          <Legend {...LEGEND_PROPS} formatter={legendFormatter({ wins: "Thắng", losses: "Thua", win_rate: "Win rate" })} />
                          <Bar dataKey="wins" stackId="games" fill={CHART_COLORS.win} name="wins" />
              
              
              
              
              
                          <Bar dataKey="losses" stackId="games" fill={CHART_COLORS.loss} name="losses" radius={[0, 3, 3, 0]} />
                          <Line yAxisId="wr" type="monotone" dataKey="win_rate" name="win_rate" stroke={CHART_COLORS.amber} strokeWidth={1.7} dot={false} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div> : <p className="py-8 text-center text-sm text-textMuted">Chưa có dữ liệu champion pool.</p>}
                </Panel>
              </>
            ) : <Panel><p className="py-10 text-center text-sm text-textMuted">Chưa có dữ liệu chi tiết cho player này.</p></Panel>}
          </div>
        </section>
      )}

      {activeTab === "clustering" && (
        <section id="players-panel-clustering" role="tabpanel" aria-labelledby="players-tab-clustering" className="min-w-0 space-y-5">
          {clusterError ? <ErrorMessage>{clusterError}</ErrorMessage> : loadingClusters ? <Panel title="Career Clustering" loading><div className="h-80" /></Panel> : (
            <>
              <Panel title="Player Career Clustering" subtitle={`KMeans K=3 · Silhouette Score 0.76 (kết quả từ pipeline, không tính lại ở frontend) · PCA 2D projection · ${clusters.length} players`}>
                {clusters.length === 0 ? <p className="py-10 text-center text-sm text-textMuted">Không có dữ liệu clustering.</p> : <>
                  <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {clusterGroups.map((group) => (
                      <div key={group.label} className="min-w-0 rounded-xl border border-border bg-bg p-4">
                        <div className="mb-2 flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: group.color }} /><span className="text-sm font-medium text-text">{group.label}</span><span className="ml-auto font-mono text-xs text-textMuted">{group.data.length}</span></div>
                        <div className="flex flex-wrap gap-1.5">{group.data.map((player, index) => <span key={player.player_id ?? player.player_name ?? index} className="rounded-full border px-2 py-0.5 text-xs" style={{ color: group.color, borderColor: group.color, backgroundColor: "var(--color-surface-alt)" }}>{player.player_name || "—"}</span>)}</div>
                      </div>
                    ))}
                  </div>
                  <div className="min-w-0">
                    <ResponsiveContainer width="100%" height={340}>
                      <ScatterChart margin={{ top: 16, right: 16, left: 0, bottom: 12 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.border} />
                        <XAxis type="number" dataKey="PC1" name="PC1" {...axisProps(10)} label={{ value: "PC1", position: "insideBottom", offset: -4, fill: CHART_COLORS.textMuted, fontSize: 11 }} />
                        <YAxis type="number" dataKey="PC2" name="PC2" {...axisProps(10)} label={{ value: "PC2", angle: -90, position: "insideLeft", fill: CHART_COLORS.textMuted, fontSize: 11 }} />
                        <ZAxis range={[80, 80]} />
                        <Tooltip contentStyle={TOOLTIP_STYLE.contentStyle} cursor={{ stroke: CHART_COLORS.border }} content={({ active, payload }) => {
                          if (!active || !payload?.[0]) return null;
                          const point = payload[0].payload;
                          const wr = Number(point.overall_winrate);
                          return <div className="space-y-1 rounded-xl border border-border bg-surface px-3 py-2.5 text-xs"><div className="font-semibold text-text">{point.player_name || "—"}</div><div className="text-textMuted">{point.cluster_label || "—"}</div><div className="text-textMuted">Win rate: <span className="text-text">{Number.isFinite(wr) ? `${(wr * 100).toFixed(1)}%` : "—"}</span></div><div className="text-textMuted">Games: <span className="text-text">{point.total_games ?? "—"}</span></div></div>;
                        }} />
                        {clusterGroups.map((group) => <Scatter key={group.label} name={group.label} data={group.data} fill={group.color} fillOpacity={0.88} />)}
                        <Legend {...LEGEND_PROPS} formatter={legendFormatter()} />
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                </>}
              </Panel>
              <Panel title="Giải thích clusters" variant="glass">
                <div className="grid grid-cols-1 gap-5 text-sm sm:grid-cols-3">
                  {[
                    ["Core Roster", "Nhóm có hồ sơ sự nghiệp nổi bật theo các biến đầu vào của pipeline, có thể gồm số trận, win rate và độ đa dạng champion pool."],
                    ["Veteran", "Nhóm có hồ sơ sự nghiệp với đặc điểm khác biệt so với nhóm còn lại xét trên các biến đầu vào của pipeline."],
                    ["Outlier", "Nhóm có hồ sơ sự nghiệp nằm xa hơn so với các nhóm khác trong không gian đặc trưng được pipeline sử dụng."],
                  ].map(([label, description]) => <div key={label}><div className="mb-2 flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: CLUSTER_COLORS[label] }} /><span className="font-medium text-text">{label}</span></div><p className="text-xs leading-relaxed text-textMuted">{description}</p></div>)}
                </div>
                <p className="mt-4 text-xs text-textMuted">Các cụm phản ánh nhóm theo hồ sơ sự nghiệp; tên gọi chỉ mô tả nhãn cluster từ pipeline, không khẳng định playstyle hay quan hệ nhân quả.</p>
              </Panel>
            </>
          )}
        </section>
      )}

      {activeTab === "vs" && (
        <section id="players-panel-vs" role="tabpanel" aria-labelledby="players-tab-vs" className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
          <Roster players={players} selected={selected} onSelect={setSelected} loading={loadingList} error={rosterError} />
          <div className="min-w-0 space-y-4">
            <Panel>
              {loadingOpponents ? <div className="animate-pulse space-y-2" aria-label="Đang tải danh sách đối thủ"><div className="h-3 w-24 rounded bg-surfaceHover" /><div className="h-10 w-full rounded-lg bg-surfaceHover" /></div> : <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                <label htmlFor="opponent-select" className="shrink-0 text-xs font-medium uppercase tracking-wide text-textMuted">Đối thủ</label>
                <select id="opponent-select" aria-label="Chọn đội đối thủ" value={selectedOpponent?.id_team ?? ""} onChange={(event) => setSelectedOpponent(opponents.find((item) => String(item.id_team) === event.target.value) ?? null)} disabled={loadingOpponents || !!opponentError} className="min-w-0 flex-1 rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text focus:border-accent focus:outline-none">
                  <option value="">{loadingOpponents ? "Đang tải đối thủ…" : "-- Chọn đối thủ --"}</option>
                  {opponents.map((opponent) => <option key={opponent.id_team} value={opponent.id_team}>{opponent.name} ({opponent.total_games} games)</option>)}
                </select>
              </div>}
              {opponentError && <div className="mt-3"><ErrorMessage>{opponentError}</ErrorMessage></div>}
            </Panel>
            <Panel title={selected && selectedOpponent ? `${selected.ingame_name} vs ${selectedOpponent.name}` : "Champion picks vs đối thủ"} subtitle="Top 15 champion theo số game">
              {!selected ? <p className="py-12 text-center text-sm text-textMuted">Chọn player trong roster.</p>
                : !selectedOpponent ? <p className="py-12 text-center text-sm text-textMuted">Chọn đối thủ để xem.</p>
                : loadingVs ? <div className="animate-pulse space-y-2" aria-label="Đang tải matchup">{[...Array(5)].map((_, index) => <div key={index} className="h-10 rounded bg-surfaceHover" />)}</div>
                : vsError ? <ErrorMessage>{vsError}</ErrorMessage>
                : vsData.length === 0 ? <p className="py-12 text-center text-sm text-textMuted">Không có dữ liệu cho matchup này.</p>
                : <div className="overflow-x-auto rounded-xl border border-border bg-surface/40">
                  <table className="w-full min-w-[540px] text-left">
                    <thead><tr className="border-b border-border bg-bg/50">{["Champion", "Games", "Wins", "Win Rate"].map((heading) => <th key={heading} className="px-4 py-3 text-xs font-medium uppercase tracking-widest text-textMuted">{heading}</th>)}</tr></thead>
                    <tbody className="divide-y divide-border/40">
                      {topVsData.map((row) => {
                        const games = safeNumber(row.games_played);
                        const wins = safeNumber(row.wins);
                        const rawRate = games > 0 ? wins / games : null;
                        return <tr key={row.champion_name} className="transition-colors hover:bg-surfaceHover/30">
                          <td className="px-4 py-3"><div className="flex items-center gap-2.5"><ChampionAvatar imageUrl={row.image_url || row.champion_image_url} championName={row.champion_name} size={32} className="rounded-lg" /><span className="text-sm font-medium text-text">{row.champion_name || "—"}</span></div></td>
                          <td className="px-4 py-3 font-mono text-sm text-textMuted">{row.games_played ?? "—"}</td>
                          <td className="px-4 py-3 font-mono text-sm text-textMuted">{row.wins ?? "—"}</td>
                          <td className="px-4 py-3"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-white/5 px-2.5 py-0.5 font-mono text-xs font-semibold text-textMuted">{rawRate === null ? "—" : `${(rawRate * 100).toFixed(1)}%`}</span>{games < 3 && <span className="rounded-full border border-border px-2 py-0.5 text-[10px] text-textMuted">ít mẫu</span>}</div></td>
                        </tr>;
                      })}
                    </tbody>
                  </table>
                </div>}
            </Panel>
          </div>
        </section>
      )}
    </div>
  );
}
