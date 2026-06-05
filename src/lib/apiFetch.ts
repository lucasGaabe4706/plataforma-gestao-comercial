// src/lib/apiFetch.ts

type ApiFetchOptions = RequestInit & {
  skipAuthLogout?: boolean;
  _isRetry?: boolean; // flag interna para evitar loop infinito
};

// Garante que só uma renovação acontece por vez, mesmo com requests paralelos
let refreshPromise: Promise<string | null> | null = null;

async function tentarRenovarToken(): Promise<string | null> {
  // Se já tem uma renovação em andamento, aguarda a mesma
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const token = localStorage.getItem("token");
    if (!token) return null;

    try {
      const base = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
      const res = await fetch(`${base}/api/auth/refresh`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) return null;

      const data = await res.json();
      if (data?.success && data?.token) {
        localStorage.setItem("token", data.token);
        return data.token;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

function forcarLogout() {
  localStorage.removeItem("token");
  localStorage.removeItem("usuario");
  window.location.href = "/";
}

export const apiFetch = async (url: string, options: ApiFetchOptions = {}) => {
  const token = localStorage.getItem("token");

  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
    ...(options.body instanceof FormData
      ? {}
      : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const base = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
  const path = url.startsWith("/") ? url : `/${url}`;
  const finalUrl = base ? `${base}${path}` : path;

  const res = await fetch(finalUrl, { ...options, headers });

  // Token expirado — tenta renovar uma vez e refaz a request
  if (res.status === 401 && !options.skipAuthLogout && !options._isRetry) {
    const novoToken = await tentarRenovarToken();

    if (novoToken) {
      // Refaz a request original com o novo token
      return apiFetch(url, { ...options, _isRetry: true });
    }

    // Refresh falhou — sessão realmente encerrada
    console.warn("🔐 Sessão expirada. Redirecionando para login.");
    forcarLogout();
    throw { status: 401, message: "Sessão expirada." };
  }

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw { status: res.status, ...errorData };
  }

  if (res.status === 204) return null;

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    const text = await res.text().catch(() => "");
    return text as any;
  }

  return res.json();
};

export default apiFetch;
