import React from "react";

interface State {
  hasError: boolean;
  reloading: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, reloading: false };

  static getDerivedStateFromError(): State {
    return { hasError: true, reloading: false };
  }

  componentDidCatch(error: Error) {
    const isTranslationCrash =
      error?.message?.includes("removeChild") ||
      error?.message?.includes("insertBefore") ||
      error?.message?.includes("not a child");

    if (isTranslationCrash) {
      const lastReload = Number(sessionStorage.getItem("_gt_crash") ?? "0");
      const now = Date.now();
      if (now - lastReload > 4000) {
        sessionStorage.setItem("_gt_crash", String(now));
        this.setState({ reloading: true });
        setTimeout(() => window.location.reload(), 400);
        return;
      }
    }

    console.error("Uncaught error:", error);
  }

  render() {
    if (this.state.reloading) {
      return (
        <div className="flex items-center justify-center min-h-screen bg-background">
          <p className="text-sm text-muted-foreground">Recarregando...</p>
        </div>
      );
    }

    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen gap-4 p-8 bg-background">
          <p className="text-lg font-semibold">Algo deu errado</p>
          <p className="text-sm text-muted-foreground text-center max-w-sm">
            A tradução automática da página pode ter causado este erro.
            Desative o tradutor ou recarregue a página.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium"
          >
            Recarregar
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
