import { useEffect, useState } from "react";

type ContratoData = {
  id: number;
  empreendimento_nome: string;
  ponto_nome: string | null;
  cidade: string | null;
  uf: string | null;
  codigo_sap: string | null;
  razao_social: string | null;
  cpf_cnpj: string | null;
  endereco_responsavel: string | null;
  email_responsavel: string | null;
  testemunha: string | null;
  cpf_testemunha: string | null;
  email_testemunha: string | null;
  carregador_comprado: string | null;
  nome_ponto_reserva: string | null;
};

const HEADER = "/assets/contratos/Papel Timbrado_01_image2.png";
const WATERMARK = "/assets/contratos/Papel Timbrado_01_image1.png";
const FOOTER = "/assets/contratos/Papel Timbrado_01_image4.png";

const AR70 = {
  razao: "LS COMPANY LTDA.",
  cnpj: "00.000.000/0001-00",
  endereco: "Endereço da empresa, Cidade/UF – CEP 00000-000",
  responsavel: "Responsável Legal",
  email: "contato@lscompany.com.br",
};

function fmt(v: string | null | undefined, fallback = "_________________________") {
  return v?.trim() || fallback;
}

function dataExtenso(d = new Date()) {
  const meses = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  return `${d.getDate()} de ${meses[d.getMonth()]} de ${d.getFullYear()}`;
}

function Linha({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <td style={{ fontWeight: 600, paddingRight: 8, whiteSpace: "nowrap", verticalAlign: "top", width: "30%" }}>{label}</td>
      <td style={{ borderBottom: "1px solid #333" }}>{value}</td>
    </tr>
  );
}

function Clausula({ num, titulo, children }: { num: string; titulo: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <p style={{ fontWeight: 700, marginBottom: 4 }}>{num}. {titulo}</p>
      <div>{children}</div>
    </div>
  );
}

function SubClausula({ num, children }: { num: string; children: React.ReactNode }) {
  return <p style={{ marginBottom: 6, paddingLeft: 16 }}><strong>{num}</strong> {children}</p>;
}

// ─── Contrato DIA ──────────────────────────────────────────────────────────────

