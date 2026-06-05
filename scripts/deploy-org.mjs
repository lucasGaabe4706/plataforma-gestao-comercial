/**
 * Deploy completo do módulo de Organização
 * 1. Exporta dados de dev (setores, cargos, permissões, id_cargo dos usuários)
 * 2. Conecta na VPS via SSH
 * 3. Roda a migration em produção
 * 4. Importa os dados de dev para prod
 * 5. Faz build do frontend
 * 6. Envia arquivos para a VPS
 * 7. Reinicia o PM2
 */

import mysql from "mysql2/promise";
import { NodeSSH } from "node-ssh";
import { execSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");

const SSH_HOST     = process.env.SSH_HOST     || "YOUR_SERVER_IP";
const SSH_USER     = process.env.SSH_USER     || "root";
const SSH_PASSWORD = process.env.SSH_PASSWORD || "YOUR_SSH_PASSWORD";
const REMOTE_DIR   = "/var/www/hub-de-vendas";
const PM2_APP      = "hub-de-vendas";
const MYSQL_PROD   = { user: "hub_app", password: process.env.DB_PASSWORD || "YOUR_DB_PASSWORD", database: "hub_vendas" };

// ─── helpers ──────────────────────────────────────────────────────────────────

function log(msg) { console.log(`\n► ${msg}`); }
function ok(msg)  { console.log(`  ✓ ${msg}`); }
function err(msg) { console.error(`  ✗ ${msg}`); }

async function remoteMySQL(ssh, sql) {
  const cmd = `mysql -u ${MYSQL_PROD.user} -p${MYSQL_PROD.password} ${MYSQL_PROD.database} -e "${sql.replace(/"/g, '\\"')}" 2>/dev/null`;
  const result = await ssh.execCommand(cmd);
  if (result.stderr && !result.stderr.includes("Warning")) throw new Error(result.stderr);
  return result.stdout;
}

// ─── 1. Exportar dados de dev ─────────────────────────────────────────────────

log("Exportando dados de organização do banco de desenvolvimento...");

const devDb = await mysql.createConnection({
  host: "localhost", user: "root", password: "", database: "hub_vendas", port: 3306,
});

const [setores]   = await devDb.query("SELECT id, nome, descricao FROM setores ORDER BY id");
const [cargos]    = await devDb.query("SELECT id, id_setor, nome, slug FROM cargos ORDER BY id");
const [cargoPerms] = await devDb.query("SELECT id_cargo, module_key, allowed, can_edit, can_approve FROM cargo_module_permissions ORDER BY id_cargo, module_key");
const [setorPerms] = await devDb.query("SELECT id_setor, module_key, allowed, can_edit, can_approve FROM setor_module_permissions ORDER BY id_setor, module_key");
const [userCargos] = await devDb.query("SELECT id_user, id_cargo FROM users WHERE id_cargo IS NOT NULL ORDER BY id_user");
const [userPerms]  = await devDb.query("SELECT id_user, module_key, allowed, can_edit, can_approve FROM user_module_permissions ORDER BY id_user, module_key");

await devDb.end();

ok(`${setores.length} setores, ${cargos.length} cargos`);
ok(`${cargoPerms.length} permissões de cargo, ${setorPerms.length} permissões de setor`);
ok(`${userCargos.length} usuários com cargo, ${userPerms.length} entradas de permissão de usuário`);

// ─── 2. Conectar SSH ──────────────────────────────────────────────────────────

log("Conectando ao servidor de produção...");
const ssh = new NodeSSH();
await ssh.connect({ host: SSH_HOST, username: SSH_USER, password: SSH_PASSWORD });
ok("Conexão SSH estabelecida");

// ─── 3. Rodar migration ───────────────────────────────────────────────────────

log("Rodando migration em produção...");

const migrationSQL = fs.readFileSync(
  path.join(ROOT, "backend/migrations/20260520_create_organizacao_setores_cargos.sql"),
  "utf-8"
);

// Executar statement por statement
const statements = migrationSQL
  .split(";")
  .map(s => s.trim())
  .filter(s => s && !s.startsWith("--"));

for (const stmt of statements) {
  const result = await ssh.execCommand(
    `mysql -u ${MYSQL_PROD.user} -p${MYSQL_PROD.password} ${MYSQL_PROD.database} -e "${stmt.replace(/"/g, '\\"').replace(/\n/g, " ")}" 2>&1`
  );
  const stderr = result.stderr ?? "";
  // Ignorar erros esperados (coluna/constraint já existe)
  const ignorar = ["Duplicate column", "Duplicate key", "already exists", "Warning"];
  if (stderr && !ignorar.some(s => stderr.includes(s))) {
    console.warn(`  ⚠ ${stderr.trim().split("\n")[0]}`);
  }
}
ok("Migration concluída");

// ─── 4. Importar dados para produção ─────────────────────────────────────────

log("Importando dados de organização para produção...");

// Limpa e re-insere setores
await remoteMySQL(ssh, "SET FOREIGN_KEY_CHECKS=0; TRUNCATE TABLE setor_module_permissions; TRUNCATE TABLE cargo_module_permissions; TRUNCATE TABLE cargos; TRUNCATE TABLE setores; SET FOREIGN_KEY_CHECKS=1;");

for (const s of setores) {
  const desc = s.descricao ? `'${s.descricao.replace(/'/g, "\\'")}'` : "NULL";
  await remoteMySQL(ssh, `INSERT INTO setores (id, nome, descricao) VALUES (${s.id}, '${s.nome.replace(/'/g, "\\'")}', ${desc})`);
}
ok(`${setores.length} setores importados`);

for (const c of cargos) {
  await remoteMySQL(ssh, `INSERT INTO cargos (id, id_setor, nome, slug) VALUES (${c.id}, ${c.id_setor}, '${c.nome.replace(/'/g, "\\'")}', '${c.slug}')`);
}
ok(`${cargos.length} cargos importados`);

for (const p of setorPerms) {
  await remoteMySQL(ssh, `INSERT INTO setor_module_permissions (id_setor, module_key, allowed, can_edit, can_approve) VALUES (${p.id_setor}, '${p.module_key}', ${p.allowed}, ${p.can_edit}, ${p.can_approve})`);
}
ok(`${setorPerms.length} permissões de setor importadas`);

for (const p of cargoPerms) {
  await remoteMySQL(ssh, `INSERT INTO cargo_module_permissions (id_cargo, module_key, allowed, can_edit, can_approve) VALUES (${p.id_cargo}, '${p.module_key}', ${p.allowed}, ${p.can_edit}, ${p.can_approve})`);
}
ok(`${cargoPerms.length} permissões de cargo importadas`);

// Atualiza id_cargo dos usuários
for (const u of userCargos) {
  await remoteMySQL(ssh, `UPDATE users SET id_cargo = ${u.id_cargo} WHERE id_user = ${u.id_user}`);
}
ok(`${userCargos.length} usuários com id_cargo atualizado`);

// Re-insere permissões de usuário
await remoteMySQL(ssh, "DELETE FROM user_module_permissions");
for (const p of userPerms) {
  await remoteMySQL(ssh, `INSERT INTO user_module_permissions (id_user, module_key, allowed, can_edit, can_approve) VALUES (${p.id_user}, '${p.module_key}', ${p.allowed}, ${p.can_edit}, ${p.can_approve})`);
}
ok(`${userPerms.length} permissões de usuário importadas`);

// ─── 5. Build do frontend ─────────────────────────────────────────────────────

log("Fazendo build do frontend...");
execSync("npm run build", { cwd: ROOT, stdio: "inherit" });
ok("Build concluído");

// ─── 6. Enviar arquivos ───────────────────────────────────────────────────────

log("Enviando arquivos para o servidor...");

await ssh.putDirectory(path.join(ROOT, "dist"), `${REMOTE_DIR}/dist`, {
  recursive: true,
  concurrency: 5,
  validate: () => true,
});
ok("Frontend (dist/) enviado");

await ssh.putDirectory(path.join(ROOT, "backend"), `${REMOTE_DIR}/backend`, {
  recursive: true,
  concurrency: 5,
  validate: (itemPath) => !itemPath.includes("node_modules") && !itemPath.includes("uploads") && !itemPath.endsWith(".env"),
});
ok("Backend enviado");

// ─── 7. Restart PM2 ──────────────────────────────────────────────────────────

log("Reiniciando aplicação...");
const restart = await ssh.execCommand(`pm2 restart ${PM2_APP} && pm2 save`);
if (restart.stderr && !restart.stderr.includes("saved")) {
  err(restart.stderr);
} else {
  ok(`PM2 '${PM2_APP}' reiniciado`);
}

ssh.dispose();

log("Deploy concluído com sucesso! 🚀");
