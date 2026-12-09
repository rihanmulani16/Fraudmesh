import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RiskBar } from "../components/RiskBar";
import { BankChip } from "../components/BankChip";
import { AnimatedExplainTree } from "../components/AnimatedExplainTree";
import { Mesh3DScene } from "../components/Mesh3DScene";
import { HomePage } from "../pages/HomePage";
import { LoginPage } from "../pages/LoginPage";
import { DecisionsPage } from "../pages/DecisionsPage";
import { App } from "../App";
import { formatINR } from "../lib/format";

describe("FraudMesh UI primitives, Login-first flow, 3D fallback, and Audit Ledger", () => {
  it("formats paise into Indian Rupee shorthand", () => {
    expect(formatINR(42_000_000)).toBe("₹4.20L");
    expect(formatINR(150_000)).toBe("₹1.5K");
  });

  it("opens LoginPage first when unauthenticated with all 3 demo login personas", () => {
    window.localStorage.removeItem("fraudmesh_session");
    render(<App />);
    expect(screen.getByText(/Step 1: Choose a Demo Login \(3 Personas\)/i)).toBeTruthy();
    expect(screen.getByText(/Person 1 · Fraud Analyst/i)).toBeTruthy();
    expect(screen.getByText(/Person 2 · Fraud Team Lead/i)).toBeTruthy();
    expect(screen.getByText(/Person 3 · Evaluator \/ Jury/i)).toBeTruthy();
  });

  it("renders RiskBar, BankChip, animated pipeline tree, and graceful 3D fallback", () => {
    render(
      <div>
        <RiskBar value={87} />
        <BankChip bank="A" />
        <AnimatedExplainTree mode="pipeline" />
        <Mesh3DScene mode="federation" />
      </div>
    );
    expect(screen.getByLabelText("Risk score 87 out of 100")).toBeTruthy();
    expect(screen.getByText("A · SBI")).toBeTruthy();
    expect(screen.getByLabelText("FraudMesh animated pipeline tree")).toBeTruthy();
  });

  it("renders HomePage, LoginPage, and DecisionsPage cleanly", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <HomePage />
          <LoginPage />
          <DecisionsPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(screen.getByText(/See cross-bank mule rings/i)).toBeTruthy();
    expect(screen.getByText(/Audit & Frozen Accounts Ledger/i)).toBeTruthy();
  });
});