function ContratoDIA({ d }: { d: ContratoData }) {
  const nomePonto = fmt(d.nome_ponto_reserva || d.ponto_nome);
  const locPonto  = d.cidade ? `${d.cidade}${d.uf ? `/${d.uf}` : ""}` : fmt(null);
  const data      = dataExtenso();

  return (
    <>
      <h2 style={{ textAlign: "center", fontWeight: 700, fontSize: 13, marginBottom: 20, textTransform: "uppercase", letterSpacing: 0.5 }}>
        Contrato de Subconcessão de Espaços para Recarga de Veículos Eletrificados e Mídia Publicitária
      </h2>

      {/* Tabela identificação */}
      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 16, fontSize: 11 }}>
        <tbody>
          <tr>
            <td style={{ width: "50%", padding: "8px 12px", border: "1px solid #aaa", verticalAlign: "top" }}>
              <p style={{ fontWeight: 700, textTransform: "uppercase", marginBottom: 6 }}>Subcessionário</p>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  <Linha label="Razão social:" value={fmt(d.razao_social)} />
                  <Linha label="CNPJ:" value={fmt(d.cpf_cnpj)} />
                  <Linha label="Endereço resp. legal:" value={fmt(d.endereco_responsavel)} />
                </tbody>
              </table>
            </td>
            <td style={{ width: "50%", padding: "8px 12px", border: "1px solid #aaa", verticalAlign: "top" }}>
              <p style={{ fontWeight: 700, textTransform: "uppercase", marginBottom: 6 }}>Subcedente</p>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  <Linha label="Razão social:" value={AR70.razao} />
                  <Linha label="CNPJ:" value={AR70.cnpj} />
                  <Linha label="Endereço:" value={AR70.endereco} />
                  <Linha label="Resp. legal:" value={AR70.responsavel} />
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>

      <p style={{ marginBottom: 10 }}>
        <strong>CONSIDERANDO QUE:</strong> O SUBCEDENTE detém, por meio do Contrato de Cessão de Espaço Para Recarga de Veículos Elétricos e Mídia Publicitária firmado com a empresa DIA BRASIL SOCIEDADE LIMITADA EM RECUPERAÇÃO JUDICIAL, o direito de realizar a subconcessão dos espaços cedidos para Charger Point Operators (CPOs); A SUBCESSIONÁRIA possui interesse na utilização de tais espaços para a instalação de estações de recarga para veículos eletrificados e se compromete a utilizar os locais de acordo com os termos e condições deste contrato.
      </p>
      <p style={{ marginBottom: 16 }}>
        As partes acima qualificadas têm entre si, justo e contratado, firmar o presente <strong>CONTRATO DE SUBCONCESSÃO DE ESPAÇOS PARA RECARGA DE VEÍCULOS ELETRIFICADOS E MÍDIA PUBLICITÁRIA</strong> ("Contrato"), que se regerá pelas cláusulas e condições a seguir.
      </p>

      <p style={{ fontWeight: 700, marginBottom: 6 }}>ANEXOS</p>
      <p style={{ marginBottom: 12, paddingLeft: 16 }}>São parte integrante, inseparável e complementar deste Contrato os anexos abaixo relacionados:</p>
      <p style={{ paddingLeft: 16, marginBottom: 4 }}>ANEXO I – ESPAÇOS ALVO DO CONTRATO DE SUBCONCESSÃO</p>
      <p style={{ paddingLeft: 16, marginBottom: 16 }}>ANEXO II – TERMO DE ACEITE DE PROJETO</p>

      <Clausula num="1" titulo="OBJETO">
        <SubClausula num="1.1.">O presente contrato tem como objeto a subconcessão de espaços em estacionamentos localizados em empreendimentos comerciais da rede Dia, para exploração dos serviços de recarga para veículos eletrificados e mídia publicitária.</SubClausula>
        <SubClausula num="1.2.">Os Espaços Cedidos serão utilizados pelo SUBCESSIONÁRIO exclusivamente para fins de monetização por meio da oferta de recarga para veículos eletrificados e veiculação de mídia publicitária, sendo vedada a utilização do espaço para finalidades diversas das especificadas nesta cláusula.</SubClausula>
        <SubClausula num="1.3.">Este instrumento possui a natureza de contrato guarda-chuva, sendo que cada subconcessão de espaço será formalizada individualmente por meio do respectivo Termo de Aceite de Projeto.</SubClausula>
        <SubClausula num="1.4.">Cada Espaço Cedido ocupará o conjunto de 2 (duas) vagas de estacionamento, cujas especificações deverão ser descritas no Termo de Aceite de Projeto.</SubClausula>
        <SubClausula num="1.5.">O SUBCESSIONÁRIO deverá utilizar, obrigatoriamente, estações de recarga da marca LS Company como equipamento padrão do projeto.</SubClausula>
      </Clausula>

      <Clausula num="2" titulo="PREÇO E CONDIÇÃO DE PAGAMENTO">
        <SubClausula num="2.1.">A título de remuneração por cada Espaço Cedido (composto por duas vagas de estacionamento), o SUBCESSIONÁRIO pagará ao SUBCEDENTE, mensalmente, o valor de <strong>R$ 1.400,00 (um mil e quatrocentos reais)</strong>.</SubClausula>
        <SubClausula num="2.2.">Os valores devidos no âmbito desta cessão serão reajustados anualmente, com base na variação do índice (IPCA/IBGE). O reajuste será aplicado no mês correspondente à assinatura do contrato e considerando a variação acumulada do índice nos 12 meses anteriores, se positiva.</SubClausula>
        <SubClausula num="2.3.">O SUBCESSIONÁRIO fará jus ao período de carência de 30 (trinta) dias corridos, contados da assinatura do Termo de Aceite de Projeto, sendo esta aplicável exclusivamente ao valor mensal de R$ 1.400,00.</SubClausula>
        <SubClausula num="2.4.">O vencimento de todas as despesas do SUBCESSIONÁRIO se dará no dia 5 (cinco) do mês subsequente ao da competência apurada.</SubClausula>
        <SubClausula num="2.5.">Como garantia do cumprimento das obrigações estipuladas no presente contrato, o SUBCESSIONÁRIO efetuará depósito no valor correspondente a 2 (duas) vezes o valor da remuneração mensal, para cada Espaço Cedido, a título de caução, cujo pagamento deverá ser realizado no ato de assinatura de cada Termo de Aceite.</SubClausula>
        <SubClausula num="2.6.">Na hipótese de atraso por parte do SUBCESSIONÁRIO no pagamento dos valores decorrentes do presente contrato, incidirão sobre o valor em atraso: (i) correção monetária com base no IPCA/IBGE; (ii) juros moratórios de 1% ao mês, calculados pro rata die; e (iii) multa moratória de 2% sobre o valor em atraso.</SubClausula>
        <SubClausula num="2.7.">Caso a inadimplência do SUBCESSIONÁRIO persista por mais de 60 (sessenta) dias corridos, o presente contrato será rescindido automaticamente, sem necessidade de notificação ou aviso prévio.</SubClausula>
        <SubClausula num="2.8.">Por meio do presente contrato, a SUBCEDENTE concede à LS COMPANY, fornecedora das estações de recarga, o direito de realizar o bloqueio dos carregadores em operação nos Espaços Cedidos em caso de inadimplência de qualquer natureza.</SubClausula>
      </Clausula>

      <Clausula num="3" titulo="INSTALAÇÃO E MANUTENÇÃO DO ESPAÇO">
        <SubClausula num="3.1.">Os Espaços Cedidos serão mantidos pelo SUBCESSIONÁRIO, devidamente identificados como vaga para uso preferencial de veículos eletrificados, com pintura e sinalização em conformidade com o layout aprovado pelo SUBCEDENTE no Projeto de Instalação.</SubClausula>
        <SubClausula num="3.2.">O SUBCESSIONÁRIO terá o prazo de 15 (quinze) dias, contados da assinatura do presente contrato, para realizar a validação técnica dos Espaços Alvos escolhidos e entrar com o pedido de nova unidade consumidora junto às respectivas concessionárias de energia.</SubClausula>
        <SubClausula num="3.3.">No prazo de até 30 (trinta) dias da assinatura do presente contrato, o SUBCESSIONÁRIO deverá enviar ao SUBCEDENTE a relação dos equipamentos que serão utilizados na execução da obra e o cronograma de execução para validação, bem como os documentos técnicos aplicáveis, incluindo ART de execução, ART de projeto, projeto executivo e ficha de EPI.</SubClausula>
        <SubClausula num="3.4.">Todos os custos relacionados à instalação, manutenção, adequação e eventual remoção dos equipamentos serão integralmente arcados pelo SUBCESSIONÁRIO.</SubClausula>
        <SubClausula num="3.5.">Ao término do contrato, o SUBCESSIONÁRIO deverá restaurar os Espaços Cedidos ao estado em que os recebeu.</SubClausula>
      </Clausula>

      <Clausula num="4" titulo="DIREITOS E OBRIGAÇÕES DAS PARTES">
        <SubClausula num="4.1.">As estações de recarga são de responsabilidade do SUBCESSIONÁRIO, não podendo o SUBCEDENTE ou a equipe do empreendimento comercial da rede Dia operar sobre o citado equipamento, exceto em situações de iminente emergência.</SubClausula>
        <SubClausula num="4.2.">O SUBCESSIONÁRIO será o único e exclusivo responsável por qualquer dano ou reclamação decorrentes da utilização dos Espaços Cedidos e dos equipamentos instalados.</SubClausula>
        <SubClausula num="4.3.">Fica vedado ao SUBCESSIONÁRIO utilizar por qualquer meio os nomes e logomarcas da empresa DIA, sem a autorização prévia e expressa do SUBCEDENTE, sob pena de multa não compensatória no valor de R$ 25.000,00 (vinte e cinco mil reais), sem prejuízo de eventual indenização por perdas e danos.</SubClausula>
        <SubClausula num="4.4.">O SUBCESSIONÁRIO se obriga a manter em dia todas as licenças, permissões e autorizações necessárias para o seu regular funcionamento.</SubClausula>
      </Clausula>

      <Clausula num="5" titulo="PRAZO">
        <SubClausula num="5.1.">A presente subconcessão de vagas terá vigência determinada, podendo estar vinculada ao prazo de duração do Contrato de Locação do imóvel onde estiver localizado o respectivo Espaço Cedido. O prazo específico de vigência será indicado no Termo de Aceite de Projeto.</SubClausula>
        <SubClausula num="5.2.">O SUBCESSIONÁRIO declara ter plena ciência de que os imóveis nos quais os Espaços serão cedidos são ocupados pela rede DIA por meio de contratos de locação firmados com terceiros, os quais podem ser rescindidos a qualquer tempo, por iniciativa dos respectivos proprietários, caso em que não haverá qualquer direito do SUBCESSIONÁRIO a indenização, ressarcimento ou penalidade.</SubClausula>
      </Clausula>

      <Clausula num="6" titulo="SEGURO">
        <SubClausula num="6.1.">O SUBCESSIONÁRIO deverá contratar e manter, pelo prazo de vigência deste Contrato, apólice de seguro compreensivo empresarial, com cobertura compatível com os riscos inerentes à instalação, operação e manutenção da estação de recarga de veículos elétricos, com uma seguradora de primeira linha, tendo a própria CEDENTE (DIA) como beneficiária.</SubClausula>
      </Clausula>

      <Clausula num="7" titulo="RESCISÃO CONTRATUAL">
        <SubClausula num="7.1.">É expressamente vedada a rescisão, por qualquer das PARTES, nos primeiros 6 (seis) meses após a assinatura do Termo de Aceite de Projeto em relação ao Espaço Cedido, a menos que ocorra um evento de força maior ou caso fortuito ou justo motivo, sob pena de pagamento de multa de 3 (três) vezes o valor do Aluguel, por Espaço Cedido.</SubClausula>
        <SubClausula num="7.2.">Decorridos os primeiros 6 (seis) meses, qualquer das Partes poderá rescindir o presente Contrato, sem ônus de qualquer natureza, desde que comunique a sua intenção à outra Parte com antecedência mínima de 90 (noventa) dias.</SubClausula>
      </Clausula>

      <Clausula num="8" titulo="NÃO CONCORRÊNCIA">
        <SubClausula num="8.1.">Durante a vigência deste contrato, o SUBCESSIONÁRIO compromete-se a NÃO veicular, permitir ou autorizar, nos Espaços Cedidos, publicidade de empresas, produtos ou marcas que concorram diretamente ou indiretamente com as atividades comerciais do SUBCEDENTE ou da Rede DIA.</SubClausula>
        <SubClausula num="8.2.">O descumprimento das obrigações aqui previstas ensejará a aplicação de multa não compensatória no valor de R$ 100.000,00 (cem mil reais) por infração verificada.</SubClausula>
      </Clausula>

      <Clausula num="9" titulo="COMPLIANCE">
        <SubClausula num="9.1.">O SUBCESSIONÁRIO garante que não praticou e não praticará qualquer ato que constitua violação das Leis Anticorrupção (Lei Brasileira da Empresa Limpa – Lei n. 12.846/2013 e Decreto n. 8.420/2015), Leis de Sanções ou Leis de Prevenção à Lavagem de Dinheiro.</SubClausula>
      </Clausula>

      <Clausula num="10" titulo="CONFIDENCIALIDADE">
        <SubClausula num="10.1.">O SUBCESSIONÁRIO compromete-se a não reproduzir, transmitir ou divulgar a terceiros, por qualquer meio de comunicação, qualquer informação sobre o presente Contrato, bem como a manter sigilo absoluto sobre toda e qualquer Informação Confidencial a que tenha acesso. A obrigação de confidencialidade permanecerá válida durante a vigência deste Contrato e por 2 (dois) anos após o seu término.</SubClausula>
      </Clausula>

      <Clausula num="11" titulo="PROTEÇÃO DE DADOS">
        <SubClausula num="11.1.">Sempre que, para o cumprimento do Contrato, o SUBCESSIONÁRIO tratar Dados Pessoais, compartilhados pelo SUBCEDENTE e/ou coletados em nome do SUBCEDENTE, deve observar os termos da Lei Geral de Proteção de Dados (Lei n. 13.709/2018) e demais legislações aplicáveis.</SubClausula>
      </Clausula>

      <Clausula num="12" titulo="ASSINATURAS E DISPOSIÇÕES GERAIS">
        <SubClausula num="12.1.">As Partes reconhecem que o presente Contrato foi elaborado e firmado dentro dos princípios da probidade e boa-fé.</SubClausula>
        <SubClausula num="12.2.">O presente Contrato poderá ser assinado por meio eletrônico, manuscrito ou de maneira mista, a critério das Partes.</SubClausula>
        <SubClausula num="12.3.">Endereço eletrônico para assinatura do <strong>SUBCEDENTE</strong>: {AR70.responsavel} — <em>{AR70.email}</em></SubClausula>
        <SubClausula num="12.4.">Endereço eletrônico para assinatura do <strong>SUBCESSIONÁRIO</strong>: {fmt(d.email_responsavel)}</SubClausula>
        <SubClausula num="12.5.">As Partes elegem o foro de São Paulo/SP para dirimir qualquer dúvida oriunda deste instrumento.</SubClausula>
      </Clausula>

      {/* Assinaturas */}
      <div style={{ marginTop: 32, pageBreakInside: "avoid" }}>
        <p style={{ textAlign: "center", marginBottom: 24 }}>Barueri/SP, {data}.</p>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 32, marginBottom: 40 }}>
          <div style={{ flex: 1, textAlign: "center" }}>
            <div style={{ borderTop: "1px solid #333", paddingTop: 8, marginTop: 40 }}>
              <p style={{ fontWeight: 600 }}>{AR70.razao}</p>
              <p>{AR70.responsavel}</p>
              <p style={{ fontStyle: "italic", fontSize: 10 }}>SUBCEDENTE</p>
            </div>
          </div>
          <div style={{ flex: 1, textAlign: "center" }}>
            <div style={{ borderTop: "1px solid #333", paddingTop: 8, marginTop: 40 }}>
              <p style={{ fontWeight: 600 }}>{fmt(d.razao_social)}</p>
              <p style={{ fontStyle: "italic", fontSize: 10 }}>SUBCESSIONÁRIO</p>
            </div>
          </div>
        </div>
        <p style={{ fontWeight: 700, marginBottom: 12 }}>Testemunhas:</p>
        <div style={{ display: "flex", gap: 32 }}>
          <div style={{ flex: 1 }}>
            <div style={{ borderTop: "1px solid #333", paddingTop: 8, marginTop: 40 }}>
              <p>Nome: {fmt(d.testemunha)}</p>
              <p>CPF: {fmt(d.cpf_testemunha)}</p>
              <p style={{ fontSize: 10 }}>E-mail: {fmt(d.email_testemunha)}</p>
            </div>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ borderTop: "1px solid #333", paddingTop: 8, marginTop: 40 }}>
              <p>Nome: _________________________</p>
              <p>CPF: _________________________</p>
            </div>
          </div>
        </div>
      </div>

      {/* Anexo I */}
      <div style={{ pageBreakBefore: "always", marginTop: 24 }}>
        <h3 style={{ fontWeight: 700, textAlign: "center", marginBottom: 16 }}>ANEXO I – ESPAÇOS ALVO DO CONTRATO DE SUBCONCESSÃO</h3>
        <p style={{ marginBottom: 12 }}>Os pontos para exploração de eletropostos, por parte do SUBCESSIONÁRIO, são os que seguem:</p>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
          <thead>
            <tr style={{ backgroundColor: "#1e3a5f", color: "#fff" }}>
              <th style={{ padding: "6px 8px", border: "1px solid #aaa", textAlign: "left" }}>Ponto</th>
              <th style={{ padding: "6px 8px", border: "1px solid #aaa", textAlign: "left" }}>Município / UF</th>
              <th style={{ padding: "6px 8px", border: "1px solid #aaa", textAlign: "left" }}>Modelo Carregador</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ padding: "6px 8px", border: "1px solid #aaa" }}>{nomePonto}</td>
              <td style={{ padding: "6px 8px", border: "1px solid #aaa" }}>{locPonto}</td>
              <td style={{ padding: "6px 8px", border: "1px solid #aaa" }}>{fmt(d.carregador_comprado)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Anexo II */}
      <div style={{ pageBreakBefore: "always", marginTop: 24 }}>
        <h3 style={{ fontWeight: 700, textAlign: "center", marginBottom: 4 }}>ANEXO II – TERMO DE ACEITE DE PROJETO</h3>
        <h3 style={{ fontWeight: 700, textAlign: "center", marginBottom: 16, fontSize: 11 }}>CONTRATO DE SUBCONCESSÃO DE ESPAÇOS PARA RECARGA DE VEÍCULOS ELETRIFICADOS</h3>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
          <tbody>
            {[
              ["Loja / Endereço completo:", nomePonto + (d.endereco_responsavel ? ` — ${d.endereco_responsavel}` : "")],
              ["Município / UF:", locPonto],
              ["Quantidade de vagas cedidas:", "2 vagas"],
              ["Valor mensal de aluguel:", "R$ 1.400,00 (mil e quatrocentos reais)"],
              ["Valor da caução:", "R$ 2.800,00 (duas vezes o valor mensal)"],
              ["Período de carência:", "30 (trinta) dias corridos a contar da assinatura"],
              ["Modelo do carregador:", fmt(d.carregador_comprado)],
              ["Data de assinatura:", data],
              ["Número de série dos equipamentos:", "_________________________"],
              ["Data prevista de início de instalação:", "_________________________"],
              ["Data prevista de início de operação:", "_________________________"],
            ].map(([l, v]) => (
              <tr key={l}>
                <td style={{ padding: "5px 8px", border: "1px solid #aaa", fontWeight: 600, width: "40%", backgroundColor: "#f5f5f5" }}>{l}</td>
                <td style={{ padding: "5px 8px", border: "1px solid #aaa" }}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: "flex", gap: 32, marginTop: 40 }}>
          <div style={{ flex: 1, textAlign: "center" }}>
            <div style={{ borderTop: "1px solid #333", paddingTop: 8, marginTop: 40 }}>
              <p style={{ fontWeight: 600 }}>{AR70.razao}</p>
              <p style={{ fontStyle: "italic", fontSize: 10 }}>SUBCEDENTE</p>
            </div>
          </div>
          <div style={{ flex: 1, textAlign: "center" }}>
            <div style={{ borderTop: "1px solid #333", paddingTop: 8, marginTop: 40 }}>
              <p style={{ fontWeight: 600 }}>{fmt(d.razao_social)}</p>
              <p style={{ fontStyle: "italic", fontSize: 10 }}>SUBCESSIONÁRIO</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Contrato Parceria / HubOS-CPO ───────────────────────────────────────────

function ContratoMadero({ d }: { d: ContratoData }) {
  const nomePonto = fmt(d.nome_ponto_reserva || d.ponto_nome);
  const locPonto  = d.cidade ? `${d.cidade}${d.uf ? `/${d.uf}` : ""}` : fmt(null);
  const data      = dataExtenso();

  return (
    <>
      <h2 style={{ textAlign: "center", fontWeight: 700, fontSize: 13, marginBottom: 20, textTransform: "uppercase", letterSpacing: 0.5 }}>
        Contrato de Cessão de Espaço para Recarga de Veículos Elétricos e Mídia Publicitária
      </h2>

      <p style={{ marginBottom: 12 }}>Pelo presente contrato, as partes:</p>
      <p style={{ marginBottom: 8, paddingLeft: 16 }}>
        <strong>(i) {AR70.razao}</strong>, pessoa jurídica situada na {AR70.endereco}, inscrita no CNPJ/MF nº {AR70.cnpj}, doravante denominada simplesmente <strong>"CEDENTE"</strong> ou <strong>"LS COMPANY"</strong>.
      </p>
      <p style={{ marginBottom: 16, paddingLeft: 16 }}>
        <strong>(ii) {fmt(d.razao_social)}</strong>, pessoa jurídica inscrita no CNPJ/MF nº <strong>{fmt(d.cpf_cnpj)}</strong>, com endereço em {fmt(d.endereco_responsavel)}, doravante denominado <strong>"CESSIONÁRIO"</strong>.
      </p>
      <p style={{ marginBottom: 16 }}>
        Cada qual denominada individualmente "Parte", e conjuntamente, "Partes".
      </p>

      <p style={{ marginBottom: 8 }}><strong>CONSIDERANDO QUE:</strong></p>
      <p style={{ marginBottom: 6, paddingLeft: 16 }}>(i) O CEDENTE detém o direito a sublocação direta dos espaços para recarga nos endereços indicados no Anexo I, onde se encontram disponíveis espaços adequados para a instalação e uso de equipamentos de recarga de veículos elétricos;</p>
      <p style={{ marginBottom: 16, paddingLeft: 16 }}>(ii) O CESSIONÁRIO possui interesse na utilização de tais espaços para a instalação de pontos de recarga de veículos elétricos e se compromete a utilizar os locais de acordo com os termos e condições deste Contrato.</p>

      <p style={{ marginBottom: 16 }}>
        As Partes têm entre si justo e contratado o presente <strong>CONTRATO DE CESSÃO DE ESPAÇO PARA RECARGA DE VEÍCULOS ELÉTRICOS</strong>, que se regerá pelas seguintes cláusulas e condições:
      </p>

      <Clausula num="1" titulo="OBJETO">
        <SubClausula num="1.1.">O presente Contrato tem como objeto a Cessão de 1 (um) espaço de vagas de estacionamento a ser utilizado exclusivamente para a instalação de pontos de recarga de veículos elétricos pelo CESSIONÁRIO.</SubClausula>
        <SubClausula num="1.2.">Cada Espaço Cedido ocupará o conjunto de 2 (duas) vagas de estacionamento nos referidos locais indicados na tabela do Anexo I, com exceção dos casos em que houver necessidade de adaptação.</SubClausula>
      </Clausula>

      <Clausula num="2" titulo="PREÇO E CONDIÇÕES DE PAGAMENTO">
        <SubClausula num="2.1.">A CESSIONÁRIA pagará ao CEDENTE o valor mensal de <strong>R$ 1.500,00 (um mil e quinhentos reais)</strong> por cada Espaço Cedido, acrescido do consumo de energia elétrica medido mensalmente.</SubClausula>
        <SubClausula num="2.2.">O valor do consumo de energia elétrica será calculado com base na tarifa de energia da concessionária local.</SubClausula>
        <SubClausula num="2.3.">O pagamento de todos os valores devidos será efetuado pelo CESSIONÁRIO até o dia 5 (cinco) do mês subsequente ao mês de competência.</SubClausula>
        <SubClausula num="2.4.">O atraso no pagamento dos valores previstos sujeitará o CESSIONÁRIO ao pagamento de multa de 10% sobre o valor inadimplido, acrescido de juros de 2% ao mês, calculados pro rata die.</SubClausula>
        <SubClausula num="2.5.">Caso a inadimplência do CESSIONÁRIO persista por mais de 30 (trinta) dias, o Contrato será rescindido automaticamente, sem necessidade de notificação ou aviso prévio.</SubClausula>
        <SubClausula num="2.6.">As Partes estabelecem que o valor mensal indicado no item 2.1 será reajustado a cada 12 (doze) meses, em conformidade com a variação positiva do IGP-M/FGV ou outro índice legal que venha a substituí-lo.</SubClausula>
      </Clausula>

      <Clausula num="3" titulo="BENFEITORIAS">
        <SubClausula num="3.1.">Os Espaços Cedidos serão mantidos e identificados como vagas para uso preferencial de veículos elétricos, incluindo a pintura das vagas e sinalização, de acordo com o conceito do layout que será enviado pelo CEDENTE ao CESSIONÁRIO.</SubClausula>
        <SubClausula num="3.2.">O CESSIONÁRIO deverá realizar a instalação dos eletropostos em até 30 (trinta) dias, contados a partir da instalação da nova unidade consumidora.</SubClausula>
        <SubClausula num="3.3.">Correrão por conta do CESSIONÁRIO todos os custos necessários para a instalação, manutenção, adequação e remoção dos equipamentos.</SubClausula>
      </Clausula>

      <Clausula num="4" titulo="DIREITOS E OBRIGAÇÕES DAS PARTES">
        <SubClausula num="4.1.">As estações de recarga são de responsabilidade da CESSIONÁRIA, não podendo o CEDENTE operar sobre o citado equipamento, a não ser em situações de iminente emergência ou quando autorizado pela CESSIONÁRIA.</SubClausula>
        <SubClausula num="4.2.">A CESSIONÁRIA será a única e exclusiva responsável por qualquer dano ou reclamação inerentes à utilização dos Espaços Cedidos.</SubClausula>
        <SubClausula num="4.3.">O CESSIONÁRIO não poderá utilizar o nome, logotipo ou qualquer marca do grupo MADERO sem autorização expressa, sob pena de multa equivalente a 20% do valor total do contrato.</SubClausula>
        <SubClausula num="4.4.">O CESSIONÁRIO deverá utilizar exclusivamente softwares homologados pelo fabricante para a operação dos equipamentos (Tupi, Volta, Voltbras, Move e Yellotmobi).</SubClausula>
      </Clausula>

      <Clausula num="5" titulo="PRAZO">
        <SubClausula num="5.1.">A presente Cessão tem prazo de vigência determinado de <strong>60 (sessenta) meses</strong>, a contar da sua assinatura.</SubClausula>
        <SubClausula num="5.2.">Decorrido o prazo estabelecido, e caso não haja manifestação expressa em contrário pelas Partes, o presente Contrato será renovado automaticamente por igual período.</SubClausula>
        <SubClausula num="5.3.">Finda a Cessão, o Espaço Cedido deverá ser restituído ao CEDENTE totalmente livre, desocupado e desimpedido, no estado em que foi recebido.</SubClausula>
      </Clausula>

      <Clausula num="6" titulo="RESCISÃO CONTRATUAL">
        <SubClausula num="6.1.">É expressamente vedada a rescisão, por qualquer das PARTES, nos primeiros 6 (seis) meses após a instalação de cada Espaço Cedido, sob pena de pagamento de multa equivalente a 3 (três) vezes o valor do Preço Mensal.</SubClausula>
        <SubClausula num="6.2.">Decorridos os primeiros 6 (seis) meses, o CESSIONÁRIO poderá rescindir o presente Contrato antes do término do prazo, sem ônus, desde que comunique a sua intenção ao CEDENTE com antecedência mínima de 90 (noventa) dias.</SubClausula>
      </Clausula>

      <Clausula num="7" titulo="DIREITO DE COMPRA">
        <SubClausula num="7.1.">Após 6 (seis) meses de vigência do presente Contrato, o CEDENTE poderá exercer o direito de compra dos equipamentos e das infraestruturas de instalação fornecidos pelo CESSIONÁRIO, mediante notificação com aviso prévio de 30 (trinta) dias.</SubClausula>
      </Clausula>

      <Clausula num="8" titulo="COMPLIANCE">
        <SubClausula num="8.1.">A CESSIONÁRIA declara que não praticou e não praticará qualquer ato que viole as Leis Anticorrupção (Lei n. 12.846/2013), Leis de Sanções ou Leis de Prevenção à Lavagem de Dinheiro.</SubClausula>
      </Clausula>

      <Clausula num="9" titulo="PROTEÇÃO DE DADOS">
        <SubClausula num="9.1.">Sempre que, para o cumprimento do Contrato, a CESSIONÁRIA tratar Dados Pessoais, deve observar os termos da Lei Geral de Proteção de Dados (Lei n. 13.709/2018) e demais legislações aplicáveis.</SubClausula>
      </Clausula>

      <Clausula num="10" titulo="ASSINATURAS E DISPOSIÇÕES GERAIS">
        <SubClausula num="10.1.">O presente Contrato foi elaborado e firmado dentro dos princípios da probidade e boa-fé.</SubClausula>
        <SubClausula num="10.2.">O presente Contrato poderá ser assinado por meio eletrônico, manuscrito ou de maneira mista, a critério das Partes.</SubClausula>
        <SubClausula num="10.3.">Endereço eletrônico para assinatura do <strong>CEDENTE</strong>: {AR70.responsavel} — <em>{AR70.email}</em></SubClausula>
        <SubClausula num="10.4.">Endereço eletrônico para assinatura do <strong>CESSIONÁRIO</strong>: {fmt(d.email_responsavel)}</SubClausula>
        <SubClausula num="10.5.">As Partes elegem o foro de Barueri/SP como o único competente para dirimir todas e quaisquer dúvidas decorrentes do presente Contrato.</SubClausula>
      </Clausula>

      {/* Assinaturas */}
      <div style={{ marginTop: 32, pageBreakInside: "avoid" }}>
        <p style={{ textAlign: "center", marginBottom: 24 }}>Barueri/SP, {data}.</p>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 32, marginBottom: 40 }}>
          <div style={{ flex: 1, textAlign: "center" }}>
            <div style={{ borderTop: "1px solid #333", paddingTop: 8, marginTop: 40 }}>
              <p style={{ fontWeight: 600 }}>{AR70.razao}</p>
              <p>{AR70.responsavel}</p>
              <p style={{ fontStyle: "italic", fontSize: 10 }}>CEDENTE</p>
            </div>
          </div>
          <div style={{ flex: 1, textAlign: "center" }}>
            <div style={{ borderTop: "1px solid #333", paddingTop: 8, marginTop: 40 }}>
              <p style={{ fontWeight: 600 }}>{fmt(d.razao_social)}</p>
              <p style={{ fontStyle: "italic", fontSize: 10 }}>CESSIONÁRIO</p>
            </div>
          </div>
        </div>
        <p style={{ fontWeight: 700, marginBottom: 12 }}>Testemunhas:</p>
        <div style={{ display: "flex", gap: 32 }}>
          <div style={{ flex: 1 }}>
            <div style={{ borderTop: "1px solid #333", paddingTop: 8, marginTop: 40 }}>
              <p>Nome: {fmt(d.testemunha)}</p>
              <p>CPF: {fmt(d.cpf_testemunha)}</p>
              <p style={{ fontSize: 10 }}>E-mail: {fmt(d.email_testemunha)}</p>
            </div>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ borderTop: "1px solid #333", paddingTop: 8, marginTop: 40 }}>
              <p>Nome: _________________________</p>
              <p>CPF: _________________________</p>
            </div>
          </div>
        </div>
      </div>

      {/* Anexo I */}
      <div style={{ pageBreakBefore: "always", marginTop: 24 }}>
        <h3 style={{ fontWeight: 700, textAlign: "center", marginBottom: 16 }}>ANEXO I – ESPAÇOS ALVOS DO CONTRATO DE CESSÃO</h3>
        <p style={{ marginBottom: 12 }}>Os pontos para exploração de eletropostos, por parte do CESSIONÁRIO, são os que seguem:</p>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
          <thead>
            <tr style={{ backgroundColor: "#1e3a5f", color: "#fff" }}>
              <th style={{ padding: "6px 8px", border: "1px solid #aaa", textAlign: "left" }}>Nome</th>
              <th style={{ padding: "6px 8px", border: "1px solid #aaa", textAlign: "left" }}>Município / UF</th>
              <th style={{ padding: "6px 8px", border: "1px solid #aaa", textAlign: "left" }}>Modelo Carregador</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ padding: "6px 8px", border: "1px solid #aaa" }}>{nomePonto}</td>
              <td style={{ padding: "6px 8px", border: "1px solid #aaa" }}>{locPonto}</td>
              <td style={{ padding: "6px 8px", border: "1px solid #aaa" }}>{fmt(d.carregador_comprado)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}

