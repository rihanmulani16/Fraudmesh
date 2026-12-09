import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, Lock, UserCheck, ArrowRight, Network, Cpu, Eye } from "lucide-react";
import { useConsoleStore, type Role, type UserSession } from "../store/useConsoleStore";

const DEMO_PERSONAS: (UserSession & { tag: string; desc: string; icon: typeof UserCheck })[] = [
  {
    analystId: "u_asha",
    displayName: "Asha Kulkarni",
    email: "asha@sbi.fraudmesh.in",
    bank: "A",
    role: "analyst",
    evaluatorToken: "",
    tag: "Person 1 · Fraud Analyst",
    desc: "Triage cross-bank rings, inspect Money Trail & SHAP, and log Freeze / Escalate / Dismiss decisions.",
    icon: UserCheck,
  },
  {
    analystId: "u_rohan_lead",
    displayName: "Rohan Deshmukh",
    email: "lead@hdfc.fraudmesh.in",
    bank: "B",
    role: "lead",
    evaluatorToken: "",
    tag: "Person 2 · Fraud Team Lead",
    desc: "Oversee escalated cases, review analyst agreement in Audit Ledger, and export compliance reports.",
    icon: Network,
  },
  {
    analystId: "u_jury_eval",
    displayName: "Prof. Ghule / Jury",
    email: "evaluator@vit.fraudmesh.in",
    bank: "federation",
    role: "evaluator",
    evaluatorToken: "dev-evaluator-key",
    tag: "Person 3 · Evaluator / Jury",
    desc: "Full simulation access: inject live 3-bank rings, trigger Bank B poisoning, and reveal ground truth.",
    icon: Eye,
  },
];

export const LoginPage: React.FC = () => {
  const { session, isAuthenticated, login, logout } = useConsoleStore();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(session.displayName);
  const [email, setEmail] = useState(session.email);
  const [bank, setBank] = useState(session.bank || "A");
  const [role, setRole] = useState<Role>(session.role);
  const [password, setPassword] = useState("fraudmesh-2026");
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes("@") || displayName.trim().length < 2 || password.length < 4) {
      setErr("Enter a valid name, work email, and passphrase (min 4 characters).");
      return;
    }
    const slug = displayName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 20);
    login({
      analystId: `u_${slug || "analyst"}`,
      displayName: displayName.trim(),
      email: email.trim(),
      bank,
      role,
      evaluatorToken: role === "evaluator" ? "dev-evaluator-key" : "",
    });
    navigate("/");
  };

  const quickLogin = (preset: UserSession) => {
    login(preset);
    navigate("/");
  };

  return (
    <main className="min-h-screen bg-paper flex flex-col justify-center px-6 py-10">
      <div className="mx-auto w-full max-w-[1140px] space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rule pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[6px] bg-ink text-surface">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[20px] font-semibold tracking-tight text-ink">FraudMesh</div>
              <div className="text-[12px] text-ink-soft">
                Privacy-Preserving Federated Graph Learning · Cross-Bank UPI Mule Detection
              </div>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 rounded-[2px] border border-rule bg-surface px-3 py-1.5 text-[12px] text-ink-soft">
            <Cpu className="h-3.5 w-3.5 text-[#2F6FB0]" />
            <span>4-Bank Digital Twin · Opacus DP · Flower Krum/TrimmedMean</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-7 lg:grid-cols-12 items-start">
          {/* Left: 3 Instant Demo Logins */}
          <section className="lg:col-span-6 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-[2px] border border-rule bg-surface px-3 py-1 text-[12px] font-medium text-ink-soft">
              <Lock className="h-3.5 w-3.5 text-[#2F6FB0]" />
              Step 1: Choose a Demo Login (3 Personas)
            </div>
            <h1 className="text-[28px] leading-tight font-semibold tracking-tight text-ink">
              Sign in to enter the FraudMesh Console
            </h1>
            <p className="narrative-copy text-[15px] text-ink-soft">
              Select any of the three role personas below to open the Home overview immediately, or sign in with custom institution credentials.
            </p>

            <div className="space-y-3 pt-1">
              {DEMO_PERSONAS.map((p) => {
                const Icon = p.icon;
                return (
                  <button
                    key={p.analystId}
                    type="button"
                    onClick={() => quickLogin(p)}
                    className="w-full data-surface p-4 text-left transition-all hover:border-ink hover:shadow-sm flex items-start justify-between gap-3 group"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4 text-[#2F6FB0]" />
                        <span className="text-[11px] font-semibold text-[#2F6FB0]">{p.tag}</span>
                      </div>
                      <div className="text-[15px] font-semibold text-ink">
                        {p.displayName}{" "}
                        <span className="text-[12px] font-normal text-ink-soft">({p.email})</span>
                      </div>
                      <p className="text-[12px] text-ink-soft leading-relaxed">{p.desc}</p>
                    </div>
                    <span className="mt-1 inline-flex shrink-0 items-center gap-1 control-btn bg-ink px-3 py-1.5 text-[12px] font-medium text-surface group-hover:opacity-90">
                      Demo login <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right: Custom Institutional Credentials Form */}
          <section className="lg:col-span-6 data-surface p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <h2 className="text-[16px] font-semibold text-ink">Custom Investigator Sign-In</h2>
              {isAuthenticated && (
                <span className="inline-flex items-center gap-1 rounded-[2px] bg-safe/15 px-2.5 py-0.5 text-[12px] font-medium text-safe">
                  Active: {session.displayName}
                </span>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-[13px]">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="font-medium text-ink">Full name</span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="mt-1 block w-full rounded-[2px] border border-rule bg-paper px-3 py-2 text-ink"
                    required
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-ink">Work email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 block w-full rounded-[2px] border border-rule bg-paper px-3 py-2 text-ink"
                    required
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="font-medium text-ink">Bank node</span>
                  <select
                    value={bank}
                    onChange={(e) => setBank(e.target.value)}
                    className="mt-1 block w-full rounded-[2px] border border-rule bg-paper px-3 py-2 text-ink"
                  >
                    <option value="A">Bank A · SBI</option>
                    <option value="B">Bank B · HDFC</option>
                    <option value="C">Bank C · ICICI</option>
                    <option value="D">Bank D · PNB</option>
                    <option value="federation">Federation Oversight</option>
                  </select>
                </label>
                <label className="block">
                  <span className="font-medium text-ink">Access role</span>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as Role)}
                    className="mt-1 block w-full rounded-[2px] border border-rule bg-paper px-3 py-2 text-ink"
                  >
                    <option value="analyst">Fraud analyst</option>
                    <option value="lead">Fraud team lead</option>
                    <option value="evaluator">Evaluator / Jury</option>
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="font-medium text-ink">Passphrase</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 block w-full rounded-[2px] border border-rule bg-paper px-3 py-2 text-ink"
                  required
                />
              </label>

              {err && <div className="text-[12px] font-medium text-alert">{err}</div>}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="submit"
                  className="control-btn bg-ink px-5 py-2.5 text-[13px] font-medium text-surface hover:opacity-90"
                >
                  Sign in &amp; open Home
                </button>
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => logout()}
                    className="control-btn border border-rule bg-paper px-4 py-2 text-[13px] font-medium text-ink-soft hover:text-ink"
                  >
                    Sign out
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
};
