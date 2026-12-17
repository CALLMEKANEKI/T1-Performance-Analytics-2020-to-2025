import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, Brain, Info } from "lucide-react";
import { api } from "../lib/api";
import { CHART_COLORS, TOOLTIP_STYLE } from "../lib/chartUtils";
import Panel from "../components/Panel";
import StatCard from "../components/StatCard";
import clsx from "clsx";

function messageFrom(error, fallback) {
  return error?.message || fallback;
}

function finiteNumber(value) {
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function valueOrDash(value) {
  return value === null || value === undefined || value === "" ? "—" : String(value);
}

function formatFeatureName(feature, championsById) {
  const original = String(feature ?? "");
  const pickMatch = original.match(/^(t1|opp)_pick_(\d+)$/i);
  if (pickMatch) {
    const champion = championsById.get(pickMatch[2]);
    if (champion?.name) {
      return `${pickMatch[1].toLowerCase() === "t1" ? "T1" : "Opp"} pick: ${champion.name}`;
    }
    return original;
  }

  const knownLabels = {
    t1_avg_player_wr: "T1 avg. player win rate",
    opp_avg_player_wr: "Opp avg. player win rate",
    t1_avg_champ_wr: "T1 avg. champion win rate",
    opp_avg_champ_wr: "Opp avg. champion win rate",
    t1_avg_player_champ_wr: "T1 avg. player champion win rate",
    opp_avg_player_champ_wr: "Opp avg. player champion win rate",
    t1_avg_champ_picks: "T1 avg. champion picks",
    opp_avg_champ_picks: "Opp avg. champion picks",
    t1_total_champ_experience: "T1 total champion experience",
    opp_total_champ_experience: "Opp total champion experience",
    t1_is_blue: "T1 is blue side",
    patch_num: "Patch number",
  };
  if (knownLabels[original]) return knownLabels[original];

  return original
    .replace(/^t1_/, "T1 ")
    .replace(/^opp_/, "Opp ")
    .replace(/_/g, " ")
    .replace(/\bavg\b/g, "avg.")
    .replace(/\bwr\b/g, "win rate")
    .replace(/^\w/, (character) => character.toUpperCase());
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

function InsightCard({ icon: Icon, title, description, variant = "default" }) {
  const variants = {
    default: "border-border",
    info: "border-accent/30 bg-accent/5",
  };
  return (
    <div className={clsx("rounded-xl border bg-surface p-4", variants[variant])}>
      <div className="flex items-start gap-3">
        <div className={clsx(
          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
          variant === "info" ? "bg-accent/10" : "border border-border bg-surface"
        )}>
          <Icon size={15} aria-hidden="true" className={variant === "info" ? "text-accent" : "text-textMuted"} />
        </div>
        <div className="min-w-0">
          <div className="mb-1 text-sm font-medium text-text">{title}</div>
          <p className="text-xs leading-relaxed text-textMuted">{description}</p>
        </div>
      </div>
    </div>
  );
}

function MetricSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {[...Array(3)].map((_, index) => (
        <div key={index} className="rounded-xl border border-border bg-surface px-5 py-4">
          <div className="skeleton mb-3 h-3 w-24 rounded" />
          <div className="skeleton h-9 w-20 rounded" />
          <div className="skeleton mt-2 h-3 w-32 rounded" />
        </div>
      ))}
    </div>
  );
}

