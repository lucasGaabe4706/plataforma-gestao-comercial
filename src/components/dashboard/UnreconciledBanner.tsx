import { AlertTriangle } from "lucide-react";

export const UnreconciledBanner = () => (
  <div className="w-full bg-warning/15 border-b border-warning/30">
    <div className="container mx-auto flex items-center gap-2.5 px-6 py-2.5">
      <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
      <p className="text-sm font-medium text-warning">
        Valores ainda não conciliados. Não tomar decisão com base nesse dashboard.
      </p>
    </div>
  </div>
);
