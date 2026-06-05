import { sapRequest } from '/var/www/hub-de-vendas/backend/routes/sapClient.js';

async function run() {
  // Conta clientes no novo ambiente
  try {
    const r = await sapRequest(`/BusinessPartners/$count?$filter=CardType eq 'cCustomer'`);
    console.log('Total clientes produção:', r);
  } catch (e) { console.log('Erro count:', e.message); }

  // Busca POSTO CURADAO
  try {
    const r = await sapRequest(`/BusinessPartners?$filter=CardCode eq 'C00000248'&$select=CardCode,CardName,Password,CardType&$top=1`);
    console.log('C00000248:', JSON.stringify(r?.value || []));
  } catch (e) { console.log('Erro C00000248:', e.message); }
}

run().catch(console.error);