export default function WinPrediction() {
  const [info, setInfo] = useState(null);
  const [shap, setShap] = useState([]);
  const [champions, setChampions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({ info: "", shap: "", champions: "" });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrors({ info: "", shap: "", champions: "" });

    Promise.allSettled([
      api.model1Info(),
      api.model1ShapImportance(15),
      api.champions(),
    ]).then(([infoResult, shapResult, championResult]) => {
      if (cancelled) return;

      setInfo(infoResult.status === "fulfilled" ? infoResult.value : null);
      setShap(
        shapResult.status === "fulfilled" && Array.isArray(shapResult.value)
          ? shapResult.value
          : []
      );
      setChampions(
        championResult.status === "fulfilled" && Array.isArray(championResult.value)
          ? championResult.value
          : []
      );
      setErrors({
        info: infoResult.status === "rejected"
          ? messageFrom(infoResult.reason, "Không tải được thông tin model.")
          : "",
        shap: shapResult.status === "rejected"
          ? messageFrom(shapResult.reason, "Không tải được SHAP importance.")
          : "",
        champions: championResult.status === "rejected"
          ? messageFrom(championResult.reason, "Không tải được danh sách champion để map feature.")
          : "",
      });
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => { cancelled = true; };
  }, [retry]);

  const championsById = useMemo(() => {
    const map = new Map();
    champions.forEach((champion) => map.set(String(champion.champion_id), champion));
    return map;
  }, [champions]);

  const chartData = useMemo(() => shap
    .map((row, index) => {
      const importance = finiteNumber(row?.mean_shap);
      if (importance === null || typeof row?.feature !== "string") return null;
      return {
        rawFeature: row.feature,
        feature: formatFeatureName(row.feature, championsById),
        importance,
        key: `${row.feature}-${index}`,
      };
    })
    .filter(Boolean)
    .slice(0, 15)
    .reverse(), [shap, championsById]);

  const analysisFeatures = chartData.filter((row) =>
    /avg_player_wr|rolling|player_champ_wr/i.test(row.rawFeature)
  );
  const hasModelInfo = Boolean(info);

  return (
    <div className="space-y-6">
      <header className="animate-fade-in">
        <h1 className="font-display text-2xl font-bold tracking-tight text-text">Win Prediction Model</h1>
        <p className="mt-1 text-sm text-textMuted">
          Phân tích artifact và kết quả đánh giá model; trang này không dự đoán trận đấu.
        </p>
      </header>

      <section
        aria-label="Metrics verification notice"
        className="flex items-start gap-3 rounded-xl border border-amber/40 bg-amber/10 px-5 py-4"
      >
        <AlertTriangle size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-amber" />
        <div>
          <div className="mb-0.5 text-sm font-semibold text-text">Metrics chưa xác minh</div>
          <p className="text-xs leading-relaxed text-textMuted">
            Metrics hiện chưa được xác minh nguồn training; backend có thể trả giá trị mặc định.
            Các giá trị chỉ hiển thị khi response có provenance xác nhận.
          </p>
        </div>
      </section>

      {errors.info && (
        <RetryNotice
          message={`Không tải được model1/info. Artifact có thể chưa được load (API có thể trả 404): ${errors.info}`}
          onRetry={() => setRetry((value) => value + 1)}
        />
      )}

      {loading ? (
        <MetricSkeleton />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="LightGBM AUC"
            value="—"
            sublabel="Chưa xác minh nguồn training"
          />
          <StatCard
            label="Accuracy"
            value="—"
            sublabel="Chưa xác minh nguồn training"
          />
          <StatCard
            label="Baseline"
            value="—"
            sublabel="Không có kết quả fold đã xác minh"
            accent
          />
        </div>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel
          title="Feature Importance (SHAP)"
          subtitle="Top 15 theo mean |SHAP|"
          loading={loading}
        >
          {errors.shap ? (
            <RetryNotice
              message={errors.shap}
              onRetry={() => setRetry((value) => value + 1)}
            />
          ) : chartData.length === 0 ? (
            <p className="py-12 text-center text-sm text-textMuted" role="status">
              Chưa có dữ liệu SHAP importance.
            </p>
          ) : (
            <>
              <div role="img" aria-label="Top SHAP feature importance, mean absolute SHAP values">
                <ResponsiveContainer width="100%" height={Math.max(340, chartData.length * 28)}>
                  <BarChart
                    data={chartData}
                    layout="vertical"
                    margin={{ top: 8, right: 12, left: 0, bottom: 22 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.border} horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 10, fill: CHART_COLORS.textMuted }}
                      axisLine={{ stroke: CHART_COLORS.border }}
                      tickLine={false}
                      label={{
                        value: "mean |SHAP|",
                        position: "insideBottom",
                        offset: -14,
                        fill: CHART_COLORS.textMuted,
                        fontSize: 11,
                      }}
                    />
                    <YAxis
                      type="category"
                      dataKey="feature"
                      tick={{ fontSize: 10, fill: CHART_COLORS.text }}
                      width={128}
                      axisLine={{ stroke: CHART_COLORS.border }}
                      tickLine={false}
                    />
                    <Tooltip
                      {...TOOLTIP_STYLE}
                      formatter={(value) => [finiteNumber(value)?.toFixed(5) ?? "—", "mean |SHAP|"]}
                    />
                    <Bar dataKey="importance" radius={[0, 4, 4, 0]} name="mean |SHAP|">
                      {chartData.map((item) => (
                        <Cell key={item.key} fill={CHART_COLORS.accent} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-xs text-textMuted">
                Độ lớn đóng góp, không cho biết chiều tác động.
              </p>
              {errors.champions && (
                <div className="mt-3">
                  <RetryNotice
                    message={`${errors.champions} Champion pick feature sẽ giữ nguyên tên gốc.`}
                    onRetry={() => setRetry((value) => value + 1)}
                  />
                </div>
              )}
            </>
          )}
        </Panel>

        <div className="min-w-0 space-y-6">
          <Panel title="Phân tích kết quả" loading={loading}>
            {errors.shap ? (
              <p role="status" className="text-sm text-textMuted">
                Chưa thể phân tích feature do SHAP importance chưa tải được.
              </p>
            ) : (
              <div className="space-y-4">
                <InsightCard
                  icon={Brain}
                  variant="info"
                  title="Đọc SHAP một cách thận trọng"
                  description={analysisFeatures.length
                    ? `Trong các feature SHAP đang hiển thị có ${analysisFeatures.length} feature liên quan rolling/player form. Đây là độ lớn đóng góp trong artifact, không chứng minh quan hệ nhân quả hay khả năng dự đoán.`
                    : "SHAP mô tả độ lớn đóng góp của feature trong artifact; không chứng minh quan hệ nhân quả hay khả năng dự đoán."}
                />
                <InsightCard
                  icon={Info}
                  title="Phạm vi dữ liệu"
                  description="Cỡ mẫu và giai đoạn chỉ được hiển thị từ metadata API nếu có. Kết quả này là giới hạn đã biết của dự án, không phải model dùng để dự đoán thực tế."
                />
              </div>
            )}
          </Panel>

          <Panel title="Model metadata" variant="glass" loading={loading}>
            {!hasModelInfo ? (
              <p className="text-sm text-textMuted">Chưa có metadata model từ API.</p>
            ) : (
              <dl className="space-y-2 text-xs">
                <div className="flex flex-wrap justify-between gap-2">
                  <dt className="text-textMuted">Model type</dt>
                  <dd className="text-right font-mono text-text">{valueOrDash(info.model_type)}</dd>
                </div>
                <div className="flex flex-wrap justify-between gap-2">
                  <dt className="text-textMuted">Features</dt>
                  <dd className="text-right font-mono text-text">{valueOrDash(info.n_features)}</dd>
                </div>
                <div className="flex flex-wrap justify-between gap-2">
                  <dt className="text-textMuted">Training games</dt>
                  <dd className="text-right font-mono text-text">{valueOrDash(info.training_games)}</dd>
                </div>
                <div className="flex flex-wrap justify-between gap-2">
                  <dt className="text-textMuted">Training period</dt>
                  <dd className="text-right font-mono text-text">{valueOrDash(info.training_period)}</dd>
                </div>
              </dl>
            )}
          </Panel>
        </div>
      </div>

      <Panel
        title="Fold evaluation"
        subtitle="TimeSeriesSplit 5 fold – chi tiết kết quả từng fold chưa được lưu trong artifact."
        loading={loading}
      >
        <p className="text-sm leading-relaxed text-textMuted">
          Không có fold AUC, period hoặc note đã được xác nhận để hiển thị.
        </p>
      </Panel>
    </div>
  );
}
