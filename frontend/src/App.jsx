import React, { lazy, Suspense, useEffect } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import ServerStatusBanner from "./components/ServerStatusBanner";

const Overview = lazy(() => import("./pages/Overview"));
const Players = lazy(() => import("./pages/Players"));
const MatchHistory = lazy(() => import("./pages/MatchHistory"));
const MetaShifts = lazy(() => import("./pages/MetaShifts"));
const WinPrediction = lazy(() => import("./pages/WinPrediction"));
const Synergy = lazy(() => import("./pages/Synergy"));
const Admin = lazy(() => import("./pages/Admin"));
const Agent = lazy(() => import("./pages/Agent"));

class RouteErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { hasError: false }; }
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error) { console.error("Route render failed:", error); }
  render() {
    if (this.state.hasError) return (
      <section role="alert" className="rounded-xl border border-border bg-surface p-6">
        <h1 className="text-lg font-semibold text-text">Không thể hiển thị trang này</h1>
        <p className="mt-2 text-sm text-textMuted">Đã xảy ra lỗi khi tải nội dung. Vui lòng tải lại trang.</p>
        <button onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm text-white">Tải lại</button>
      </section>
    );
    return this.props.children;
  }
}

function RouteContent() {
  const location = useLocation();
  useEffect(() => {
    const titles = { "/": "Overview", "/players": "Players", "/matches": "Match History", "/meta-shifts": "Meta Shifts", "/win-prediction": "Win Prediction", "/synergy": "Synergy", "/admin": "Admin", "/agent": "Analytics Agent" };
    document.title = `${titles[location.pathname] || "T1 Analytics"} | T1 Analytics`;
  }, [location.pathname]);

  return (
    <RouteErrorBoundary>
      <Suspense fallback={<div className="space-y-4 animate-pulse"><div className="skeleton h-8 w-48" /><div className="skeleton h-48 w-full rounded-xl" /><div className="skeleton h-32 w-full rounded-xl" /></div>}>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/players" element={<Players />} />
          <Route path="/matches" element={<MatchHistory />} />
          <Route path="/meta-shifts" element={<MetaShifts />} />
          <Route path="/win-prediction" element={<WinPrediction />} />
          <Route path="/synergy" element={<Synergy />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/agent" element={<Agent />} />
          <Route path="*" element={<div className="text-sm text-textMuted">Không tìm thấy trang.</div>} />
        </Routes>
      </Suspense>
    </RouteErrorBoundary>
  );
}

export default function App() {
  return <div className="min-h-screen bg-bg"><Navbar /><main className="mx-auto w-full max-w-[1400px] px-4 py-4 sm:px-6 lg:px-8"><ServerStatusBanner /><RouteContent /></main></div>;
}
