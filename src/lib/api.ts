// src/lib/api.ts
import { toast } from "@/hooks/use-toast";

// 🔹 URL base definida automaticamente via .env ou .env.production
const API_URL = import.meta.env.VITE_API_URL;

// 🔹 Função genérica de tratamento de resposta
async function handleResponse(res: Response) {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Erro ${res.status}`);
  }
  return res.json();
}

/* ============================================================
   📦 MÉTODOS HTTP PADRÕES
   Usados para JSON (GET, POST, PUT, DELETE)
============================================================ */
export async function apiGet(endpoint: string) {
  try {
    const res = await fetch(`${API_URL}${endpoint}`);
    return await handleResponse(res);
  } catch (error: any) {
    toast({
      title: "Erro de conexão",
      description: error.message || "Falha ao buscar dados do servidor.",
      variant: "destructive",
    });
    throw error;
  }
}

export async function apiPost(endpoint: string, body: any) {
  try {
    const res = await fetch(`${API_URL}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return await handleResponse(res);
  } catch (error: any) {
    toast({
      title: "Erro ao salvar",
      description: error.message || "Falha ao enviar dados.",
      variant: "destructive",
    });
    throw error;
  }
}

export async function apiPut(endpoint: string, body: any) {
  try {
    const res = await fetch(`${API_URL}${endpoint}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return await handleResponse(res);
  } catch (error: any) {
    toast({
      title: "Erro ao atualizar",
      description: error.message || "Falha ao atualizar dados.",
      variant: "destructive",
    });
    throw error;
  }
}

export async function apiDelete(endpoint: string) {
  try {
    const res = await fetch(`${API_URL}${endpoint}`, { method: "DELETE" });
    return await handleResponse(res);
  } catch (error: any) {
    toast({
      title: "Erro ao excluir",
      description: error.message || "Falha ao excluir item.",
      variant: "destructive",
    });
    throw error;
  }
}

/* ============================================================
   🖼️ UPLOADS (FormData)
   Usado para imagens, arquivos, etc.
============================================================ */
export async function apiUpload(endpoint: string, formData: FormData) {
  try {
    const res = await fetch(`${API_URL}${endpoint}`, {
      method: "POST",
      body: formData, // 🚫 sem Content-Type aqui! o browser define automaticamente
    });
    return await handleResponse(res);
  } catch (error: any) {
    toast({
      title: "Erro no upload",
      description: error.message || "Não foi possível enviar o arquivo.",
      variant: "destructive",
    });
    throw error;
  }
}
