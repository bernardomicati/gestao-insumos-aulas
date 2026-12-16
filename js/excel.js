/* Leitura e escrita de planilhas Excel (usa a biblioteca SheetJS em vendor/). */
(function (global) {
  'use strict';
  const D = global.Dados;

  // Nomes de coluna aceitos (comparados sem acento e sem maiúsculas)
  const COLUNAS = {
    data: ['data', 'dia', 'data da aula', 'data aula'],
    disciplina: ['disciplina', 'materia', 'matéria', 'curso/disciplina', 'unidade curricular', 'uc'],
    curso: ['curso', 'cursos'],
    pap: ['pap', 'paps', 'codigo da pap', 'código da pap', 'cod pap', 'cod. pap', 'codigo pap', 'código pap', 'codigo', 'código', 'cod', 'cod.', 'n pap', 'nº pap', 'aula', 'pratica', 'prática', 'roteiro', 'nome da pap', 'tema', 'conteudo', 'conteúdo'],
    turma: ['turma', 'classe', 'grupo'],
    local: ['local', 'laboratorio', 'laboratório', 'sala', 'lab'],
    item: ['item', 'insumo', 'insumos', 'material', 'materiais', 'material utilizado', 'materiais utilizados', 'produto', 'equipamento', 'descricao', 'descrição', 'insumo/equipamento'],
    quantidade: ['quantidade', 'qtd', 'qtde', 'quant', 'qtd.', 'qtde.'],
    tipo: ['tipo', 'categoria'],
    unidade: ['unidade', 'un', 'und', 'medida', 'unid'],
    validade: ['validade', 'vencimento', 'data de validade', 'vence em'],
    obs: ['obs', 'observacao', 'observação', 'observacoes', 'observações'],
  };

  function lerArquivo(arrayBuffer) {
    return XLSX.read(arrayBuffer, { type: 'array' }); // datas chegam como número de série do Excel
  }

  /* Procura, em cada aba, uma linha de cabeçalho que tenha as colunas exigidas.
   * Devolve [{aba, linhas: [{campo: valor}]}] de todas as abas que servirem. */
  function extrairTabelas(wb, exigidas) {
    const resultado = [];
    wb.SheetNames.forEach((nome) => {
      const ws = wb.Sheets[nome];
      const matriz = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
      for (let i = 0; i < Math.min(15, matriz.length); i++) {
        const mapa = mapearCabecalho(matriz[i]);
        if (exigidas.every((c) => mapa[c] != null)) {
          const linhas = [];
          for (let j = i + 1; j < matriz.length; j++) {
            const r = matriz[j];
            if (!r || r.every((v) => v === '' || v == null)) continue;
            const o = {};
            Object.keys(mapa).forEach((campo) => { o[campo] = r[mapa[campo]]; });
            linhas.push(o);
          }
          resultado.push({ aba: nome, linhas });
          break;
        }
      }
    });
    return resultado;
  }
  function mapearCabecalho(linha) {
    const mapa = {};
    (linha || []).forEach((cel, idx) => {
      const n = D.norm(cel);
      if (!n) return;
      Object.keys(COLUNAS).forEach((campo) => {
        if (mapa[campo] != null) return;
        if (COLUNAS[campo].some((alias) => D.norm(alias) === n)) mapa[campo] = idx;
      });
    });
    // segunda passada: cabeçalhos que começam com o nome (ex.: "Data da prática")
    (linha || []).forEach((cel, idx) => {
      const n = D.norm(cel);
      if (!n) return;
      Object.keys(COLUNAS).forEach((campo) => {
        if (mapa[campo] != null || Object.values(mapa).includes(idx)) return;
        if (COLUNAS[campo].some((alias) => n.startsWith(D.norm(alias) + ' '))) mapa[campo] = idx;
      });
    });
    return mapa;
  }

  function paraData(v) {
    if (v == null || v === '') return '';
    if (v instanceof Date && !isNaN(v)) {
      // arredonda para o dia mais próximo (evita erro de fuso horário)
      const d = new Date(v.getTime() - v.getTimezoneOffset() * 60000 + 12 * 3600 * 1000);
      return D.iso(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    }
    if (typeof v === 'number') {
      const p = XLSX.SSF.parse_date_code(Math.floor(v + 0.0001));
      if (p) return D.iso(new Date(p.y, p.m - 1, p.d));
    }
    const s = String(v).trim();
    let m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
    if (m) {
      let a = Number(m[3]); if (a < 100) a += 2000;
      return D.iso(new Date(a, Number(m[2]) - 1, Number(m[1])));
    }
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return D.iso(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return '';
  }
  function texto(v) { return v == null ? '' : String(v).trim(); }
  function tipoDe(v, validade) {
    const n = D.norm(v);
    if (n.startsWith('equip') || n.startsWith('apar') || n === 'permanente') return 'equipamento';
    if (n.startsWith('insum') || n.startsWith('consum') || n.startsWith('reag') || n.startsWith('mater')) return 'insumo';
    return validade ? 'insumo' : '';
  }

  // ---------- importações ----------
  function importarCalendario(db, wb, nomeArquivo) {
    const tabelas = extrairTabelas(wb, ['data', 'disciplina']);
    if (!tabelas.length) throw new Error('Não achei as colunas "Data" e "Disciplina" na planilha.');
    const aulas = [];
    let ignoradas = 0;
    tabelas.forEach((t) => t.linhas.forEach((r) => {
      const data = paraData(r.data);
      const disciplina = texto(r.disciplina);
      if (!data || !disciplina) { ignoradas++; return; }
      aulas.push({ id: D.novoId(), data, curso: texto(r.curso), disciplina, pap: texto(r.pap), turma: texto(r.turma), local: texto(r.local), origem: 'planilha' });
    }));
    db.aulas = db.aulas.filter((a) => a.origem !== 'planilha').concat(aulas);
    db.calendarioInfo = { arquivo: nomeArquivo || '', atualizado: new Date().toISOString() };
    return { aulas: aulas.length, ignoradas, abas: tabelas.map((t) => t.aba) };
  }

  /* Planilha do curso: colunas Disciplina, Código da PAP e Material (as outras são ignoradas).
   * Disciplina e código só aparecem na primeira linha de cada bloco; as linhas de baixo
   * herdam o valor de cima. O curso vem da coluna Curso, se houver; senão do nome da aba
   * (quando o arquivo tem várias abas) ou do nome informado na importação.
   * Reimportar um curso substitui todas as PAPs daquele curso. */
  function importarPaps(db, wb, cursoPadrao) {
    const tabelas = extrairTabelas(wb, ['disciplina', 'item']);
    if (!tabelas.length) throw new Error('Não achei as colunas "Disciplina" e "Material" na planilha.');
    const novas = new Map(); // curso|disciplina|pap -> pap
    const cursosLidos = new Set();
    let linhas = 0;
    const variasAbas = tabelas.length > 1;
    tabelas.forEach((t) => {
      let disciplina = '', codigo = '';
      t.linhas.forEach((r) => {
        const d = texto(r.disciplina), c = texto(r.pap);
        if (d && D.norm(d) !== D.norm(disciplina)) { disciplina = d; codigo = ''; }
        if (c) codigo = c;
        const nomeItem = texto(r.item);
        if (!disciplina || !nomeItem) return;
        const curso = texto(r.curso) || (variasAbas ? t.aba : '') || cursoPadrao || t.aba;
        cursosLidos.add(D.norm(curso));
        const nomePap = codigo || disciplina;
        const chave = D.norm(curso) + '|' + D.norm(disciplina) + '|' + D.norm(nomePap);
        if (!novas.has(chave)) novas.set(chave, { id: D.novoId(), curso, disciplina, nome: nomePap, itens: [] });
        // vários materiais na mesma célula (separados por ; ou quebra de linha)
        nomeItem.split(/[;\n]+/).map((x) => x.trim()).filter(Boolean).forEach((nm) => {
          const tipo = tipoDe(r.tipo);
          const it = D.garantirItem(db, nm, Object.assign({ unidade: texto(r.unidade) || undefined }, tipo ? { tipo } : {}));
          const pap = novas.get(chave);
          const q = D.num(r.quantidade) > 0 ? D.num(r.quantidade) : null;
          const ja = pap.itens.find((x) => x.itemId === it.id);
          if (ja) { if (q != null) ja.quantidade = D.arred((ja.quantidade || 0) + q); } else pap.itens.push({ itemId: it.id, quantidade: q });
          linhas++;
        });
      });
    });
    const paps = [...novas.values()];
    db.paps = db.paps.filter((p) => !cursosLidos.has(D.norm(p.curso))).concat(paps);
    const disciplinas = new Set(paps.map((p) => D.norm(p.curso) + '|' + D.norm(p.disciplina)));
    return { cursos: [...new Set(paps.map((p) => p.curso))], disciplinas: disciplinas.size, paps: paps.length, linhas };
  }

  function importarInventario(db, wb) {
    const tabelas = extrairTabelas(wb, ['item']);
    if (!tabelas.length) throw new Error('Não achei a coluna "Item" na planilha.');
    let itens = 0, lotes = 0;
    tabelas.forEach((t) => t.linhas.forEach((r) => {
      const nome = texto(r.item);
      if (!nome) return;
      const validade = paraData(r.validade);
      const tipo = tipoDe(r.tipo, validade);
      const existia = !!D.itemPorNome(db, nome);
      const it = D.garantirItem(db, nome, Object.assign({ unidade: texto(r.unidade) || undefined, local: texto(r.local) || undefined }, tipo ? { tipo } : {}));
      if (!existia) itens++;
      const q = D.num(r.quantidade);
      if (q > 0) {
        db.lotes.push({ id: D.novoId(), itemId: it.id, quantidade: q, validade, entrada: D.hoje(), obs: texto(r.obs) || 'Importado' });
        D.registrarMov(db, it.id, 'entrada', q, 'Importação de inventário');
        lotes++;
      }
    }));
    return { itens, lotes };
  }

  // ---------- exportações ----------
  function baixar(wb, nome) {
    XLSX.writeFile(wb, nome, { compression: true });
  }
  function aba(wb, nome, linhas, larguras) {
    const ws = XLSX.utils.json_to_sheet(linhas.length ? linhas : [{}]);
    if (larguras) ws['!cols'] = larguras.map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, nome);
  }
  function dataExcel(iso) {
    if (!iso) return '';
    const [a, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(a, m - 1, d, 12));
  }

  function exportarBackup(db) {
    const wb = XLSX.utils.book_new();
    const nomeItem = (id) => (D.itemPorId(db, id) || {}).nome || '';
    aba(wb, 'Itens', db.itens.map((i) => ({ Item: i.nome, Tipo: i.tipo, Unidade: i.unidade, Local: i.local, Obs: i.obs, 'Estoque total': D.estoqueTotal(db, i.id) })), [40, 14, 10, 20, 30, 14]);
    aba(wb, 'Estoque', db.lotes.map((l) => ({ Item: nomeItem(l.itemId), Quantidade: l.quantidade, Validade: dataExcel(l.validade), Entrada: dataExcel(l.entrada), Obs: l.obs })), [40, 12, 12, 12, 30]);
    const papLinhas = [];
    db.paps.forEach((p) => p.itens.forEach((x) => {
      const it = D.itemPorId(db, x.itemId) || {};
      papLinhas.push({ Curso: p.curso || '', Disciplina: p.disciplina, PAP: p.nome, Item: it.nome, Tipo: it.tipo, Quantidade: x.quantidade == null ? '' : x.quantidade, Unidade: it.unidade });
    }));
    aba(wb, 'PAPs', papLinhas, [24, 28, 20, 40, 14, 12, 10]);
    aba(wb, 'Aulas', db.aulas.map((a) => ({ Data: dataExcel(a.data), Curso: a.curso || '', Disciplina: a.disciplina, PAP: a.pap, Turma: a.turma, Local: a.local, Origem: a.origem })), [12, 28, 36, 12, 16, 10]);
    aba(wb, 'Manutenção', db.manutencoes.map((m) => ({ Item: nomeItem(m.itemId), Quantidade: m.quantidade, Saída: dataExcel(m.saida), 'Previsão de retorno': dataExcel(m.previsao), Destino: m.destino, Obs: m.obs, Retorno: dataExcel(m.retorno) })), [36, 10, 12, 16, 24, 30, 12]);
    aba(wb, 'Movimentações', db.movs.map((m) => ({ Data: dataExcel(m.data), Item: nomeItem(m.itemId), Tipo: m.tipo, Quantidade: m.quantidade, Motivo: m.motivo })), [12, 40, 10, 12, 40]);
    aba(wb, 'Config', [{ 'Dias de alerta de validade': db.config.diasAlerta, 'Horizonte do extrato (dias)': db.config.horizonte }]);
    baixar(wb, 'backup-insumos-' + D.hoje() + '.xlsx');
  }

  function restaurarBackup(wb) {
    const db = D.bancoVazio();
    const ler = (nome) => wb.Sheets[nome] ? XLSX.utils.sheet_to_json(wb.Sheets[nome], { raw: true, defval: '' }) : [];
    if (!wb.Sheets['Itens'] || !wb.Sheets['PAPs']) throw new Error('Este arquivo não parece um backup do sistema (faltam as abas Itens e PAPs).');
    ler('Itens').forEach((r) => { if (texto(r.Item)) D.garantirItem(db, r.Item, { tipo: tipoDe(r.Tipo) || 'insumo', unidade: texto(r.Unidade) || 'un', local: texto(r.Local), obs: texto(r.Obs) }); });
    ler('Estoque').forEach((r) => {
      if (!texto(r.Item)) return;
      const it = D.garantirItem(db, r.Item);
      db.lotes.push({ id: D.novoId(), itemId: it.id, quantidade: D.num(r.Quantidade), validade: paraData(r.Validade), entrada: paraData(r.Entrada), obs: texto(r.Obs) });
    });
    const paps = new Map();
    ler('PAPs').forEach((r) => {
      if (!texto(r.Disciplina) || !texto(r.Item)) return;
      const chave = D.norm(r.Curso) + '|' + D.norm(r.Disciplina) + '|' + D.norm(r.PAP);
      if (!paps.has(chave)) paps.set(chave, { id: D.novoId(), curso: texto(r.Curso), disciplina: texto(r.Disciplina), nome: texto(r.PAP) || texto(r.Disciplina), itens: [] });
      const it = D.garantirItem(db, r.Item);
      paps.get(chave).itens.push({ itemId: it.id, quantidade: D.num(r.Quantidade) > 0 ? D.num(r.Quantidade) : null });
    });
    db.paps = [...paps.values()];
    ler('Aulas').forEach((r) => {
      const data = paraData(r.Data);
      if (data && texto(r.Disciplina)) db.aulas.push({ id: D.novoId(), data, curso: texto(r.Curso), disciplina: texto(r.Disciplina), pap: texto(r.PAP), turma: texto(r.Turma), local: texto(r.Local), origem: texto(r.Origem) || 'manual' });
    });
    ler('Manutenção').forEach((r) => {
      if (!texto(r.Item)) return;
      const it = D.garantirItem(db, r.Item, { tipo: 'equipamento' });
      db.manutencoes.push({ id: D.novoId(), itemId: it.id, quantidade: D.num(r.Quantidade) || 1, saida: paraData(r['Saída']), previsao: paraData(r['Previsão de retorno']), destino: texto(r.Destino), obs: texto(r.Obs), retorno: paraData(r.Retorno) });
    });
    ler('Movimentações').forEach((r) => {
      if (!texto(r.Item)) return;
      const it = D.garantirItem(db, r.Item);
      db.movs.push({ id: D.novoId(), data: paraData(r.Data), itemId: it.id, tipo: texto(r.Tipo), quantidade: D.num(r.Quantidade), motivo: texto(r.Motivo) });
    });
    const cfg = ler('Config')[0];
    if (cfg) {
      db.config.diasAlerta = D.num(cfg['Dias de alerta de validade']) || 60;
      db.config.horizonte = D.num(cfg['Horizonte do extrato (dias)']) || 21;
    }
    return db;
  }

  function exportarExtrato(db, ex) {
    const wb = XLSX.utils.book_new();
    aba(wb, 'Resumo', ex.resumo.map((r) => ({
      Material: r.nome, Tipo: r.tipo, Unidade: r.unidade, 'Necessário no período': r.semQuantidade ? '' : r.necessario,
      'Estoque hoje': r.estoqueHoje, Situação: r.falta ? (r.semQuantidade ? 'NÃO TEM' : 'Falta ' + r.falta) : 'OK', 'Providenciar até': dataExcel(r.primeiraFalta),
    })), [40, 14, 10, 20, 14, 10, 16]);
    const det = [];
    ex.aulas.forEach((a) => {
      if (!a.linhas.length) det.push({ Data: dataExcel(a.aula.data), Curso: a.aula.curso || '', Disciplina: a.aula.disciplina, PAP: a.aula.pap, Turma: a.aula.turma, Item: '(sem PAP cadastrada)' });
      a.linhas.forEach((l) => det.push({
        Data: dataExcel(a.aula.data), Curso: a.aula.curso || '', Disciplina: a.aula.disciplina, Turma: a.aula.turma, Separado: '',
        Material: l.nome, Tipo: l.tipo, Necessário: l.semQuantidade ? '' : l.necessario, 'Em estoque': l.disponivel,
        Situação: l.status === 'ok' ? 'OK' : l.status === 'parcial' ? 'Falta ' + l.falta : 'NÃO TEM', Observação: l.nota,
      }));
    });
    aba(wb, 'Lista de separação', det, [12, 20, 28, 10, 10, 40, 14, 12, 12, 12, 34]);
    baixar(wb, 'extrato-' + ex.de + '-a-' + ex.ate + '.xlsx');
  }

  const MODELOS = {
    paps: {
      arquivo: 'modelo-paps-por-curso.xlsx',
      aba: 'Biomedicina',
      linhas: [
        { Disciplina: 'Hematologia Clínica', 'Código da PAP': 'HEM-01', Material: 'Tubo EDTA 4 mL' },
        { Disciplina: '', 'Código da PAP': '', Material: 'Lâmina de vidro' },
        { Disciplina: '', 'Código da PAP': '', Material: 'Microscópio óptico' },
        { Disciplina: '', 'Código da PAP': 'HEM-02', Material: 'Corante Panótico' },
        { Disciplina: '', 'Código da PAP': '', Material: 'Lâmina de vidro' },
        { Disciplina: 'Parasitologia', 'Código da PAP': 'PAR-01', Material: 'Lamínula' },
        { Disciplina: '', 'Código da PAP': '', Material: 'Solução de lugol' },
      ],
    },
    inventario: {
      arquivo: 'modelo-inventario.xlsx',
      linhas: [
        { Item: 'Tubo EDTA 4 mL', Tipo: 'Insumo', Unidade: 'un', Quantidade: 200, Validade: dataExcel('2027-06-30'), Local: 'Armário A', Obs: '' },
        { Item: 'Microscópio óptico', Tipo: 'Equipamento', Unidade: 'un', Quantidade: 12, Validade: '', Local: 'Lab 2', Obs: '' },
      ],
    },
    calendario: {
      arquivo: 'modelo-calendario.xlsx',
      linhas: [
        { Data: dataExcel('2027-02-06'), Curso: 'Biomedicina', Disciplina: 'Hematologia Clínica', PAP: 'PAP 01 - Hemograma', Turma: 'T1', Local: 'Lab 2' },
        { Data: dataExcel('2027-02-13'), Curso: 'Biomedicina', Disciplina: 'Parasitologia', PAP: '', Turma: 'T1', Local: 'Lab 1' },
      ],
    },
  };
  function baixarModelo(tipo) {
    const m = MODELOS[tipo];
    const wb = XLSX.utils.book_new();
    aba(wb, m.aba || 'Planilha', m.linhas, [28, 20, 40, 14, 12, 10, 16]);
    baixar(wb, m.arquivo);
  }

  global.Excel = {
    lerArquivo, extrairTabelas, paraData,
    importarCalendario, importarPaps, importarInventario,
    exportarBackup, restaurarBackup, exportarExtrato, baixarModelo,
  };
})(typeof window !== 'undefined' ? window : globalThis);
