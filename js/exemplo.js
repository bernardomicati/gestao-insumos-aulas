/* Dados fictícios para testar o sistema (aba Dados → Carregar exemplo). */
(function (global) {
  'use strict';
  global.Exemplo = function () {
    const D = global.Dados;
    const db = D.bancoVazio();
    const hj = D.hoje();
    const [a, m, d] = hj.split('-').map(Number);
    const base = new Date(a, m - 1, d);
    const ateSabado = (6 - base.getDay() + 7) % 7 || 7;
    const sabado = (n) => D.somarDias(hj, ateSabado + 7 * n);

    const item = (nome, tipo, unidade, local) => D.garantirItem(db, nome, { tipo, unidade, local });
    const lote = (nome, qtd, validade) => {
      const it = D.itemPorNome(db, nome);
      db.lotes.push({ id: D.novoId(), itemId: it.id, quantidade: qtd, validade: validade || '', entrada: hj, obs: 'Exemplo' });
    };

    [
      ['Tubo EDTA 4 mL', 'insumo', 'un', 'Armário A'],
      ['Lâmina de vidro', 'insumo', 'un', 'Armário A'],
      ['Corante Panótico', 'insumo', 'kit', 'Armário B'],
      ['Lanceta descartável', 'insumo', 'un', 'Armário A'],
      ['Luva de procedimento M', 'insumo', 'cx', 'Almoxarifado'],
      ['Álcool 70%', 'insumo', 'L', 'Almoxarifado'],
      ['Solução de lugol', 'insumo', 'frasco', 'Armário B'],
      ['Lamínula', 'insumo', 'cx', 'Armário A'],
      ['Microscópio óptico', 'equipamento', 'un', 'Lab 2'],
      ['Centrífuga', 'equipamento', 'un', 'Lab 2'],
      ['Contador de células', 'equipamento', 'un', 'Lab 2'],
      ['Cone de treino', 'equipamento', 'un', 'Quadra'],
      ['Cronômetro', 'equipamento', 'un', 'Quadra'],
      ['Bola de vôlei', 'equipamento', 'un', 'Quadra'],
    ].forEach((x) => item(...x));

    lote('Tubo EDTA 4 mL', 40, D.somarDias(hj, 200));
    lote('Lâmina de vidro', 150, '');
    lote('Corante Panótico', 1, D.somarDias(hj, 10));
    lote('Corante Panótico', 1, D.somarDias(hj, -5));
    lote('Lanceta descartável', 25, D.somarDias(hj, 300));
    lote('Luva de procedimento M', 3, D.somarDias(hj, 45));
    lote('Álcool 70%', 4, D.somarDias(hj, 90));
    lote('Lamínula', 2, D.somarDias(hj, 400));
    lote('Microscópio óptico', 10, '');
    lote('Centrífuga', 1, '');
    lote('Contador de células', 2, '');
    lote('Cone de treino', 20, '');
    lote('Cronômetro', 4, '');
    lote('Bola de vôlei', 6, '');

    const pap = (disciplina, nome, itens) => db.paps.push({
      id: D.novoId(), disciplina, nome,
      itens: itens.map(([n, q]) => ({ itemId: D.itemPorNome(db, n).id, quantidade: q })),
    });
    pap('Hematologia Clínica', 'PAP 01 - Hemograma e esfregaço', [['Tubo EDTA 4 mL', 30], ['Lâmina de vidro', 60], ['Corante Panótico', 1], ['Microscópio óptico', 10], ['Contador de células', 2], ['Luva de procedimento M', 1]]);
    pap('Hematologia Básica', 'PAP 01 - Tipagem sanguínea', [['Lanceta descartável', 30], ['Lâmina de vidro', 30], ['Álcool 70%', 0.5], ['Luva de procedimento M', 1], ['Centrífuga', 1]]);
    pap('Parasitologia', 'PAP 02 - Exame parasitológico de fezes', [['Lâmina de vidro', 40], ['Lamínula', 2], ['Solução de lugol', 1], ['Microscópio óptico', 10], ['Luva de procedimento M', 1]]);
    pap('Educação Física', 'PAP 01 - Circuito funcional', [['Cone de treino', 16], ['Cronômetro', 2], ['Bola de vôlei', 4]]);

    const aula = (data, disciplina, turma, local) => db.aulas.push({ id: D.novoId(), data, disciplina, pap: '', turma, local, origem: 'manual' });
    aula(sabado(0), 'Hematologia Clínica', 'T1', 'Lab 2');
    aula(sabado(0), 'Educação Física', 'T2', 'Quadra');
    aula(sabado(1), 'Hematologia Básica', 'T1', 'Lab 2');
    aula(sabado(1), 'Parasitologia', 'T3', 'Lab 1');
    aula(sabado(2), 'Hematologia Clínica', 'T2', 'Lab 2');
    aula(sabado(2), 'Bioquímica', 'T1', 'Lab 1');

    db.manutencoes.push({ id: D.novoId(), itemId: D.itemPorNome(db, 'Microscópio óptico').id, quantidade: 2, saida: D.somarDias(hj, -10), previsao: D.somarDias(hj, 20), destino: 'Assistência técnica (exemplo)', obs: 'Troca de lâmpada e ajuste do foco', retorno: '' });
    db.manutencoes.push({ id: D.novoId(), itemId: D.itemPorNome(db, 'Centrífuga').id, quantidade: 1, saida: D.somarDias(hj, -20), previsao: D.somarDias(hj, -2), destino: 'Fornecedor (exemplo)', obs: 'Rotor com ruído', retorno: '' });
    return db;
  };
})(typeof window !== 'undefined' ? window : globalThis);
