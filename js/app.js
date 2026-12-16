/* Telas do sistema. Regras de negócio ficam em dados.js; planilhas em excel.js. */
(function () {
  'use strict';
  const D = window.Dados;
  const X = window.Excel;
  let db = D.carregar();

  // ---------- utilidades de tela ----------
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  function h(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function fmt(n) { return Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 }); }
  function tag(texto, classe) { return '<span class="tag ' + classe + '">' + h(texto) + '</span>'; }
  function dataLonga(iso) { return D.diaSemana(iso) + ', ' + D.br(iso); }
  function aviso(msg) {
    const a = $('#aviso');
    a.textContent = msg;
    a.classList.add('visivel');
    clearTimeout(aviso.t);
    aviso.t = setTimeout(() => a.classList.remove('visivel'), 3500);
  }
  function salvar() { D.salvar(db); render(); }
  function tabela(colunas, linhas, vazio) {
    if (!linhas.length) return '<p class="vazio">' + h(vazio || 'Nada por aqui.') + '</p>';
    return '<div class="tabela"><table><thead><tr>' +
      colunas.map((c) => '<th class="' + (c.num ? 'num' : '') + '">' + h(c.t) + '</th>').join('') +
      '</tr></thead><tbody>' +
      linhas.map((l) => '<tr>' + l.map((v, i) => '<td class="' + (colunas[i].num ? 'num' : '') + '">' + v + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div>';
  }
  function listaItens() {
    return '<datalist id="dl-itens">' + db.itens.map((i) => '<option value="' + h(i.nome) + '">').join('') + '</datalist>';
  }
  function listaDisciplinas() {
    return '<datalist id="dl-disc">' + D.disciplinas(db).map((d) => '<option value="' + h(d) + '">').join('') + '</datalist>';
  }

  // Modal genérico: corpo em HTML, ao salvar chama aoSalvar(form). Se devolver texto, mostra como erro.
  function modal(titulo, corpo, aoSalvar, rotuloOk) {
    const dlg = $('#modal');
    $('#modal-titulo').textContent = titulo;
    $('#modal-corpo').innerHTML = corpo;
    $('#modal-ok').textContent = rotuloOk || 'Salvar';
    const form = $('#modal-form');
    form.querySelector('button[value=cancelar]').onclick = null;
    form.onsubmit = (ev) => {
      if (ev.submitter && ev.submitter.value === 'cancelar') return;
      const erro = aoSalvar(form);
      if (typeof erro === 'string') { ev.preventDefault(); aviso(erro); }
    };
    dlg.showModal();
    const primeiro = dlg.querySelector('#modal-corpo input, #modal-corpo select');
    if (primeiro) primeiro.focus();
    return dlg;
  }
  function confirmar(titulo, texto, acao, rotulo) {
    modal(titulo, '<p>' + h(texto) + '</p>', () => { acao(); }, rotulo || 'Confirmar');
  }

  // ---------- abas ----------
  let abaAtual = 'painel';
  $$('#abas button').forEach((b) => b.addEventListener('click', () => irPara(b.dataset.aba)));
  function irPara(aba) {
    abaAtual = aba;
    $$('#abas button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === aba));
    $$('.aba').forEach((s) => s.classList.toggle('ativa', s.id === 'aba-' + aba));
    render();
    window.scrollTo(0, 0);
  }

  // ---------- PAINEL ----------
  function renderPainel() {
    const hj = D.hoje();
    const ate = D.somarDias(hj, db.config.horizonte);
    const ex = D.extrato(db, hj, ate);
    const faltam = ex.resumo.filter((r) => r.falta > 0);
    const venc = D.vencimentos(db, db.config.diasAlerta);
    const vencidos = venc.filter((v) => v.vencido);
    const abertas = D.manutencoesAbertas(db);
    const atrasadas = D.manutencoesAtrasadas(db);
    const semPap = ex.aulas.filter((a) => a.semPap);

    const card = (num, rot, classe, aba) => '<div class="card ' + classe + '" data-ir="' + aba + '"><div class="num">' + num + '</div><div class="rot">' + h(rot) + '</div></div>';
    $('#painel-cards').innerHTML =
      card(ex.aulas.length, 'aulas práticas nos próximos ' + db.config.horizonte + ' dias', 'ok', 'calendario') +
      card(faltam.length, 'itens faltando para essas aulas', faltam.length ? 'erro' : 'ok', 'extrato') +
      card(venc.length, 'lotes vencidos ou vencendo em ' + db.config.diasAlerta + ' dias', vencidos.length ? 'erro' : venc.length ? 'alerta' : 'ok', 'vencimentos') +
      card(abertas.length, 'equipamentos em manutenção' + (atrasadas.length ? ' (' + atrasadas.length + ' atrasado' + (atrasadas.length > 1 ? 's' : '') + ')' : ''), atrasadas.length ? 'erro' : abertas.length ? 'alerta' : 'ok', 'manutencao');

    $('#painel-aulas').innerHTML = ex.aulas.length
      ? '<ul class="lista-simples">' + ex.aulas.map((a) => '<li><b style="min-width:110px">' + h(dataLonga(a.aula.data)) + '</b><span style="flex:1">' + h(a.aula.disciplina) + (a.aula.turma ? ' <small class="ajuda">' + h(a.aula.turma) + '</small>' : '') + '</span>' +
        (a.semPap ? tag('sem PAP', 'neutra') : a.faltas ? tag(a.faltas + ' em falta', 'erro') : tag('completo', 'ok')) + '</li>').join('') + '</ul>'
      : '<p class="vazio">Nenhuma aula prática nos próximos ' + db.config.horizonte + ' dias. Vincule a planilha de datas na aba Calendário.</p>';

    const alertas = [];
    vencidos.forEach((v) => alertas.push(tag('vencido', 'erro') + ' ' + h(v.item.nome) + ': ' + fmt(v.lote.quantidade) + ' ' + h(v.item.unidade) + ' venceu em ' + D.br(v.lote.validade)));
    atrasadas.forEach((m) => alertas.push(tag('manutenção atrasada', 'erro') + ' ' + h((D.itemPorId(db, m.itemId) || {}).nome) + ': retorno previsto ' + D.br(m.previsao)));
    faltam.slice(0, 8).forEach((r) => alertas.push(tag('falta', 'erro') + ' ' + h(r.nome) + (r.semQuantidade ? ': não tem em estoque' : ': faltam ' + fmt(r.falta) + ' ' + h(r.unidade)) + ', precisa até ' + D.br(r.primeiraFalta)));
    venc.filter((v) => !v.vencido).slice(0, 8).forEach((v) => alertas.push(tag('vence em ' + v.dias + 'd', 'alerta') + ' ' + h(v.item.nome) + ': ' + fmt(v.lote.quantidade) + ' ' + h(v.item.unidade) + ' em ' + D.br(v.lote.validade)));
    semPap.forEach((a) => alertas.push(tag('sem PAP', 'neutra') + ' ' + h(a.aula.disciplina) + ' em ' + D.br(a.aula.data) + ' não tem PAP cadastrada'));
    $('#painel-alertas').innerHTML = alertas.length ? '<ul class="lista-simples">' + alertas.map((a) => '<li><span>' + a + '</span></li>').join('') + '</ul>' : '<p class="vazio">Tudo em ordem.</p>';
  }
  $('#aba-painel').addEventListener('click', (e) => {
    const c = e.target.closest('[data-ir]');
    if (c) irPara(c.dataset.ir);
  });

  // ---------- EXTRATO ----------
  function periodoPadrao() {
    if (!$('#ext-de').value) $('#ext-de').value = D.hoje();
    if (!$('#ext-ate').value) $('#ext-ate').value = D.somarDias(D.hoje(), db.config.horizonte);
  }
  function extratoAtual() {
    periodoPadrao();
    let de = $('#ext-de').value, ate = $('#ext-ate').value;
    if (ate < de) [de, ate] = [ate, de];
    return D.extrato(db, de, ate);
  }
  function renderExtrato() {
    const ex = extratoAtual();
    const faltam = ex.resumo.filter((r) => r.falta > 0);
    let html = '<div class="bloco"><h3>Resumo do período: ' + D.br(ex.de) + ' a ' + D.br(ex.ate) + '</h3>' +
      '<p class="ajuda">' + ex.aulas.length + ' aula(s) prática(s). ' +
      (faltam.length ? '<b style="color:var(--erro)">' + faltam.length + ' item(ns) precisam ser providenciados.</b>' : 'Todo o material necessário está disponível.') +
      ' Insumos são descontados aula a aula (o que uma aula usa não fica para a próxima); equipamentos são reaproveitados.</p>';
    html += tabela(
      [{ t: 'Material' }, { t: 'Tipo' }, { t: 'Aulas', num: 1 }, { t: 'Necessário', num: 1 }, { t: 'Estoque hoje', num: 1 }, { t: 'Situação' }, { t: 'Providenciar até' }],
      ex.resumo.map((r) => [
        h(r.nome), h(r.tipo), r.aulas, r.semQuantidade ? '<span class="ajuda">—</span>' : fmt(r.necessario) + ' ' + h(r.unidade), fmt(r.estoqueHoje) + ' ' + h(r.unidade),
        r.falta ? (r.semQuantidade ? tag('não tem', 'erro') : tag('faltam ' + fmt(r.falta), 'erro')) : tag('tem', 'ok'),
        r.primeiraFalta ? D.br(r.primeiraFalta) : '',
      ]), 'Nenhuma aula com PAP neste período.') + '<p class="ajuda">Quando a PAP não informa quantidade, o sistema só confere se o material existe em estoque (válido e fora da manutenção) no dia da aula.</p></div>';
    $('#extrato-resumo').innerHTML = html;

    $('#extrato-aulas').innerHTML = ex.aulas.map((a) => {
      const topo = '<div class="aula-topo"><span class="data">' + h(dataLonga(a.aula.data)) + '</span><span class="disc">' + h(a.aula.disciplina) + '</span>' +
        '<span class="det">' + h([a.aula.curso, a.aula.turma, a.aula.local].filter(Boolean).join(' · ')) + (a.paps.length ? '<br>' + h(a.paps.length + ' PAP(s): ' + a.paps.map((p) => p.nome).join(', ')) : '') + '</span><span class="espaco"></span>' +
        (a.semPap ? tag('sem PAP cadastrada', 'neutra') : a.faltas ? tag(a.faltas + ' material(is) em falta', 'erro') : tag('tudo disponível', 'ok')) + '</div>';
      if (a.semPap) return '<div class="aula">' + topo + '<p class="vazio">Cadastre a PAP de "' + h(a.aula.disciplina) + '" na aba PAPs para saber o que essa aula precisa.</p></div>';
      return '<div class="aula">' + topo + '<table><thead><tr><th style="width:28px">✓</th><th>Material para separar</th><th class="num">Necessário</th><th class="num">Em estoque no dia</th><th>Situação</th><th>Observação</th></tr></thead><tbody>' +
        a.linhas.map((l) => '<tr><td>☐</td><td>' + h(l.nome) + ' <small class="ajuda">' + h(l.tipo) + '</small></td><td class="num">' + (l.semQuantidade ? '<span class="ajuda">—</span>' : fmt(l.necessario) + ' ' + h(l.unidade)) + '</td><td class="num">' + fmt(l.disponivel) + ' ' + h(l.unidade) + '</td><td>' +
          (l.status === 'ok' ? tag('tem', 'ok') : l.status === 'parcial' ? tag('faltam ' + fmt(l.falta), 'alerta') : tag(l.semQuantidade ? 'não tem' : 'falta ' + fmt(l.falta), 'erro')) + '</td><td class="ajuda">' + h(l.nota) + '</td></tr>').join('') +
        '</tbody></table></div>';
    }).join('');
  }
  $('#ext-de').addEventListener('change', render);
  $('#ext-ate').addEventListener('change', render);
  $$('[data-periodo]').forEach((b) => b.addEventListener('click', () => {
    const hj = D.hoje();
    if (b.dataset.periodo === 'mes') {
      const [a, m] = hj.split('-').map(Number);
      $('#ext-de').value = D.iso(new Date(a, m, 1));
      $('#ext-ate').value = D.iso(new Date(a, m + 1, 0));
    } else {
      $('#ext-de').value = hj;
      $('#ext-ate').value = D.somarDias(hj, Number(b.dataset.periodo));
    }
    render();
  }));
  $('#ext-imprimir').addEventListener('click', () => window.print());
  $('#ext-exportar').addEventListener('click', () => X.exportarExtrato(db, extratoAtual()));

  // ---------- CALENDÁRIO ----------
  // Guarda o "atalho" para a planilha do usuário (Chrome/Edge), para poder reler sem escolher de novo.
  const IDB = {
    abrir() {
      return new Promise((ok, erro) => {
        const r = indexedDB.open('gestao-insumos-aulas', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('arquivos');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => erro(r.error);
      });
    },
    async get(k) {
      const banco = await IDB.abrir();
      return new Promise((ok) => { const r = banco.transaction('arquivos').objectStore('arquivos').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
    },
    async set(k, v) {
      const banco = await IDB.abrir();
      return new Promise((ok) => { const t = banco.transaction('arquivos', 'readwrite'); t.objectStore('arquivos').put(v, k); t.oncomplete = ok; t.onerror = ok; });
    },
  };
  const temAcessoArquivo = 'showOpenFilePicker' in window;

  function aplicarCalendario(buffer, nome) {
    try {
      const r = X.importarCalendario(db, X.lerArquivo(buffer), nome);
      salvar();
      aviso(r.aulas + ' aula(s) lida(s) de "' + nome + '"' + (r.ignoradas ? ', ' + r.ignoradas + ' linha(s) sem data/disciplina ignorada(s)' : ''));
    } catch (e) {
      aviso(e.message);
    }
  }
  async function recarregarVinculada(silencioso) {
    if (!temAcessoArquivo) return false;
    const handle = await IDB.get('calendario');
    if (!handle) { if (!silencioso) aviso('Nenhuma planilha vinculada ainda.'); return false; }
    let perm = await handle.queryPermission({ mode: 'read' });
    if (perm !== 'granted') {
      if (silencioso) { $('#cal-status').textContent = 'Clique em "Recarregar planilha" para ler "' + handle.name + '" de novo.'; return false; }
      perm = await handle.requestPermission({ mode: 'read' });
    }
    if (perm !== 'granted') { aviso('Sem permissão para ler a planilha.'); return false; }
    const f = await handle.getFile();
    aplicarCalendario(await f.arrayBuffer(), f.name);
    return true;
  }
  $('#cal-vincular').addEventListener('click', async () => {
    if (!temAcessoArquivo) { $('#cal-arquivo').click(); return; }
    try {
      const [handle] = await window.showOpenFilePicker({ types: [{ description: 'Planilhas', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'], 'application/vnd.ms-excel': ['.xls'], 'text/csv': ['.csv'] } }] });
      await IDB.set('calendario', handle);
      const f = await handle.getFile();
      aplicarCalendario(await f.arrayBuffer(), f.name);
    } catch (e) { if (e.name !== 'AbortError') aviso(e.message); }
  });
  $('#cal-recarregar').addEventListener('click', async () => {
    if (!temAcessoArquivo) { $('#cal-arquivo').click(); return; }
    try { await recarregarVinculada(false); } catch (e) { aviso(e.message); }
  });
  $('#cal-arquivo').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (f) aplicarCalendario(await f.arrayBuffer(), f.name);
    e.target.value = '';
  });
  $('#cal-passadas').addEventListener('change', render);

  function renderCalendario() {
    const info = db.calendarioInfo || {};
    if (!$('#cal-status').dataset.fixo) {
      $('#cal-status').textContent = info.arquivo ? 'Última leitura: "' + info.arquivo + '" em ' + new Date(info.atualizado).toLocaleString('pt-BR') : 'Nenhuma planilha lida ainda.';
    }
    if (!temAcessoArquivo) $('#cal-vincular').textContent = 'Escolher planilha';
    const hj = D.hoje();
    const aulas = db.aulas.filter((a) => $('#cal-passadas').checked || a.data >= hj).sort((a, b) => (a.data + a.disciplina).localeCompare(b.data + b.disciplina));
    const meses = new Map();
    aulas.forEach((a) => {
      const k = a.data.slice(0, 7);
      if (!meses.has(k)) meses.set(k, []);
      meses.get(k).push(a);
    });
    const nomeMes = (k) => { const [a, m] = k.split('-').map(Number); const s = new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1); };
    $('#cal-lista').innerHTML = aulas.length ? [...meses].map(([k, lista]) => '<div class="bloco"><h3>' + h(nomeMes(k)) + '</h3>' + tabela(
      [{ t: 'Data' }, { t: 'Curso' }, { t: 'Disciplina' }, { t: 'PAP' }, { t: 'Turma' }, { t: 'Local' }, { t: 'PAP no sistema' }, { t: '' }],
      lista.map((a) => {
        const paps = D.papsDaAula(db, a);
        return [h(dataLonga(a.data)), h(a.curso), h(a.disciplina), h(a.pap), h(a.turma), h(a.local),
          paps.length ? tag(paps.length + ' PAP(s)', 'ok') : tag('não cadastrada', 'neutra'),
          a.origem === 'manual' ? '<button class="link" data-aula-editar="' + a.id + '">editar</button><button class="link perigo" data-aula-excluir="' + a.id + '">excluir</button>' : '<small class="ajuda">da planilha</small>'];
      })) + '</div>').join('') : '<p class="vazio">Nenhuma aula. Vincule sua planilha de datas ou adicione uma aula manual.</p>';
  }
  function editarAula(aula) {
    const a = aula || { data: D.hoje(), curso: '', disciplina: '', pap: '', turma: '', local: '' };
    modal(aula ? 'Editar aula' : 'Nova aula manual',
      listaCursos() + listaDisciplinas() +
      '<p class="ajuda">Aulas da planilha se atualizam sozinhas ao recarregar. Use esta opção só para aulas avulsas.</p>' +
      '<div class="linha-campos"><div class="campo"><label>Data</label><input type="date" name="data" required value="' + h(a.data) + '"></div>' +
      '<div class="campo"><label>Turma</label><input name="turma" value="' + h(a.turma) + '"></div></div>' +
      '<div class="campo"><label>Curso</label><input name="curso" list="dl-cursos" value="' + h(a.curso) + '"></div>' +
      '<div class="campo"><label>Disciplina</label><input name="disciplina" list="dl-disc" required value="' + h(a.disciplina) + '"></div>' +
      '<div class="campo"><label>PAP (opcional: em branco usa todas as PAPs da disciplina)</label><input name="pap" value="' + h(a.pap) + '"></div>' +
      '<div class="campo"><label>Local</label><input name="local" value="' + h(a.local) + '"></div>',
      (f) => {
        const novo = { data: f.data.value, curso: f.curso.value.trim(), disciplina: f.disciplina.value.trim(), pap: f.pap.value.trim(), turma: f.turma.value.trim(), local: f.local.value.trim() };
        if (!novo.data || !novo.disciplina) return 'Informe data e disciplina.';
        if (aula) Object.assign(aula, novo); else db.aulas.push(Object.assign({ id: D.novoId(), origem: 'manual' }, novo));
        salvar();
      });
  }
  $('#cal-nova').addEventListener('click', () => editarAula(null));
  $('#cal-lista').addEventListener('click', (e) => {
    const ed = e.target.dataset.aulaEditar, ex = e.target.dataset.aulaExcluir;
    if (ed) editarAula(db.aulas.find((a) => a.id === ed));
    if (ex) confirmar('Excluir aula', 'Excluir esta aula manual?', () => { db.aulas = db.aulas.filter((a) => a.id !== ex); salvar(); }, 'Excluir');
  });

  // ---------- PAPs ----------
  function listaCursos() {
    return '<datalist id="dl-cursos">' + D.cursos(db).map((c) => '<option value="' + h(c) + '">').join('') + '</datalist>';
  }
  function renderPaps() {
    const busca = D.norm($('#pap-busca').value);
    const selCurso = $('#pap-curso');
    const cursos = D.cursos(db);
    const atual = selCurso.value;
    selCurso.innerHTML = '<option value="">Todos os cursos</option>' + cursos.map((c) => '<option' + (c === atual ? ' selected' : '') + '>' + h(c) + '</option>').join('');
    if (!db.paps.length) {
      $('#pap-lista').innerHTML = '<div class="bloco"><p>Importe a planilha de cada curso com as colunas <b>Disciplina</b>, <b>Código da PAP</b> e <b>Material</b> (as outras colunas são ignoradas). ' +
        'A disciplina e o código só precisam aparecer na primeira linha de cada bloco. Também dá para importar as PAPs em PDF ou cadastrar uma a uma.</p></div>';
      return;
    }
    const nomeItem = (id) => (D.itemPorId(db, id) || {}).nome || '';
    const paps = db.paps.filter((p) => (!selCurso.value || p.curso === selCurso.value) &&
      (!busca || D.norm([p.curso, p.disciplina, p.nome].concat(p.itens.map((x) => nomeItem(x.itemId))).join(' ')).includes(busca)));
    // agrupa curso -> disciplina
    const grupos = new Map();
    paps.forEach((p) => {
      const k = (p.curso || '') + '\u0000' + p.disciplina;
      if (!grupos.has(k)) grupos.set(k, { curso: p.curso || '', disciplina: p.disciplina, paps: [] });
      grupos.get(k).paps.push(p);
    });
    const ordenados = [...grupos.values()].sort((a, b) => (a.curso + a.disciplina).localeCompare(b.curso + b.disciplina, 'pt-BR'));
    const hj = D.hoje();
    let cursoAnt = null, html = '';
    ordenados.forEach((g) => {
      if (g.curso !== cursoAnt) { html += '<h2 class="titulo-curso">' + h(g.curso || 'Sem curso') + '</h2>'; cursoAnt = g.curso; }
      g.paps.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
      const mats = D.materiaisDasPaps(db, g.paps);
      const aberta = abertas.has(g.curso + '|' + g.disciplina) || !!busca;
      html += '<div class="pap"><div class="pap-topo"><button class="link" data-disc-abrir="' + h(g.curso + '|' + g.disciplina) + '">' + (aberta ? '▾' : '▸') + '</button><span class="disc">' + h(g.disciplina) + '</span>' +
        '<span class="nome">' + g.paps.length + ' PAP(s) · ' + mats.length + ' material(is)</span><span class="espaco"></span>' +
        '<span class="chips">' + g.paps.map((p) => '<button class="chip" data-pap-editar="' + p.id + '" title="Editar ' + h(p.nome) + '">' + h(p.nome) + '</button>').join('') + '</span></div>' +
        (aberta ? '<table><thead><tr><th>Material (lista da disciplina)</th><th>Tipo</th><th>Em estoque hoje</th><th>PAPs</th></tr></thead><tbody>' +
          mats.map((m) => { const it = D.itemPorId(db, m.itemId) || {}; const est = D.disponivelEm(db, m.itemId, hj);
            return '<tr><td>' + h(it.nome) + (m.quantidade != null ? ' <small class="ajuda">(' + fmt(m.quantidade) + ' ' + h(it.unidade) + ')</small>' : '') + '</td><td>' + h(it.tipo) + '</td><td>' + (est > 0 ? fmt(est) + ' ' + h(it.unidade) : tag('não tem', 'erro')) + '</td><td class="ajuda">' + h(m.paps.join(', ')) + '</td></tr>'; }).join('') +
          '</tbody></table>' : '') + '</div>';
    });
    $('#pap-lista').innerHTML = html || '<p class="vazio">Nada encontrado.</p>';
  }
  const abertas = new Set();
  function linhaItemPap(nome, qtd) {
    return '<div class="linha-item"><input name="item" list="dl-itens" placeholder="Material" value="' + h(nome) + '"><input name="qtd" type="number" step="any" min="0" placeholder="Qtd (opc.)" value="' + h(qtd == null ? '' : qtd) + '"><button type="button" class="link perigo" data-remover-linha>✕</button></div>';
  }
  function salvarPap(pap, dados) {
    // mesmo curso + disciplina + código substitui a PAP existente
    const chave = (p) => D.norm(p.curso) + '|' + D.norm(p.disciplina) + '|' + D.norm(p.nome);
    if (pap) { Object.assign(pap, dados); return; }
    const igual = db.paps.find((p) => chave(p) === chave(dados));
    if (igual) Object.assign(igual, dados); else db.paps.push(Object.assign({ id: D.novoId() }, dados));
  }
  function itensDeNomes(nomes, qtds) {
    const itens = [];
    nomes.forEach((n, i) => {
      if (!String(n).trim()) return;
      const it = D.garantirItem(db, n);
      const q = qtds && D.num(qtds[i]) > 0 ? D.num(qtds[i]) : null;
      const ja = itens.find((x) => x.itemId === it.id);
      if (ja) { if (q != null) ja.quantidade = (ja.quantidade || 0) + q; } else itens.push({ itemId: it.id, quantidade: q });
    });
    return itens;
  }
  function editarPap(pap, copia) {
    const p = pap || { curso: $('#pap-curso').value || '', disciplina: '', nome: '', itens: [] };
    const linhas = p.itens.map((x) => linhaItemPap((D.itemPorId(db, x.itemId) || {}).nome, x.quantidade)).join('') + linhaItemPap('', '');
    const dlg = modal(pap && !copia ? 'Editar PAP' : 'Nova PAP',
      listaCursos() + listaDisciplinas() + listaItens() +
      '<div class="linha-campos"><div class="campo"><label>Curso</label><input name="curso" list="dl-cursos" value="' + h(p.curso) + '"></div>' +
      '<div class="campo"><label>Código da PAP</label><input name="nome" value="' + h(copia ? p.nome + ' (cópia)' : p.nome) + '" placeholder="Ex.: PAP 03"></div></div>' +
      '<div class="campo"><label>Disciplina</label><input name="disciplina" list="dl-disc" required value="' + h(p.disciplina) + '"></div>' +
      '<label>Materiais (quantidade é opcional)</label>' +
      '<div class="itens-pap" id="pap-itens" style="margin-top:6px">' + linhas + '</div>' +
      '<button type="button" class="sec" id="pap-mais">+ material</button>' +
      (pap && !copia ? ' <button type="button" class="perigo" id="pap-excluir">Excluir PAP</button>' : ''),
      (f) => {
        const disciplina = f.disciplina.value.trim();
        if (!disciplina) return 'Informe a disciplina.';
        const itens = itensDeNomes([...f.querySelectorAll('[name=item]')].map((x) => x.value), [...f.querySelectorAll('[name=qtd]')].map((x) => x.value));
        salvarPap(pap && !copia ? pap : null, { curso: f.curso.value.trim(), disciplina, nome: f.nome.value.trim() || disciplina, itens });
        salvar();
      });
    dlg.querySelector('#pap-mais').onclick = () => dlg.querySelector('#pap-itens').insertAdjacentHTML('beforeend', linhaItemPap('', ''));
    dlg.querySelector('#pap-itens').onclick = (e) => { if (e.target.dataset.removerLinha != null) e.target.parentElement.remove(); };
    const ex = dlg.querySelector('#pap-excluir');
    if (ex) ex.onclick = () => { dlg.close(); confirmar('Excluir PAP', 'Excluir a PAP "' + pap.nome + '"? Os materiais continuam no inventário.', () => { db.paps = db.paps.filter((x) => x.id !== pap.id); salvar(); }, 'Excluir'); };
  }
  $('#pap-nova').addEventListener('click', () => editarPap(null));
  $('#pap-busca').addEventListener('input', render);
  $('#pap-curso').addEventListener('change', render);
  $('#pap-lista').addEventListener('click', (e) => {
    const alvo = e.target.closest('[data-pap-editar],[data-disc-abrir]');
    if (!alvo) return;
    const d = alvo.dataset;
    if (d.papEditar) editarPap(db.paps.find((p) => p.id === d.papEditar));
    if (d.discAbrir != null) { abertas.has(d.discAbrir) ? abertas.delete(d.discAbrir) : abertas.add(d.discAbrir); render(); }
  });
  $('#pap-arquivo').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let wb;
    try { wb = X.lerArquivo(await f.arrayBuffer()); } catch (err) { aviso(err.message); return; }
    const sugestao = wb.SheetNames.length === 1 && !/^(planilha|sheet|plan)\s*\d*$/i.test(wb.SheetNames[0]) ? wb.SheetNames[0] : f.name.replace(/\.(xlsx|xls|csv)$/i, '');
    modal('Importar planilha do curso', listaCursos() +
      '<p class="ajuda">Arquivo: <b>' + h(f.name) + '</b>. São lidas só as colunas <b>Disciplina</b>, <b>Código da PAP</b> e <b>Material</b>. ' +
      'Reimportar um curso substitui todas as PAPs dele. Se o arquivo tiver uma aba por curso (ou uma coluna Curso), cada aba vira um curso e o nome abaixo é ignorado.</p>' +
      '<div class="campo"><label>Curso</label><input name="curso" list="dl-cursos" required value="' + h(sugestao) + '"></div>',
      (form) => {
        try {
          const r = X.importarPaps(db, wb, form.curso.value.trim());
          salvar();
          aviso('Curso ' + r.cursos.join(', ') + ': ' + r.disciplinas + ' disciplina(s), ' + r.paps + ' PAP(s), ' + r.linhas + ' material(is) lido(s).');
        } catch (err) { return err.message; }
      }, 'Importar');
  });
  $('#pap-pdf').addEventListener('change', async (e) => {
    const arquivos = [...e.target.files];
    e.target.value = '';
    const fila = [];
    for (const f of arquivos) {
      try {
        (await window.PdfPaps.lerPapsPdf(await f.arrayBuffer(), f.name)).forEach((p) => fila.push(Object.assign({ arquivo: f.name }, p)));
      } catch (err) { aviso(f.name + ': ' + err.message); }
    }
    revisarPdf(fila, 0, 0);
  });
  function revisarPdf(fila, i, salvas) {
    if (i >= fila.length) { if (fila.length) aviso(salvas + ' PAP(s) salva(s) a partir de PDF.'); return; }
    const p = fila[i];
    const cursoPadrao = p.curso || $('#pap-curso').value || (fila[i - 1] && fila[i - 1].cursoFinal) || '';
    const dlg = modal('Revisar PAP do PDF (' + (i + 1) + ' de ' + fila.length + ')', listaCursos() + listaDisciplinas() +
      '<p class="ajuda">Arquivo: <b>' + h(p.arquivo) + '</b>. Confira o que foi lido e corrija se precisar' + (p.materiais.length ? '' : ' (não encontrei a lista de materiais: cole abaixo)') + '.</p>' +
      '<div class="linha-campos"><div class="campo"><label>Curso</label><input name="curso" list="dl-cursos" value="' + h(cursoPadrao) + '"></div>' +
      '<div class="campo"><label>Código da PAP</label><input name="codigo" value="' + h(p.codigo) + '"></div></div>' +
      '<div class="campo"><label>Disciplina</label><input name="disciplina" list="dl-disc" value="' + h(p.disciplina) + '"></div>' +
      '<div class="campo"><label>Materiais (um por linha)</label><textarea name="materiais" rows="12">' + h(p.materiais.join('\n')) + '</textarea></div>',
      (f) => {
        const disciplina = f.disciplina.value.trim();
        if (!disciplina) return 'Informe a disciplina.';
        const nomes = f.materiais.value.split('\n').map((x) => x.trim()).filter(Boolean);
        p.cursoFinal = f.curso.value.trim();
        salvarPap(null, { curso: p.cursoFinal, disciplina, nome: f.codigo.value.trim() || disciplina, itens: itensDeNomes(nomes) });
        salvar();
        setTimeout(() => revisarPdf(fila, i + 1, salvas + 1), 0);
      }, i + 1 < fila.length ? 'Salvar e próximo' : 'Salvar');
    dlg.querySelector('.modal-acoes button[value=cancelar]').onclick = () => setTimeout(() => revisarPdf(fila, i + 1, salvas), 0);
  }

  // ---------- INVENTÁRIO ----------
  function renderInventario() {
    const filtro = $('#inv-filtro').value, busca = D.norm($('#inv-busca').value);
    const hj = D.hoje();
    const itens = db.itens.filter((i) => (!filtro || i.tipo === filtro) && (!busca || D.norm(i.nome + ' ' + i.local).includes(busca)))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    $('#inv-lista').innerHTML = tabela(
      [{ t: 'Item' }, { t: 'Tipo' }, { t: 'Local' }, { t: 'Estoque', num: 1 }, { t: 'Disponível hoje', num: 1 }, { t: 'Próx. validade' }, { t: '' }],
      itens.map((i) => {
        const total = D.estoqueTotal(db, i.id);
        const disp = D.disponivelEm(db, i.id, hj);
        const lotes = db.lotes.filter((l) => l.itemId === i.id && l.validade).sort(D.ordemValidade);
        const prox = lotes[0];
        const fora = i.tipo === 'equipamento' ? D.emManutencao(db, i.id, hj) : 0;
        let val = '';
        if (prox) {
          const d = D.diasEntre(hj, prox.validade);
          val = D.br(prox.validade) + ' ' + (d < 0 ? tag('vencido', 'erro') : d <= db.config.diasAlerta ? tag(d + 'd', 'alerta') : '');
        }
        return [h(i.nome) + (i.obs ? '<br><small class="ajuda">' + h(i.obs) + '</small>' : ''), h(i.tipo), h(i.local),
          fmt(total) + ' ' + h(i.unidade),
          (disp < total ? '<b style="color:var(--alerta)">' + fmt(disp) + '</b>' : fmt(disp)) + (fora ? '<br><small class="ajuda">' + fmt(fora) + ' em manutenção</small>' : ''),
          val,
          '<button class="link" data-inv-lotes="' + i.id + '">' + (i.tipo === 'insumo' ? 'lotes' : 'ajustar') + '</button><button class="link" data-inv-editar="' + i.id + '">editar</button><button class="link perigo" data-inv-excluir="' + i.id + '">excluir</button>'];
      }), db.itens.length ? 'Nada encontrado.' : 'Inventário vazio. Dê entrada numa remessa, cadastre itens ou importe sua planilha de inventário.');
    $('#inv-movs').innerHTML = tabela([{ t: 'Data' }, { t: 'Item' }, { t: 'Tipo' }, { t: 'Qtd', num: 1 }, { t: 'Motivo' }],
      db.movs.slice(0, 30).map((m) => [D.br(m.data), h((D.itemPorId(db, m.itemId) || {}).nome), m.tipo === 'entrada' ? tag('entrada', 'ok') : m.tipo === 'baixa' ? tag('baixa', 'erro') : tag('ajuste', 'neutra'), fmt(m.quantidade), h(m.motivo)]),
      'Nenhuma movimentação ainda.');
  }
  function linhaRemessa() {
    return '<div class="linha-item" style="grid-template-columns:1fr 80px 140px 34px"><input name="item" list="dl-itens" placeholder="Item"><input name="qtd" type="number" step="any" min="0" placeholder="Qtd"><input name="validade" type="date" title="Validade (deixe em branco se não tiver)"><button type="button" class="link perigo" data-remover-linha>✕</button></div>';
  }
  function remessa() {
    const dlg = modal('Entrada de remessa', listaItens() +
      '<div class="linha-campos"><div class="campo"><label>Data de chegada</label><input type="date" name="data" value="' + D.hoje() + '"></div>' +
      '<div class="campo"><label>Nota fiscal / fornecedor</label><input name="obs" placeholder="Opcional"></div></div>' +
      '<label>Itens (item · quantidade · validade, se tiver)</label><div class="itens-pap" id="rem-itens" style="margin-top:6px">' + linhaRemessa() + linhaRemessa() + linhaRemessa() + '</div>' +
      '<button type="button" class="sec" id="rem-mais">+ linha</button>',
      (f) => {
        const nomes = [...f.querySelectorAll('[name=item]')], qtds = [...f.querySelectorAll('[name=qtd]')], vals = [...f.querySelectorAll('[name=validade]')];
        const linhas = nomes.map((n, i) => ({ nome: n.value.trim(), quantidade: qtds[i].value, validade: vals[i].value, tipo: vals[i].value ? 'insumo' : '' }))
          .filter((l) => l.nome && D.num(l.quantidade) > 0)
          .map((l) => Object.assign(l, { tipo: l.tipo || 'insumo' }));
        if (!linhas.length) return 'Preencha pelo menos um item com quantidade.';
        const criados = D.entradaRemessa(db, linhas, f.obs.value.trim() ? 'Remessa: ' + f.obs.value.trim() : 'Remessa', f.data.value);
        salvar();
        aviso(linhas.length + ' item(ns) lançado(s).' + (criados.length ? ' Novos itens criados: ' + criados.join(', ') : ''));
      }, 'Dar entrada');
    dlg.querySelector('#rem-mais').onclick = () => dlg.querySelector('#rem-itens').insertAdjacentHTML('beforeend', linhaRemessa());
    dlg.querySelector('#rem-itens').onclick = (e) => { if (e.target.dataset.removerLinha != null) e.target.parentElement.remove(); };
  }
  function editarItem(item) {
    const i = item || { nome: '', tipo: 'insumo', unidade: 'un', local: '', obs: '' };
    modal(item ? 'Editar item' : 'Novo item',
      '<div class="campo"><label>Nome</label><input name="nome" required value="' + h(i.nome) + '"></div>' +
      '<div class="linha-campos"><div class="campo"><label>Tipo</label><select name="tipo"><option value="insumo"' + (i.tipo === 'insumo' ? ' selected' : '') + '>Insumo (tem validade, é consumido)</option><option value="equipamento"' + (i.tipo === 'equipamento' ? ' selected' : '') + '>Equipamento (sem validade, reaproveitado)</option></select></div>' +
      '<div class="campo"><label>Unidade</label><input name="unidade" value="' + h(i.unidade) + '"></div></div>' +
      '<div class="campo"><label>Local de guarda</label><input name="local" value="' + h(i.local) + '"></div>' +
      '<div class="campo"><label>Observação</label><input name="obs" value="' + h(i.obs) + '"></div>' +
      (item ? '' : '<div class="campo"><label>Quantidade em estoque agora (opcional)</label><input name="qtd" type="number" step="any" min="0"></div>'),
      (f) => {
        const nome = f.nome.value.trim();
        if (!nome) return 'Informe o nome.';
        const outro = D.itemPorNome(db, nome);
        if (outro && outro !== item) return 'Já existe um item com esse nome.';
        const dados = { nome, tipo: f.tipo.value, unidade: f.unidade.value.trim() || 'un', local: f.local.value.trim(), obs: f.obs.value.trim() };
        if (item) Object.assign(item, dados);
        else {
          const novo = Object.assign({ id: D.novoId() }, dados);
          db.itens.push(novo);
          if (D.num(f.qtd.value) > 0) D.ajustarEstoque(db, novo.id, D.num(f.qtd.value), 'Cadastro inicial');
        }
        salvar();
      });
  }
  function lotesDoItem(item) {
    const lotes = db.lotes.filter((l) => l.itemId === item.id).sort(D.ordemValidade);
    const hj = D.hoje();
    const corpo = (item.tipo === 'insumo'
      ? (lotes.length ? '<table><thead><tr><th class="num">Qtd</th><th>Validade</th><th>Entrada</th><th></th></tr></thead><tbody>' + lotes.map((l) => '<tr><td class="num">' + fmt(l.quantidade) + '</td><td>' + (l.validade ? D.br(l.validade) + (l.validade < hj ? ' ' + tag('vencido', 'erro') : '') : '<span class="ajuda">sem validade</span>') + '</td><td>' + D.br(l.entrada) + '</td><td><button type="button" class="link perigo" data-baixa="' + l.id + '">dar baixa</button></td></tr>').join('') + '</tbody></table>' : '<p class="vazio">Sem lotes em estoque.</p>')
      : '') +
      '<div class="campo" style="margin-top:14px"><label>Acertar estoque total (contagem física) de ' + h(item.nome) + '</label><input name="total" type="number" step="any" min="0" value="' + D.estoqueTotal(db, item.id) + '"></div>' +
      '<div class="campo"><label>Motivo</label><input name="motivo" placeholder="Ex.: contagem, consumo na aula, quebra"></div>';
    const dlg = modal((item.tipo === 'insumo' ? 'Lotes de ' : 'Estoque de ') + item.nome, corpo, (f) => {
      const total = D.num(f.total.value);
      if (total !== D.estoqueTotal(db, item.id)) D.ajustarEstoque(db, item.id, total, f.motivo.value.trim() || 'Ajuste de contagem');
      salvar();
    });
    dlg.querySelectorAll('[data-baixa]').forEach((b) => b.onclick = () => {
      const l = db.lotes.find((x) => x.id === b.dataset.baixa);
      D.baixarLote(db, b.dataset.baixa, null, l && l.validade && l.validade < hj ? 'Vencido' : 'Baixa manual');
      D.salvar(db);
      dlg.close();
      render();
      lotesDoItem(item);
    });
  }
  $('#inv-remessa').addEventListener('click', remessa);
  $('#inv-novo').addEventListener('click', () => editarItem(null));
  $('#inv-filtro').addEventListener('change', render);
  $('#inv-busca').addEventListener('input', render);
  $('#inv-lista').addEventListener('click', (e) => {
    const d = e.target.dataset;
    if (d.invEditar) editarItem(D.itemPorId(db, d.invEditar));
    if (d.invLotes) lotesDoItem(D.itemPorId(db, d.invLotes));
    if (d.invExcluir) {
      const it = D.itemPorId(db, d.invExcluir);
      const usos = db.paps.filter((p) => p.itens.some((x) => x.itemId === it.id)).length;
      confirmar('Excluir item', 'Excluir "' + it.nome + '" e todo o seu estoque?' + (usos ? ' Ele também sai de ' + usos + ' PAP(s).' : ''), () => { D.excluirItem(db, it.id); salvar(); }, 'Excluir');
    }
  });
  $('#inv-arquivo').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const r = X.importarInventario(db, X.lerArquivo(await f.arrayBuffer()));
      salvar();
      aviso(r.itens + ' item(ns) novo(s), ' + r.lotes + ' lançamento(s) de estoque.');
    } catch (err) { aviso(err.message); }
  });

  // ---------- VENCIMENTOS ----------
  function renderVencimentos() {
    $('#venc-dias').value = db.config.diasAlerta;
    const v = D.vencimentos(db, db.config.diasAlerta);
    const linha = (x) => [h(x.item.nome), fmt(x.lote.quantidade) + ' ' + h(x.item.unidade), D.br(x.lote.validade),
      x.vencido ? tag('venceu há ' + (-x.dias) + 'd', 'erro') : x.dias === 0 ? tag('vence hoje', 'erro') : tag('em ' + x.dias + ' dias', x.dias <= 15 ? 'erro' : 'alerta'),
      h(x.item.local), '<button class="link perigo" data-venc-baixa="' + x.lote.id + '">dar baixa</button>'];
    const cols = [{ t: 'Item' }, { t: 'Quantidade', num: 1 }, { t: 'Validade' }, { t: 'Situação' }, { t: 'Local' }, { t: '' }];
    const vencidos = v.filter((x) => x.vencido), vencendo = v.filter((x) => !x.vencido);
    $('#venc-lista').innerHTML =
      '<div class="bloco"><h3>Vencidos (' + vencidos.length + ')</h3><p class="ajuda">Ainda contam no estoque físico, mas o extrato já não os considera. Dê baixa ao descartar.</p>' + tabela(cols, vencidos.map(linha), 'Nenhum insumo vencido.') + '</div>' +
      '<div class="bloco"><h3>Vencem nos próximos ' + db.config.diasAlerta + ' dias (' + vencendo.length + ')</h3>' + tabela(cols, vencendo.map(linha), 'Nenhum insumo vencendo nesse prazo.') + '</div>';
  }
  $('#venc-dias').addEventListener('change', (e) => { db.config.diasAlerta = Math.max(1, D.num(e.target.value) || 60); salvar(); });
  $('#venc-lista').addEventListener('click', (e) => {
    const id = e.target.dataset.vencBaixa;
    if (!id) return;
    const l = db.lotes.find((x) => x.id === id);
    const it = D.itemPorId(db, l.itemId);
    confirmar('Dar baixa', 'Retirar ' + fmt(l.quantidade) + ' ' + it.unidade + ' de "' + it.nome + '" (validade ' + D.br(l.validade) + ') do estoque?', () => {
      D.baixarLote(db, id, null, l.validade < D.hoje() ? 'Vencido' : 'Retirado antes do vencimento');
      salvar();
    }, 'Dar baixa');
  });

  // ---------- MANUTENÇÃO ----------
  function renderManutencao() {
    const hj = D.hoje();
    const lista = $('#man-historico').checked ? db.manutencoes.slice().sort((a, b) => (b.saida || '').localeCompare(a.saida || '')) : D.manutencoesAbertas(db);
    $('#man-lista').innerHTML = tabela(
      [{ t: 'Equipamento' }, { t: 'Qtd', num: 1 }, { t: 'Saída' }, { t: 'Previsão de retorno' }, { t: 'Onde está' }, { t: 'Observação' }, { t: 'Situação' }, { t: '' }],
      lista.map((m) => {
        const it = D.itemPorId(db, m.itemId) || {};
        let sit;
        if (m.retorno) sit = tag('retornou ' + D.br(m.retorno), 'ok');
        else if (!m.previsao) sit = tag('sem previsão', 'alerta');
        else if (m.previsao < hj) sit = tag('atrasado ' + D.diasEntre(m.previsao, hj) + 'd', 'erro');
        else sit = tag('volta em ' + D.diasEntre(hj, m.previsao) + 'd', 'alerta');
        return [h(it.nome), fmt(m.quantidade), D.br(m.saida), D.br(m.previsao), h(m.destino), h(m.obs), sit,
          (m.retorno ? '' : '<button class="link" data-man-retorno="' + m.id + '">registrar retorno</button>') + '<button class="link" data-man-editar="' + m.id + '">editar</button><button class="link perigo" data-man-excluir="' + m.id + '">excluir</button>'];
      }), $('#man-historico').checked ? 'Nenhum registro.' : 'Nenhum equipamento fora para manutenção.');
  }
  function editarManutencao(reg) {
    const m = reg || { itemId: '', quantidade: 1, saida: D.hoje(), previsao: '', destino: '', obs: '', retorno: '' };
    const equip = db.itens.filter((i) => i.tipo === 'equipamento').sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    if (!equip.length) { aviso('Cadastre o equipamento no Inventário (tipo Equipamento) antes.'); return; }
    modal(reg ? 'Editar manutenção' : 'Saída para manutenção',
      '<div class="campo"><label>Equipamento</label><select name="item" required>' + equip.map((i) => '<option value="' + i.id + '"' + (i.id === m.itemId ? ' selected' : '') + '>' + h(i.nome) + ' (' + fmt(D.estoqueTotal(db, i.id)) + ')</option>').join('') + '</select></div>' +
      '<div class="linha-campos"><div class="campo"><label>Quantidade</label><input name="qtd" type="number" min="1" step="1" value="' + h(m.quantidade) + '"></div>' +
      '<div class="campo"><label>Data de saída</label><input name="saida" type="date" value="' + h(m.saida) + '"></div>' +
      '<div class="campo"><label>Previsão de retorno</label><input name="previsao" type="date" value="' + h(m.previsao) + '"></div></div>' +
      '<div class="campo"><label>Onde está (assistência, técnico, setor)</label><input name="destino" value="' + h(m.destino) + '"></div>' +
      '<div class="campo"><label>Observação</label><textarea name="obs" rows="2">' + h(m.obs) + '</textarea></div>' +
      (reg && reg.retorno ? '<div class="campo"><label>Data de retorno</label><input name="retorno" type="date" value="' + h(m.retorno) + '"></div>' : ''),
      (f) => {
        const dados = { itemId: f.item.value, quantidade: Math.max(1, D.num(f.qtd.value)), saida: f.saida.value, previsao: f.previsao.value, destino: f.destino.value.trim(), obs: f.obs.value.trim() };
        if (f.retorno) dados.retorno = f.retorno.value;
        if (reg) Object.assign(reg, dados); else db.manutencoes.push(Object.assign({ id: D.novoId(), retorno: '' }, dados));
        salvar();
      });
  }
  $('#man-nova').addEventListener('click', () => editarManutencao(null));
  $('#man-historico').addEventListener('change', render);
  $('#man-lista').addEventListener('click', (e) => {
    const d = e.target.dataset;
    const achar = (id) => db.manutencoes.find((m) => m.id === id);
    if (d.manEditar) editarManutencao(achar(d.manEditar));
    if (d.manRetorno) { achar(d.manRetorno).retorno = D.hoje(); salvar(); aviso('Retorno registrado.'); }
    if (d.manExcluir) confirmar('Excluir registro', 'Excluir este registro de manutenção?', () => { db.manutencoes = db.manutencoes.filter((m) => m.id !== d.manExcluir); salvar(); }, 'Excluir');
  });

  // ---------- DADOS ----------
  $('#dados-exportar').addEventListener('click', () => X.exportarBackup(db));
  $('#dados-importar').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const novo = X.restaurarBackup(X.lerArquivo(await f.arrayBuffer()));
      confirmar('Restaurar backup', 'Substituir todos os dados atuais pelo backup "' + f.name + '"? (' + novo.itens.length + ' itens, ' + novo.paps.length + ' PAPs, ' + novo.aulas.length + ' aulas)', () => { db = novo; salvar(); aviso('Backup restaurado.'); }, 'Restaurar');
    } catch (err) { aviso(err.message); }
  });
  $$('[data-modelo]').forEach((b) => b.addEventListener('click', () => X.baixarModelo(b.dataset.modelo)));
  $('#dados-exemplo').addEventListener('click', () => confirmar('Carregar exemplo', 'Isso substitui os dados atuais por dados fictícios de teste.', () => { db = window.Exemplo(); salvar(); irPara('painel'); }, 'Carregar'));
  $('#dados-limpar').addEventListener('click', () => confirmar('Apagar tudo', 'Apagar todos os dados deste navegador? Faça um backup antes.', () => { db = D.bancoVazio(); salvar(); }, 'Apagar'));

  // ---------- render ----------
  function render() {
    const fn = { painel: renderPainel, extrato: renderExtrato, calendario: renderCalendario, paps: renderPaps, inventario: renderInventario, vencimentos: renderVencimentos, manutencao: renderManutencao, dados: () => {} }[abaAtual];
    fn();
    // contadores nas abas
    const venc = D.vencimentos(db, db.config.diasAlerta).filter((v) => v.vencido).length;
    const atras = D.manutencoesAtrasadas(db).length;
    const cont = (aba, n) => {
      const b = $('#abas [data-aba="' + aba + '"]');
      const base = b.textContent.replace(/\d+$/, '').trim();
      b.innerHTML = h(base) + (n ? '<span class="contador">' + n + '</span>' : '');
    };
    cont('vencimentos', venc);
    cont('manutencao', atras);
  }

  render();
  // tenta reler a planilha vinculada ao abrir (se o navegador já tiver permissão)
  recarregarVinculada(true).catch(() => {});
})();
