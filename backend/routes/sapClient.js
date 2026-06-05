/**
 * services/sapClient.js
 * ------------------------------------------------------------
 * Cliente reutilizável do SAP Service Layer:
 * - Login + sessão (cookie B1SESSION/ROUTEID)
 * - Renovação automática em 401
 * - sapRequest(pathWithQuery, { method, jsonBody, retryOn401 })
 *
 * FIXES:
 * - Não mascara erro de rede/TLS (mostra cause real)
 * - Cookie parsing robusto (não quebra em "Expires=Wed, ...")
 * - TLS inseguro opcional para HML/teste:
 *     SAP_SL_INSECURE_TLS=true
 */

import { Agent } from "undici";

const SAP_BASE_URL = process.env.SAP_SL_BASE_URL;
const SAP_COMPANY_DB = process.env.SAP_COMPANY_DB;
const SAP_USERNAME = process.env.SAP_USERNAME;
const SAP_PASSWORD = process.env.SAP_PASSWORD;

function assertEnv() {
  const missing = [];
  if (!SAP_BASE_URL) missing.push("SAP_SL_BASE_URL");
  if (!SAP_COMPANY_DB) missing.push("SAP_COMPANY_DB");
  if (!SAP_USERNAME) missing.push("SAP_USERNAME");
  if (!SAP_PASSWORD) missing.push("SAP_PASSWORD");

  if (missing.length) {
    const err = new Error(`Variáveis de ambiente ausentes: ${missing.join(", ")}`);
    err.statusCode = 500;
    throw err;
  }
}

const sapSession = {
  cookie: null,
  expiresAt: 0,
  sessionTimeoutMinutes: 25,
};

function sapUrl(path) {
  const base = SAP_BASE_URL.replace(/\/+$/, "");
  const p = String(path || "");
  const normalized = p.startsWith("/") ? p : `/${p}`;
  return `${base}${normalized}`;
}

function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Extrai B1SESSION e ROUTEID de Set-Cookie sem quebrar por vírgulas no Expires.
 * - Em Node/undici, às vezes existe headers.getSetCookie() (melhor caminho)
 * - Fallback: regex no header "set-cookie" concatenado
 */
function extractSapCookie(headers) {
  // Melhor caminho (quando disponível)
  if (typeof headers.getSetCookie === "function") {
    const arr = headers.getSetCookie(); // array de strings
    const b1 = arr.find((s) => /^B1SESSION=/i.test(s))?.split(";")[0] || "";
    const route = arr.find((s) => /^ROUTEID=/i.test(s))?.split(";")[0] || "";
    const cookie = [b1, route].filter(Boolean).join("; ");
    return cookie || null;
  }

  // Fallback (pior caso): header único
  const sc = headers.get("set-cookie");
  if (!sc) return null;

  // Pega apenas os pares "B1SESSION=..." e "ROUTEID=..." mesmo se estiver tudo junto
  const b1 = /B1SESSION=[^;,\s]+/i.exec(sc)?.[0] || "";
  const route = /ROUTEID=[^;,\s]+/i.exec(sc)?.[0] || "";

  const cookie = [b1, route].filter(Boolean).join("; ");
  return cookie || null;
}

const insecureTLS =
  String(process.env.SAP_SL_INSECURE_TLS || "").toLowerCase() === "true";

// Dispatcher do undici para controlar TLS (resolve “Postman funciona / Node falha”)
const dispatcher = insecureTLS
  ? new Agent({ connect: { rejectUnauthorized: false } })
  : undefined;

async function sapLogin() {
  assertEnv();

  const url = sapUrl("/Login");
  const body = {
    CompanyDB: SAP_COMPANY_DB,
    UserName: SAP_USERNAME,
    Password: SAP_PASSWORD,
  };

  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      ...(dispatcher ? { dispatcher } : {}),
    });
  } catch (cause) {
    // Aqui caem: TLS/cert, DNS, ECONNREFUSED, timeout etc
    const rootCause = cause?.cause || cause;
    const err = new Error(
      `Erro de rede/TLS ao logar no SAP Service Layer: ${cause?.message || String(cause)}`
    );
    err.statusCode = 500;
    err.cause = cause;
    err.details = { cause: cause?.message, rootCause: rootCause?.message, code: rootCause?.code };
    throw err;
  }

  const raw = await res.text().catch(() => "");
  const json = raw ? safeJsonParse(raw) : null;

  if (!res.ok) {
    const sapMsg =
      json?.error?.message?.value ||
      json?.error?.message ||
      raw ||
      `HTTP ${res.status}`;

    const err = new Error(`Falha ao logar no SAP Service Layer: ${sapMsg}`);
    err.statusCode = res.status;
    err.details = json || raw;
    throw err;
  }

  const cookie = extractSapCookie(res.headers);

  if (!cookie) {
    const err = new Error(
      "SAP Service Layer não retornou cookie de sessão válido (B1SESSION/ROUTEID)."
    );
    err.statusCode = 500;
    err.details = { setCookie: res.headers.get("set-cookie") || "" };
    throw err;
  }

  sapSession.cookie = cookie;

  const timeoutMin = Number(json?.SessionTimeout || 30);
  sapSession.sessionTimeoutMinutes = Number.isFinite(timeoutMin) ? timeoutMin : 30;
  sapSession.expiresAt =
    Date.now() + (sapSession.sessionTimeoutMinutes - 2) * 60 * 1000;

  return { ok: true };
}

async function ensureSapSession() {
  assertEnv();
  const valid = sapSession.cookie && Date.now() < sapSession.expiresAt;
  if (valid) return;
  await sapLogin();
}

export async function sapRequest(
  pathWithQuery,
  { method = "GET", jsonBody = null, retryOn401 = true } = {}
) {
  await ensureSapSession();

  const url = sapUrl(pathWithQuery);

  const headers = {
    "Content-Type": "application/json",
    Cookie: sapSession.cookie,
  };

  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: jsonBody ? JSON.stringify(jsonBody) : undefined,
      ...(dispatcher ? { dispatcher } : {}),
    });
  } catch (cause) {
    const rootCause = cause?.cause || cause;
    const err = new Error(
      `Erro de rede/TLS ao consultar SAP Service Layer: ${cause?.message || String(cause)}`
    );
    err.statusCode = 500;
    err.cause = cause;
    err.url = url;
    err.details = { cause: cause?.message, rootCause: rootCause?.message, code: rootCause?.code, url };
    throw err;
  }

  if (res.status === 401 && retryOn401) {
    await sapLogin();
    return sapRequest(pathWithQuery, { method, jsonBody, retryOn401: false });
  }

  const raw = await res.text().catch(() => "");
  const json = raw ? safeJsonParse(raw) : null;

  if (res.ok) return json ?? raw ?? null;

  // Erro real do SAP (quando veio JSON), senão raw
  let sapMsg = raw;

if (json?.error) {
  sapMsg =
    json.error.message?.value ||
    JSON.stringify(json.error, null, 2);
}

  const err = new Error(`SAP SL HTTP ${res.status}: ${sapMsg}`);
err.statusCode = res.status;
err.details = json || raw;
err.url = url;
throw err;
}

export async function sapGet(pathWithQuery) {
  return sapRequest(pathWithQuery, { method: "GET" });
}