import { existsSync, readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dir = dirname(fileURLToPath(import.meta.url));
const CACHE_FILE = join(__dir, "../uploads/cotacao-cache.json");

// Taxas fixas de último recurso (atualize manualmente se necessário)
const FALLBACK_RATES = { USD: 5.80, HKD: 0.74, CNY: 0.80 };

// Carrega cache persistido em disco (sobrevive a restarts)
let _cache = {};
try {
  if (existsSync(CACHE_FILE)) {
    _cache = JSON.parse(readFileSync(CACHE_FILE, "utf8"));
  }
} catch {
  _cache = {};
}

const _inflight = {}; // evita chamadas paralelas para a mesma moeda

function persistir() {
  try { writeFileSync(CACHE_FILE, JSON.stringify(_cache, null, 2)); } catch {}
}

// Fonte 1: AwesomeAPI
async function viaAwesomeAPI(moeda) {
  const res = await fetch(
    `https://economia.awesomeapi.com.br/json/last/${moeda}-BRL`,
    { signal: AbortSignal.timeout(6000) }
  );
  if (!res.ok) throw new Error(`AwesomeAPI ${res.status}`);
  const json = await res.json();
  const bid = parseFloat(json[`${moeda}BRL`]?.bid ?? "0");
  if (!bid || bid <= 0) throw new Error("AwesomeAPI: taxa inválida");
  return bid;
}

// Fonte 2: currency-api via jsDelivr CDN (GitHub-backed, sem rate limit)
async function viaJsDelivr(moeda) {
  const code = moeda.toLowerCase();
  const res = await fetch(
    `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${code}.json`,
    { signal: AbortSignal.timeout(6000) }
  );
  if (!res.ok) throw new Error(`jsDelivr ${res.status}`);
  const json = await res.json();
  const rate = json[code]?.brl;
  if (!rate || rate <= 0) throw new Error("jsDelivr: taxa inválida");
  return rate;
}

async function fetchUmaMoeda(moeda) {
  const hoje = new Date().toISOString().split("T")[0];

  // 1. Cache de hoje em memória/disco
  if (_cache[moeda]?.data === hoje) return _cache[moeda].cotacao;

  // 2. Inflight — aguarda promise já em andamento
  if (_inflight[moeda]) return _inflight[moeda];

  _inflight[moeda] = (async () => {
    // Tenta fonte principal, depois backup, depois cache desatualizado, depois taxa fixa
    const fontes = [
      () => viaAwesomeAPI(moeda),
      () => viaJsDelivr(moeda),
    ];

    for (const fonte of fontes) {
      try {
        const bid = await fonte();
        _cache[moeda] = { cotacao: bid, data: hoje };
        persistir();
        return bid;
      } catch (err) {
        console.warn(`⚠️  Cotação ${moeda} — fonte falhou: ${err.message}`);
      }
    }

    // Cache desatualizado (qualquer dia anterior)
    if (_cache[moeda]?.cotacao > 0) {
      console.warn(`⚠️  Cotação ${moeda} — usando cache de ${_cache[moeda].data}`);
      return _cache[moeda].cotacao;
    }

    // Taxa fixa como último recurso
    const fallback = FALLBACK_RATES[moeda];
    if (fallback) {
      console.warn(`⚠️  Cotação ${moeda} — usando taxa fixa de fallback: ${fallback}`);
      return fallback;
    }

    throw new Error(`Não foi possível obter cotação para ${moeda}`);
  })().finally(() => {
    delete _inflight[moeda];
  });

  return _inflight[moeda];
}

export async function getCotacoesHoje(moedas = ["USD"]) {
  const cotacoes = await Promise.all(moedas.map(fetchUmaMoeda));
  return Object.fromEntries(moedas.map((m, i) => [m, cotacoes[i]]));
}

export async function getCotacaoUSDHoje() {
  const cotacao = await fetchUmaMoeda("USD");
  return { cotacao, data: new Date().toISOString().split("T")[0] };
}
