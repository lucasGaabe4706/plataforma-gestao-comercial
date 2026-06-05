/**
 * run-migrations.mjs
 * Executa todos os arquivos .sql da pasta migrations/ em ordem alfabética.
 * Uso: node backend/run-migrations.mjs
 */

import mysql from "mysql2/promise";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const envPath = path.join(path.dirname(fileURLToPath(import.meta.url)), ".env");
dotenv.config({ path: envPath });

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(__dirname, "migrations");

const conn = await mysql.createConnection({
  host: process.env.DB_HOST ?? "localhost",
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME,
  port: Number(process.env.DB_PORT ?? 3306),
  multipleStatements: true,
});

// Tabela de controle de migrations
await conn.execute(`
  CREATE TABLE IF NOT EXISTS _migrations (
    name VARCHAR(255) PRIMARY KEY,
    executado_em DATETIME NOT NULL DEFAULT NOW()
  )
`);

const [rows] = await conn.execute("SELECT name FROM _migrations");
const executadas = new Set(rows.map((r) => r.name));

const arquivos = fs.readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

let ok = 0, skip = 0, err = 0;

for (const arquivo of arquivos) {
  if (executadas.has(arquivo)) {
    console.log(`  ⏭  ${arquivo} (já executada)`);
    skip++;
    continue;
  }

  const sql = fs.readFileSync(path.join(migrationsDir, arquivo), "utf8");
  try {
    await conn.query(sql);
    await conn.execute("INSERT INTO _migrations (name) VALUES (?)", [arquivo]);
    console.log(`  ✅ ${arquivo}`);
    ok++;
  } catch (e) {
    console.error(`  ❌ ${arquivo}: ${e.message}`);
    err++;
  }
}

console.log(`\nTotal: ${ok} executadas, ${skip} ignoradas, ${err} com erro.`);
await conn.end();
