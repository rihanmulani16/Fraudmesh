import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Play, Pause } from "lucide-react";
import { API_BASE_URL, roleHeaders } from "../api/client";
import { useConsoleStore } from "../store/useConsoleStore";

export const SimulatePage: React.FC = () => {
  const { role, setRole } = useConsoleStore();
  const navigate = useNavigate();

  const [topology, setTopology] = useState("gather_scatter");
  const [banksCount, setBanksCount] = useState(3);
  const [injectStatus, setInjectStatus] = useState<string | null>(null);
  const [injectErr, setInjectErr] = useState<string | null>(null);

  const [poisonBank, setPoisonBank] = useState("B");
  const [poisonMode, setPoisonMode] = useState("signflip");
  const [poisonActive, setPoisonActive] = useState(false);
  const [poisonResult, setPoisonResult] = useState<{
    fedavg_ring_recall: number;
    robust_ring_recall: number;
    message: string;
  } | null>(null);
  const [poisonErr, setPoisonErr] = useState<string | null>(null);

  const [replayOn, setReplayOn] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState(2);
  const [replayCount, setReplayCount] = useState(0);

  const ensureEvaluator = () => {
    if (role !== "evaluator") setRole("evaluator");
  };

  useEffect(() => {
    if (!replayOn) return;
    const ms = Math.max(1200, Math.round(6000 / replaySpeed));
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/sim/inject-ring`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...roleHeaders("evaluator") },
          body: JSON.stringify({ topology: "chain", banks_count: 3, total_value_paise: 31_000_000, dwell_sec: 180 }),
        });
        if (res.ok) setReplayCount((c) => c + 1);
      } catch {
        // ignore transient network errors
      }
    }, ms);
    return () => window.clearInterval(timer);
  }, [replayOn, replaySpeed]);

  const handleInject = async () => {
    ensureEvaluator();
    setInjectErr(null);
    const res = await fetch(`${API_BASE_URL}/api/sim/inject-ring`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...roleHeaders("evaluator") },
      body: JSON.stringify({ topology, banks_count: banksCount, total_value_paise: 42_000_000, dwell_sec: 240 }),
    });
    if (res.ok) {
      const ring = await res.json();
      setInjectStatus(`Injected ${ring.ring_id} across ${ring.banks.length} banks.`);
      navigate(`/rings/${ring.ring_id}`);
    } else {
      const err = await res.json().catch(() => ({}));
      setInjectErr(err?.detail?.message || "Injection blocked: verify Evaluator role and backend status.");
    }
  };

  const handlePoisonToggle = async () => {
    ensureEvaluator();
    setPoisonErr(null);
    const next = !poisonActive;
    const res = await fetch(
      `${API_BASE_URL}/api/sim/poison?bank=${poisonBank}&mode=${poisonMode}&enabled=${next}`,
      {
        method: "POST",
        headers: roleHeaders("evaluator"),
      }
    );
    if (res.ok) {
      const data = await res.json();
      setPoisonActive(next);
      setPoisonResult(data);
    } else {
      const err = await res.json().catch(() => ({}));
      setPoisonErr(err?.detail?.message || "Failed to toggle poisoning simulation.");
    }
  };

  return (
    <main className="mx-auto max-w-[1100px] px-6 py-6 space-y-5">
      <div className="border-b border-rule pb-4">
        <h1 className="text-[24px] font-semibold text-ink">Digital Twin evaluator simulator</h1>
        <p className="text-[13px] text-ink-soft mt-1">
          Live demonstration controls: stream synthetic transactions via SSE, inject a cross-bank ring, or stress-test Byzantine poisoning.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <section className="data-surface p-5 space-y-4">
          <h2 className="text-[16px] font-semibold text-ink">1. Inject synthetic cross-bank ring</h2>
          <label className="block text-[13px]">
            <span className="text-ink-soft">Topology</span>
            <select
              value={topology}
              onChange={(e) => setTopology(e.target.value)}
              className="mt-1 block w-full rounded-[2px] border border-rule bg-paper px-3 py-2 text-ink"
            >
              <option value="gather_scatter">Gather-scatter (5 accounts)</option>
              <option value="chain">Linear chain</option>
              <option value="fan_out">Fan-out split</option>
              <option value="cycle">Layering cycle</option>
            </select>
          </label>
          <label className="block text-[13px]">
            <span className="text-ink-soft">Banks spanned ({banksCount})</span>
            <input
              type="range"
              min={2}
              max={4}
              value={banksCount}
              onChange={(e) => setBanksCount(Number(e.target.value))}
              className="mt-1 block w-full"
            />
          </label>
          <button
            type="button"
            onClick={handleInject}
            className="control-btn border border-ink bg-ink px-4 py-2 text-[13px] font-medium text-surface"
          >
            Inject ring &amp; open case
          </button>
          {injectStatus && <p className="text-[12px] text-safe">{injectStatus}</p>}
          {injectErr && <p className="text-[12px] text-alert">{injectErr}</p>}
        </section>

        <section className="data-surface p-5 space-y-4">
          <h2 className="text-[16px] font-semibold text-ink">2. Malicious bank poisoning stress test</h2>
          <div className="grid grid-cols-2 gap-3 text-[13px]">
            <label className="block">
              <span className="text-ink-soft">Compromised bank</span>
              <select
                value={poisonBank}
                onChange={(e) => setPoisonBank(e.target.value)}
                className="mt-1 block w-full rounded-[2px] border border-rule bg-paper px-2.5 py-2 text-ink"
              >
                <option value="A">Bank A · SBI</option>
                <option value="B">Bank B · HDFC</option>
                <option value="C">Bank C · ICICI</option>
                <option value="D">Bank D · PNB</option>
              </select>
            </label>
            <label className="block">
              <span className="text-ink-soft">Attack mode</span>
              <select
                value={poisonMode}
                onChange={(e) => setPoisonMode(e.target.value)}
                className="mt-1 block w-full rounded-[2px] border border-rule bg-paper px-2.5 py-2 text-ink"
              >
                <option value="signflip">Sign-flip gradients</option>
                <option value="label_flip">Label-flip training</option>
                <option value="scaled_replacement">Scaled replacement (10x)</option>
              </select>
            </label>
          </div>
          <button
            type="button"
            onClick={handlePoisonToggle}
            className={`control-btn border px-4 py-2 text-[13px] font-medium ${
              poisonActive ? "border-alert bg-alert text-surface" : "border-rule bg-paper text-ink"
            }`}
          >
            {poisonActive ? `Disable Bank ${poisonBank} poisoning` : `Activate Bank ${poisonBank} ${poisonMode} poisoning`}
          </button>
          {poisonErr && <p className="text-[12px] text-alert">{poisonErr}</p>}
          {poisonResult && (
            <div className="space-y-2 rounded-[2px] border border-rule bg-paper p-3 text-[12px]">
              <p className="text-ink font-medium">{poisonResult.message}</p>
              <div className="space-y-1.5">
                <div>
                  <div className="flex justify-between">
                    <span>Naive FedAvg Ring Recall</span>
                    <span className="tabular-nums font-semibold">{Math.round(poisonResult.fedavg_ring_recall * 100)}%</span>
                  </div>
                  <div className="mt-1 h-2 bg-[#DCE2EA] rounded-[2px] overflow-hidden">
                    <div
                      className="h-full bg-[#8D99A8] transition-all duration-300"
                      style={{ width: `${Math.round(poisonResult.fedavg_ring_recall * 100)}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between">
                    <span>FraudMesh Trimmed Mean Ring Recall</span>
                    <span className="tabular-nums font-semibold text-safe">
                      {Math.round(poisonResult.robust_ring_recall * 100)}%
                    </span>
                  </div>
                  <div className="mt-1 h-2 bg-[#DCE2EA] rounded-[2px] overflow-hidden">
                    <div
                      className="h-full bg-safe transition-all duration-300"
                      style={{ width: `${Math.round(poisonResult.robust_ring_recall * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Live SSE Replay Stream Controller */}
      <section className="data-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-[16px] font-semibold text-ink">3. Live transaction replay stream (SSE)</h2>
          <p className="text-[13px] text-ink-soft">
            Streams newly discovered cross-bank rings directly into the Ring Queue at {replaySpeed}x speed ({replayCount} emitted this session).
          </p>
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-[12px] text-ink-soft">
            <span>Speed ({replaySpeed}x)</span>
            <input
              type="range"
              min={1}
              max={6}
              value={replaySpeed}
              onChange={(e) => setReplaySpeed(Number(e.target.value))}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              ensureEvaluator();
              setReplayOn((v) => !v);
            }}
            className={`control-btn inline-flex items-center gap-1.5 border px-4 py-2 text-[13px] font-medium ${
              replayOn ? "border-alert bg-alert text-surface" : "border-ink bg-ink text-surface"
            }`}
          >
            {replayOn ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span>{replayOn ? "Pause live replay" : "Start live replay"}</span>
          </button>
        </div>
      </section>
    </main>
  );
};
