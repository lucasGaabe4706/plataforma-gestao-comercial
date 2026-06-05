/**
 * Diagnóstico e correção do .env de produção
 * Configure as variáveis abaixo com os dados do seu ambiente.
 */
import { NodeSSH } from "node-ssh";

const SSH_HOST     = process.env.SSH_HOST     || "YOUR_SERVER_IP";
const SSH_USER     = process.env.SSH_USER     || "root";
const SSH_PASSWORD = process.env.SSH_PASSWORD || "YOUR_SSH_PASSWORD";
const REMOTE_DIR   = "/var/www/hub-de-vendas";
const PM2_APP      = "hub-de-vendas";

function log(msg) { console.log(`\n► ${msg}`); }
function ok(msg)  { console.log(`  ✓ ${msg}`); }

const ssh = new NodeSSH();
await ssh.connect({ host: SSH_HOST, username: SSH_USER, password: SSH_PASSWORD });
ok("Conectado");

// 1. Mostrar .env atual
log("Conteúdo atual do .env em produção:");
const envContent = await ssh.execCommand(`cat ${REMOTE_DIR}/backend/.env`);
console.log(envContent.stdout || "(vazio)");
if (envContent.stderr) console.log("STDERR:", envContent.stderr);

// 2. Mostrar PM2 status
log("Status PM2:");
const pm2Status = await ssh.execCommand(`pm2 list`);
console.log(pm2Status.stdout);

// 3. Mostrar PM2 env (cwd e variáveis)
log("Detalhes do processo PM2:");
const pm2Info = await ssh.execCommand(`pm2 info ${PM2_APP} 2>/dev/null || pm2 describe ${PM2_APP}`);
console.log(pm2Info.stdout);

// 4. Verificar conexão MySQL
const DB_PASSWORD = process.env.DB_PASSWORD || "YOUR_DB_PASSWORD";
log("Testando conexão MySQL:");
const mysqlTest = await ssh.execCommand(
  `mysql -u root -p${DB_PASSWORD} hub_vendas -e "SELECT COUNT(*) as total FROM users" 2>&1`
);
console.log(mysqlTest.stdout || mysqlTest.stderr);

// 5. Escrever .env correto se necessário
log("Sobrescrevendo .env com valores corretos...");
await ssh.execCommand(`cat > ${REMOTE_DIR}/backend/.env << 'ENVEOF'
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=${DB_PASSWORD}
DB_NAME=hub_vendas
DB_PORT=3306
ENVEOF`);
ok(".env escrito");

// 6. Verificar o que foi escrito
const envVerify = await ssh.execCommand(`cat ${REMOTE_DIR}/backend/.env`);
console.log("  Conteúdo novo:", envVerify.stdout);

// 7. Reiniciar PM2 com cwd correto
log("Parando processo PM2 atual...");
await ssh.execCommand(`pm2 stop ${PM2_APP} 2>/dev/null; pm2 delete ${PM2_APP} 2>/dev/null`);

log(`Iniciando PM2 com cwd correto (${REMOTE_DIR}/backend)...`);
const start = await ssh.execCommand(
  `cd ${REMOTE_DIR}/backend && pm2 start server.js --name ${PM2_APP} && pm2 save`
);
console.log(start.stdout);
if (start.stderr) console.log("STDERR:", start.stderr);

// 8. Aguardar 3 segundos e checar logs
log("Aguardando inicialização...");
await new Promise(r => setTimeout(r, 3000));

const logs = await ssh.execCommand(`pm2 logs ${PM2_APP} --lines 20 --nostream 2>/dev/null`);
console.log(logs.stdout || logs.stderr);

ssh.dispose();
log("Concluído.");
