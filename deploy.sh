#!/bin/bash
set -e
cd /var/www/hub-de-vendas
echo '→ Atualizando código...'
git fetch origin main
git reset --hard origin/main
git clean -fd --exclude=backend/.env --exclude=backend/uploads
echo '→ Instalando dependências...'
npm install --omit=dev
echo '→ Rodando migrations pendentes...'
node backend/migrate.js
echo '→ Reiniciando backend...'
pm2 restart hub-de-vendas
echo '✓ Deploy concluído.'
