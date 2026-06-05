/**
 * db.js
 * ------------------------------------------------------------
 * Conexão com MySQL.
 *
 * Este arquivo exporta duas formas de uso:
 *
 * 1) db
 *    - compatível com callback
 *    - usado pelo código legado
 *
 * 2) dbPromise
 *    - compatível com async/await
 *    - usado pelo código novo
 */

import mysql from "mysql2";
import dotenv from "dotenv";

dotenv.config();

function getEnv(name, fallback = undefined) {
  const value = process.env[name];
  if (value === undefined || value === null || value === "") {
    return fallback;
  }
  return value;
}

const DB_HOST = getEnv("DB_HOST", "localhost");
const DB_USER = getEnv("DB_USER", "root");
const DB_PASSWORD = process.env.DB_PASSWORD ?? "";
const DB_NAME = getEnv("DB_NAME");
const DB_PORT = Number(getEnv("DB_PORT", "3306"));

if (!DB_NAME) {
  console.error("❌ Variável DB_NAME não foi definida no .env do backend.");
  console.error("   Exemplo DEV: DB_NAME=hub_vendas");
  process.exit(1);
}

const db = mysql.createPool({
  host: DB_HOST,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  port: DB_PORT,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  multipleStatements: true,
  charset: "utf8mb4",
});

const dbPromise = db.promise();

db.getConnection((err, connection) => {
  if (err) {
    console.error("❌ Erro ao conectar ao MySQL:");
    console.error(`   Host: ${DB_HOST}:${DB_PORT}`);
    console.error(`   User: ${DB_USER}`);
    console.error(`   DB:   ${DB_NAME}`);
    console.error(`   Msg:  ${err.message}`);
  } else {
    console.log(`✅ Conectado ao MySQL (${DB_HOST}:${DB_PORT}) DB=${DB_NAME}`);
    connection.release();
  }
});

export { dbPromise };
export default db;