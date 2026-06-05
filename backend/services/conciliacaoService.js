import { existsSync, readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dir = dirname(fileURLToPath(import.meta.url));
const FILE = join(__dir, "../uploads/conciliacao.json");

let _conciliado = false;

try {
  if (existsSync(FILE)) {
    _conciliado = JSON.parse(readFileSync(FILE, "utf8")).conciliado ?? false;
  }
} catch {
  _conciliado = false;
}

export function getConciliado() {
  return _conciliado;
}

export function setConciliado(value) {
  _conciliado = Boolean(value);
  try {
    writeFileSync(FILE, JSON.stringify({ conciliado: _conciliado }));
  } catch {}
}
