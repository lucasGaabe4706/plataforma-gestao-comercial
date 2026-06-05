import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center">
        <h1 className="mb-4 text-6xl font-bold text-foreground">404</h1>
        <p className="mb-6 text-xl text-muted-foreground">Oops! Página não encontrada</p>
        <a 
          href="/" 
          className="inline-flex h-10 items-center rounded-md bg-primary px-8 py-2 text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          Voltar ao Início
        </a>
      </div>
    </div>
  );
};

export default NotFound;
