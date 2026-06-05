DELETE p1 FROM empreendimento_pontos p1
INNER JOIN empreendimento_pontos p2
  ON  p1.id_empreendimento = p2.id_empreendimento
  AND p1.nome              = p2.nome
  AND p1.id                > p2.id;
