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

    // PAPs sem quantidade (como na planilha do curso): só a lista de materiais
    const pap = (curso, disciplina, nome, itens) => db.paps.push({
      id: D.novoId(), curso, disciplina, nome,
      itens: itens.map((n) => ({ itemId: D.itemPorNome(db, n).id, quantidade: null })),
    });
    pap('Biomedicina', 'Hematologia Clínica', 'HEM-01', ['Tubo EDTA 4 mL', 'Lâmina de vidro', 'Microscópio óptico', 'Luva de procedimento M']);
    pap('Biomedicina', 'Hematologia Clínica', 'HEM-02', ['Lâmina de vidro', 'Corante Panótico', 'Microscópio óptico', 'Contador de células']);
    pap('Biomedicina', 'Hematologia Básica', 'HBA-01', ['Lanceta descartável', 'Lâmina de vidro', 'Álcool 70%', 'Luva de procedimento M']);
    pap('Biomedicina', 'Hematologia Básica', 'HBA-02', ['Centrífuga', 'Tubo EDTA 4 mL']);
    pap('Biomedicina', 'Parasitologia', 'PAR-01', ['Lâmina de vidro', 'Lamínula', 'Solução de lugol', 'Microscópio óptico']);
    pap('Educação Física', 'Atividade Física e Saúde', 'EF-01', ['Cone de treino', 'Cronômetro']);
    pap('Educação Física', 'Atividade Física e Saúde', 'EF-02', ['Bola de vôlei', 'Cone de treino']);

    const aula = (data, curso, disciplina, turma, local) => db.aulas.push({ id: D.novoId(), data, curso, disciplina, pap: '', turma, local, origem: 'manual' });
    aula(sabado(0), 'Biomedicina', 'Hematologia Clínica', 'T1', 'Lab 2');
    aula(sabado(0), 'Educação Física', 'Atividade Física e Saúde', 'T2', 'Quadra');
    aula(sabado(1), 'Biomedicina', 'Hematologia Básica', 'T1', 'Lab 2');
    aula(sabado(1), 'Biomedicina', 'Parasitologia', 'T3', 'Lab 1');
    aula(sabado(2), 'Biomedicina', 'Hematologia Clínica', 'T2', 'Lab 2');
    aula(sabado(2), 'Biomedicina', 'Bioquímica', 'T1', 'Lab 1');

    db.manutencoes.push({ id: D.novoId(), itemId: D.itemPorNome(db, 'Microscópio óptico').id, quantidade: 2, saida: D.somarDias(hj, -10), previsao: D.somarDias(hj, 20), destino: 'Assistência técnica (exemplo)', obs: 'Troca de lâmpada e ajuste do foco', retorno: '' });
    db.manutencoes.push({ id: D.novoId(), itemId: D.itemPorNome(db, 'Centrífuga').id, quantidade: 1, saida: D.somarDias(hj, -20), previsao: D.somarDias(hj, -2), destino: 'Fornecedor (exemplo)', obs: 'Rotor com ruído', retorno: '' });
    return db;
  };
})(typeof window !== 'undefined' ? window : globalThis);
