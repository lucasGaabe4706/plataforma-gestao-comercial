import dotenv from "dotenv";
import mysql from "mysql2";

// Carrega as variáveis do .env
dotenv.config();

console.log("PORT =", process.env.PORT);
console.log("DB_HOST =", process.env.DB_HOST);
console.log("DB_USER =", process.env.DB_USER);
console.log("DB_NAME =", process.env.DB_NAME);

// Teste de conexão com MySQL
const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

db.getConnection((err, conn) => {
  if (err) {
    console.error("❌ Erro ao conectar ao MySQL:", err.message);
  } else {
    console.log("✅ Conexão com MySQL OK!");
    conn.release();
  }
});
