import type { TenderPhase } from "@/lib/calc/tenderRounds";

const LABEL: Record<TenderPhase, string> = {
  active: "En curso",
  closed: "Cerrada",
  cancelled: "Cancelada",
};

const TONE: Record<TenderPhase, string> = {
  active: "bg-success-subtle text-success",
  closed: "bg-surface-tint text-fg",
  cancelled: "bg-danger-subtle text-danger",
};

const SIZE = {
  sm: "px-3 py-1 text-xs",
  md: "px-3.5 py-1.5 text-sm",
} as const;

export function PhaseBadge({ phase, size = "sm" }: { phase: TenderPhase; size?: keyof typeof SIZE }) {
  return (
    <span className={`inline-flex items-center rounded-full font-semibold ${TONE[phase]} ${SIZE[size]}`}>
      {LABEL[phase]}
    </span>
  );
}

// "Ronda 2 de 4" while active; the phase otherwise.
export function roundLabel(currentRound: number | null, roundCount: number): string {
  return currentRound ? `Ronda ${currentRound} de ${roundCount}` : "";
}
