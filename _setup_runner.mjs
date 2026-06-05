// Instala o GitHub Actions self-hosted runner no VPS via SSH
// Uso: node _setup_runner.mjs <REGISTRATION_TOKEN>
import { Client } from "./node_modules/ssh2/lib/index.js";

const TOKEN = process.argv[2];
if (!TOKEN) {
  console.error("Uso: node _setup_runner.mjs <REGISTRATION_TOKEN>");
  console.error("Token em: https://github.com/YOUR_ORG/hub-de-vendas/settings/actions/runners/new?arch=x64&os=linux");
  process.exit(1);
}

const RUNNER_VERSION = "2.322.0";
const REPO_URL = "https://github.com/YOUR_ORG/hub-de-vendas";
const RUNNER_DIR = "/opt/actions-runner";

const script = `
set -e

mkdir -p ${RUNNER_DIR}
cd ${RUNNER_DIR}

if [ ! -f "run.sh" ]; then
  echo "→ Baixando runner v${RUNNER_VERSION}..."
  curl -fsSL -o runner.tar.gz https://github.com/actions/runner/releases/download/v${RUNNER_VERSION}/actions-runner-linux-x64-${RUNNER_VERSION}.tar.gz
  tar xzf runner.tar.gz
  rm runner.tar.gz
fi

echo "→ Configurando runner..."
RUNNER_ALLOW_RUNASROOT=1 ./config.sh --url ${REPO_URL} --token ${TOKEN} --name vps-hub-de-vendas --unattended --replace

echo "→ Instalando serviço systemd..."
RUNNER_ALLOW_RUNASROOT=1 ./svc.sh install root
./svc.sh start

echo ""
echo "✓ Runner instalado"
./svc.sh status
`;

const conn = new Client();
conn.on("ready", () => {
  conn.exec(`bash -e -c '${script.replace(/'/g, "'\\''")}'`, (err, stream) => {
    if (err) { console.error(err); conn.end(); return; }
    stream
      .on("close", (code) => { console.log(`\nExitCode: ${code}`); conn.end(); })
      .on("data", (d) => process.stdout.write(d))
      .stderr.on("data", (d) => process.stderr.write(d));
  });
}).connect({
  host: process.env.SSH_HOST || "YOUR_SERVER_IP",
  port: 22,
  username: process.env.SSH_USER || "root",
  password: process.env.SSH_PASSWORD || "YOUR_SSH_PASSWORD",
  readyTimeout: 10000,
});
