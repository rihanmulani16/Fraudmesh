import createClient from "openapi-fetch";
import type { paths } from "../types/api.generated";
import { useConsoleStore } from "../store/useConsoleStore";

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

export const api = createClient<paths>({
  baseUrl: API_BASE_URL,
});

export function roleHeaders(overrideRole?: string): Record<string, string> {
  const { role, session } = useConsoleStore.getState();
  return {
    "X-FraudMesh-Role": overrideRole || role,
    "X-Evaluator-Token": session.evaluatorToken || "dev-evaluator-key",
  };
}
