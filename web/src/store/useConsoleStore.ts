import { create } from "zustand";

export type Role = "analyst" | "lead" | "evaluator";
export type LensPerspective = "federation" | "A" | "B" | "C" | "D" | "E" | "F";

export interface UserSession {
  analystId: string;
  displayName: string;
  email: string;
  bank: string;
  role: Role;
  evaluatorToken: string;
}

const DEFAULT_SESSION: UserSession = {
  analystId: "u_asha",
  displayName: "Asha Kulkarni",
  email: "asha@fraudmesh.bank",
  bank: "A",
  role: "analyst",
  evaluatorToken: "dev-evaluator-key",
};

function loadInitialSession(): UserSession {
  if (typeof window === "undefined") return DEFAULT_SESSION;
  try {
    const raw = window.localStorage.getItem("fraudmesh_session");
    if (raw) return { ...DEFAULT_SESSION, ...JSON.parse(raw) };
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SESSION;
}

interface ConsoleState {
  session: UserSession;
  isAuthenticated: boolean;
  role: Role;
  lensBank: LensPerspective;
  selectedNodeToken: string | null;
  selectedEdgeId: string | null;
  highlightedReasonId: string | null;
  highlightedNodeIds: string[];
  highlightedEdgeIds: string[];
  drawerAccountToken: string | null;
  timeScrubRatio: number;
  groundTruthVisible: boolean;
  sseConnected: boolean;
  liveNewRingsCount: number;
  login: (user: UserSession) => void;
  logout: () => void;
  setRole: (role: Role) => void;
  setLensBank: (lens: LensPerspective) => void;
  selectNode: (token: string | null, openDrawer?: boolean) => void;
  selectEdge: (edgeId: string | null) => void;
  highlightReason: (reasonId: string | null, nodeIds?: string[], edgeIds?: string[]) => void;
  closeDrawer: () => void;
  setTimeScrubRatio: (r: number) => void;
  toggleGroundTruth: () => void;
  setSseConnected: (connected: boolean) => void;
  incrementLiveRings: () => void;
  resetLiveRings: () => void;
  clearSelections: () => void;
}

const initialSession = loadInitialSession();

export const useConsoleStore = create<ConsoleState>((set) => ({
  session: initialSession,
  isAuthenticated: typeof window !== "undefined" ? Boolean(window.localStorage.getItem("fraudmesh_session")) : true,
  role: initialSession.role,
  lensBank: "federation",
  selectedNodeToken: null,
  selectedEdgeId: null,
  highlightedReasonId: null,
  highlightedNodeIds: [],
  highlightedEdgeIds: [],
  drawerAccountToken: null,
  timeScrubRatio: 1.0,
  groundTruthVisible: false,
  sseConnected: false,
  liveNewRingsCount: 0,
  login: (user) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("fraudmesh_session", JSON.stringify(user));
    }
    set({ session: user, role: user.role, isAuthenticated: true });
  },
  logout: () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("fraudmesh_session");
    }
    set({ session: DEFAULT_SESSION, role: "analyst", isAuthenticated: false });
  },
  setRole: (role) =>
    set((s) => {
      const nextSession = { ...s.session, role };
      if (typeof window !== "undefined" && s.isAuthenticated) {
        window.localStorage.setItem("fraudmesh_session", JSON.stringify(nextSession));
      }
      return { role, session: nextSession };
    }),
  setLensBank: (lensBank) => set({ lensBank }),
  selectNode: (token, openDrawer = true) =>
    set({
      selectedNodeToken: token,
      drawerAccountToken: openDrawer ? token : null,
      selectedEdgeId: null,
    }),
  selectEdge: (edgeId) =>
    set({
      selectedEdgeId: edgeId,
      selectedNodeToken: null,
    }),
  highlightReason: (reasonId, nodeIds = [], edgeIds = []) =>
    set({
      highlightedReasonId: reasonId,
      highlightedNodeIds: nodeIds,
      highlightedEdgeIds: edgeIds,
      selectedEdgeId: edgeIds[0] ?? null,
    }),
  closeDrawer: () => set({ drawerAccountToken: null }),
  setTimeScrubRatio: (timeScrubRatio) => set({ timeScrubRatio }),
  toggleGroundTruth: () => set((s) => ({ groundTruthVisible: !s.groundTruthVisible })),
  setSseConnected: (sseConnected) => set({ sseConnected }),
  incrementLiveRings: () => set((s) => ({ liveNewRingsCount: s.liveNewRingsCount + 1 })),
  resetLiveRings: () => set({ liveNewRingsCount: 0 }),
  clearSelections: () =>
    set({
      selectedNodeToken: null,
      selectedEdgeId: null,
      highlightedReasonId: null,
      highlightedNodeIds: [],
      highlightedEdgeIds: [],
      drawerAccountToken: null,
    }),
}));
