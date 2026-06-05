/**
 * migrate.js
 * Roda automaticamente todas as migrations SQL pendentes em backend/migrations/.
 *
 * Uso:
 *   node backend/migrate.js
 *
 * O script:
 *  1. Garante que a tabela `schema_migrations` existe
 *  2. Lê todos os arquivos .sql de backend/migrations/ em ordem alfabética
 *  3. Compara com as migrations já registradas
 *  4. Executa as pendentes e registra cada uma
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: path.join(__dirname, ".env") });
const MIGRATIONS_DIR = path.join(__dirname, "migrations");

const connection = mysql.createConnection({
  host:     process.env.DB_HOST,
  port:     Number(process.env.DB_PORT ?? 3306),
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  multipleStatements: true,
});

function query(sql, params = []) {
  return new Promise((resolve, reject) => {
    connection.query(sql, params, (err, results) => {
      if (err) reject(err);
      else resolve(results);
    });
  });
}

async function run() {
  connection.connect();

  // 1. Garante a tabela de controle
  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   VARCHAR(255) NOT NULL PRIMARY KEY,
      applied_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 2. Lê migrations já aplicadas
  const applied = await query("SELECT filename FROM schema_migrations");
  const appliedSet = new Set(applied.map((r) => r.filename));

  // 3. Lê arquivos .sql em ordem
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const pending = files.filter((f) => !appliedSet.has(f));

  if (pending.length === 0) {
    console.log("✓ Nenhuma migration pendente.");
    connection.end();
    return;
  }

  console.log(`→ ${pending.length} migration(s) pendente(s):\n`);

  for (const filename of pending) {
    const filepath = path.join(MIGRATIONS_DIR, filename);
    const sql = fs.readFileSync(filepath, "utf8").trim();

    if (!sql) {
      console.log(`  [skip] ${filename} (arquivo vazio)`);
      continue;
    }

    process.stdout.write(`  [run]  ${filename} ... `);
    try {
      await query(sql);
      await query("INSERT INTO schema_migrations (filename) VALUES (?)", [filename]);
      console.log("OK");
    } catch (err) {
      console.log("ERRO");
      console.error(`\n  Falha em ${filename}:\n  ${err.message}\n`);
      console.error("  Migrations interrompidas. Corrija o erro e execute novamente.");
      connection.end();
      process.exit(1);
    }
  }

  console.log("\n✓ Todas as migrations aplicadas com sucesso.");
  connection.end();
}

run().catch((err) => {
  console.error("Erro fatal no migrate:", err.message);
  connection.end();
  process.exit(1);
});
