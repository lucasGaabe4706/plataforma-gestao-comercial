// Rodar: node migrations/cleanup_duplicatas_pontos.js
// Com credenciais de prod: DB_HOST=... DB_USER=... DB_PASSWORD=... DB_NAME=... node migrations/cleanup_duplicatas_pontos.js

import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const dotenv = require('dotenv');
dotenv.config();

const mysql = require('mysql2/promise');

const conn = await mysql.createConnection({
  host:     process.env.DB_HOST,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port:     process.env.DB_PORT || 3306,
});

console.log(`Conectado em ${process.env.DB_HOST}/${process.env.DB_NAME}`);

const [dupes] = await conn.query(`
  SELECT id_empreendimento, nome, COUNT(*) as total
  FROM empreendimento_pontos
  GROUP BY id_empreendimento, nome
  HAVING total > 1
  ORDER BY total DESC
`);

if (dupes.length === 0) {
  console.log('Nenhuma duplicata encontrada.');
  await conn.end();
  process.exit(0);
}

console.log(`\n${dupes.length} grupo(s) com duplicata:\n`);
console.table(dupes);

const [result] = await conn.query(`
  DELETE p1 FROM empreendimento_pontos p1
  INNER JOIN empreendimento_pontos p2
    ON  p1.id_empreendimento = p2.id_empreendimento
    AND p1.nome              = p2.nome
    AND p1.id                > p2.id
`);

console.log(`\n${result.affectedRows} registro(s) duplicado(s) removido(s).`);

await conn.end();
