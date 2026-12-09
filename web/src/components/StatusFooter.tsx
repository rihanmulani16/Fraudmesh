import React from "react";
import { useQuery } from "@tanstack/react-query";
import { API_BASE_URL } from "../api/client";
import type { components } from "../types/api.generated";

type HealthResponse = components["schemas"]["HealthResponse"];

export const StatusFooter: React.FC = () => {
  const { data } = useQuery<HealthResponse>({
    queryKey: ["api-health"],
    staleTime: 30_000,
    queryFn: async () => (await fetch(`${API_BASE_URL}/api/health`)).json(),
  });

  return (
    <footer className="border-t border-rule bg-surface px-6 py-3 text-[12px] text-ink-soft">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
        <span>
          FraudMesh Digital Twin · Public-derived &amp; synthetic simulation data · Human analyst always decides (no auto-blocking).
        </span>
        {data && (
          <span className="tabular-nums font-mono text-[11px]">
            API {data.status.toUpperCase()} · {data.db_backend} · {data.loaded_rings} rings · {data.loaded_cases} RAG cases · LLM:{" "}
            {data.llm_provider}
          </span>
        )}
      </div>
    </footer>
  );
};