// ─── Componente raiz ───────────────────────────────────────────────────────────

export default function PrintContrato() {
  const [data, setData] = useState<ContratoData | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("contrato_data");
      if (raw) setData(JSON.parse(raw));
    } catch {
      console.error("Erro ao ler contrato_data do localStorage");
    }
  }, []);

  if (!data) return <p style={{ fontFamily: "sans-serif", padding: 40 }}>Carregando contrato…</p>;

  const isDIA = data.empreendimento_nome?.toUpperCase().includes("DIA");

  return (
    <>
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        * { box-sizing: border-box; }
        body { margin: 0; padding: 0; font-family: 'Calibri', Arial, sans-serif; font-size: 11pt; color: #1a1a1a; background: #fff; }

        .timbrado-header {
          position: fixed; top: 0; left: 0; right: 0; z-index: 999;
        }
        .timbrado-header img { width: 100%; display: block; }

        .timbrado-footer {
          position: fixed; bottom: 0; left: 0; right: 0; z-index: 999;
        }
        .timbrado-footer img { width: 100%; display: block; }

        .watermark {
          position: fixed; top: 50%; left: 50%;
          transform: translate(-50%, -50%);
          width: 75%; opacity: 0.06; z-index: -1; pointer-events: none;
        }

        .contract-body {
          padding: 112px 48px 80px 48px;
          line-height: 1.55;
        }

        p { margin: 0 0 8px 0; }
        table { page-break-inside: avoid; }
      `}</style>

      {/* Timbrado header — repete em cada página */}
      <div className="timbrado-header">
        <img src={HEADER} alt="" />
      </div>

      {/* Timbrado footer — repete em cada página */}
      <div className="timbrado-footer">
        <img src={FOOTER} alt="" />
      </div>

      {/* Marca d'água */}
      <img src={WATERMARK} alt="" className="watermark" />

      {/* Conteúdo */}
      <div className="contract-body">
        {isDIA ? <ContratoDIA d={data} /> : <ContratoMadero d={data} />}
      </div>
    </>
  );
}
