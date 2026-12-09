import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ShieldCheck, Activity, UserCheck, Bell, LogOut } from "lucide-react";
import { useConsoleStore, type LensPerspective, type Role } from "../store/useConsoleStore";

export const TopNav: React.FC = () => {
  const {
    session,
    logout,
    role,
    setRole,
    lensBank,
    setLensBank,
    sseConnected,
    liveNewRingsCount,
    resetLiveRings,
  } = useConsoleStore();
  const navigate = useNavigate();

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-1.5 text-[13px] font-medium control-btn transition-colors whitespace-nowrap ${
      isActive ? "bg-ink text-surface" : "text-ink-soft hover:text-ink hover:bg-[#E2E7EE]"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-surface/95 px-6 py-2.5">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-5">
          <NavLink to="/" className="flex items-center gap-2 text-ink no-underline">
            <ShieldCheck className="h-5 w-5 text-[#2F6FB0]" />
            <span className="text-[16px] font-semibold tracking-tight">FraudMesh</span>
          </NavLink>
          <nav className="flex flex-wrap items-center gap-1" aria-label="Primary navigation">
            <NavLink to="/" end className={navClass}>
              Home
            </NavLink>
            <NavLink to="/queue" className={navClass}>
              Ring queue
            </NavLink>
            <NavLink to="/decisions" className={navClass}>
              Audit ledger
            </NavLink>
            <NavLink to="/cases" className={navClass}>
              Closed cases
            </NavLink>
            <NavLink to="/trust" className={navClass}>
              Trust
            </NavLink>
            <NavLink to="/simulate" className={navClass}>
              Simulate
            </NavLink>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {liveNewRingsCount > 0 && (
            <button
              type="button"
              onClick={() => {
                resetLiveRings();
                navigate("/queue");
              }}
              className="control-btn inline-flex items-center gap-1 bg-alert px-2.5 py-1 text-[11px] font-semibold text-surface"
            >
              <Bell className="h-3 w-3" />+{liveNewRingsCount} new
            </button>
          )}

          <div className="hidden xl:flex items-center gap-1.5 text-[12px] text-ink-soft">
            <Activity className={`h-3.5 w-3.5 ${sseConnected ? "text-safe" : "text-ink-soft"}`} />
            <span>{sseConnected ? "Live" : "Idle"}</span>
          </div>

          <label className="flex items-center gap-1.5 text-[12px] text-ink-soft">
            <span>Lens:</span>
            <select
              aria-label="Perspective lens"
              value={lensBank}
              onChange={(e) => setLensBank(e.target.value as LensPerspective)}
              className="rounded-[2px] border border-rule bg-paper px-2 py-1 text-[12px] font-medium text-ink"
            >
              <option value="federation">Federation view</option>
              <option value="A">Bank A · SBI</option>
              <option value="B">Bank B · HDFC</option>
              <option value="C">Bank C · ICICI</option>
              <option value="D">Bank D · PNB</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[12px] text-ink-soft">
            <span>Role:</span>
            <select
              aria-label="Active workspace role"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="rounded-[2px] border border-rule bg-paper px-2 py-1 text-[12px] font-medium text-ink"
            >
              <option value="analyst">Analyst</option>
              <option value="lead">Team lead</option>
              <option value="evaluator">Evaluator</option>
            </select>
          </label>

          <NavLink
            to="/login"
            className="control-btn inline-flex items-center gap-1.5 border border-rule bg-paper px-2.5 py-1 text-[12px] font-medium text-ink no-underline hover:bg-[#E2E7EE]"
          >
            <UserCheck className="h-3.5 w-3.5 text-[#2F6FB0]" />
            <span>{session.displayName.split(" ")[0]}</span>
          </NavLink>
          <button
            type="button"
            title="Sign out to login screen"
            aria-label="Sign out"
            onClick={() => {
              logout();
              navigate("/login");
            }}
            className="control-btn border border-rule bg-paper p-1.5 text-ink-soft hover:text-alert"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
