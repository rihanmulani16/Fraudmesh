import React, { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { API_BASE_URL } from "./api/client";
import { StatusFooter } from "./components/StatusFooter";
import { TopNav } from "./components/TopNav";
import { AccountPage } from "./pages/AccountPage";
import { CasesPage } from "./pages/CasesPage";
import { DecisionsPage } from "./pages/DecisionsPage";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { QueuePage } from "./pages/QueuePage";
import { RingCasePage } from "./pages/RingCasePage";
import { SimulatePage } from "./pages/SimulatePage";
import { TrustPage } from "./pages/TrustPage";
import { useConsoleStore } from "./store/useConsoleStore";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 10_000, refetchOnWindowFocus: false } },
});

const StreamSubscriber: React.FC = () => {
  const qc = useQueryClient();
  const { setSseConnected, incrementLiveRings, isAuthenticated } = useConsoleStore();

  useEffect(() => {
    if (!isAuthenticated || typeof EventSource === "undefined") return;
    const es = new EventSource(`${API_BASE_URL}/api/stream/rings?speed=1`);
    es.onopen = () => setSseConnected(true);
    es.addEventListener("ring_discovered", () => {
      incrementLiveRings();
      qc.invalidateQueries({ queryKey: ["rings"] });
      qc.invalidateQueries({ queryKey: ["rings-home"] });
    });
    es.onerror = () => setSseConnected(false);
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [qc, setSseConnected, incrementLiveRings, isAuthenticated]);

  return null;
};

const AppRoutes: React.FC = () => {
  const isAuthenticated = useConsoleStore((s) => s.isAuthenticated);

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <StreamSubscriber />
      <TopNav />
      <div className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/queue" element={<QueuePage />} />
          <Route path="/decisions" element={<DecisionsPage />} />
          <Route path="/rings/:ringId" element={<RingCasePage />} />
          <Route path="/accounts/:accountId" element={<AccountPage />} />
          <Route path="/cases" element={<CasesPage />} />
          <Route path="/trust" element={<TrustPage />} />
          <Route path="/simulate" element={<SimulatePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      <StatusFooter />
    </div>
  );
};

export const App: React.FC = () => (
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  </QueryClientProvider>
);

export default App;
