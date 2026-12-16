/* Modelo de dados e regras do sistema.
 * Tudo aqui é independente da tela, para poder ser testado sozinho.
 *
 * Banco (salvo no navegador):
 *   itens        {id, nome, tipo: 'insumo'|'equipamento', unidade, local, obs}
 *   lotes        {id, itemId, quantidade, validade 'AAAA-MM-DD'|'', entrada, obs}
 *   paps         {id, curso, disciplina, nome (código da PAP), itens: [{itemId, quantidade|null}]}
 *                (quantidade null = a PAP só lista o material, sem quantidade)
 *   aulas        {id, data, curso, disciplina, pap, turma, local, origem: 'planilha'|'manual'}
 *   manutencoes  {id, itemId, quantidade, saida, previsao, destino, obs, retorno}
 *   movs         {id, data, itemId, tipo: 'entrada'|'baixa'|'ajuste', quantidade, motivo}
 */
(function (global) {
  'use strict';

  const CHAVE = 'gestao-insumos-aulas:v1';

  function bancoVazio() {
    return {
      versao: 1,
      config: { diasAlerta: 60, horizonte: 21 },
      itens: [], lotes: [], paps: [], aulas: [], manutencoes: [], movs: [],
      calendarioInfo: { arquivo: '', atualizado: '' },
    };
  }

  // ---------- utilidades ----------
  function novoId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function norm(s) {
    return String(s == null ? '' : s)
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function iso(d) {
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function hoje() { return iso(new Date()); }
  function somarDias(dataIso, dias) {
    const [a, m, d] = dataIso.split('-').map(Number);
    return iso(new Date(a, m - 1, d + dias));
  }
  function diasEntre(deIso, ateIso) {
    const [a1, m1, d1] = deIso.split('-').map(Number);
    const [a2, m2, d2] = ateIso.split('-').map(Number);
    return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000);
  }
  function br(dataIso) {
    if (!dataIso) return '';
    const [a, m, d] = dataIso.split('-');
    return d + '/' + m + '/' + a;
  }
  const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  function diaSemana(dataIso) {
    const [a, m, d] = dataIso.split('-').map(Number);
    return DIAS_SEMANA[new Date(a, m - 1, d).getDay()];
  }
  function num(v) {
    if (typeof v === 'number') return v;
    const n = parseFloat(String(v == null ? '' : v).replace(/\./g, '').replace(',', '.'));
    return isNaN(n) ? 0 : n;
  }
  function arred(n) { return Math.round(n * 1000) / 1000; }

  // ---------- persistência ----------
  function carregar() {
    try {
      const txt = global.localStorage && global.localStorage.getItem(CHAVE);
      if (!txt) return bancoVazio();
      return Object.assign(bancoVazio(), JSON.parse(txt));
    } catch (e) {
      console.error('Falha ao ler dados salvos', e);
      return bancoVazio();
    }
  }
  function salvar(db) {
    global.localStorage.setItem(CHAVE, JSON.stringify(db));
  }

  // ---------- itens ----------
  function itemPorId(db, id) { return db.itens.find((i) => i.id === id); }
  function itemPorNome(db, nome) {
    const n = norm(nome);
    return db.itens.find((i) => norm(i.nome) === n);
  }
  function garantirItem(db, nome, dados) {
    if (dados) {
      dados = Object.assign({}, dados);
      Object.keys(dados).forEach((k) => { if (dados[k] == null || dados[k] === '') delete dados[k]; });
    }
    let it = itemPorNome(db, nome);
    if (!it) {
      it = Object.assign({ id: novoId(), nome: String(nome).trim(), tipo: 'insumo', unidade: 'un', local: '', obs: '' }, dados || {});
      it.nome = String(nome).trim();
      db.itens.push(it);
    } else if (dados) {
      if (dados.tipo) it.tipo = dados.tipo;
      if (dados.unidade && (!it.unidade || it.unidade === 'un')) it.unidade = dados.unidade;
      if (dados.local && !it.local) it.local = dados.local;
    }
    return it;
  }
  function estoqueTotal(db, itemId) {
    return arred(db.lotes.filter((l) => l.itemId === itemId).reduce((s, l) => s + num(l.quantidade), 0));
  }
  function emManutencao(db, itemId, naData) {
    // quantidade fora (em manutenção) na data informada
    return db.manutencoes
      .filter((m) => m.itemId === itemId && !m.retorno)
      // sem data: tudo que está fora agora. Com data: saiu até a data e ainda não tem retorno previsto até ela.
      .filter((m) => !naData || ((!m.saida || m.saida <= naData) && (!m.previsao || m.previsao > naData)))
      .reduce((s, m) => s + num(m.quantidade), 0);
  }
  // Insumo: o que existe e ainda está na validade na data.
  // Equipamento: o que existe menos o que está fora para manutenção na data.
  function disponivelEm(db, itemId, dataIso) {
    const it = itemPorId(db, itemId);
    if (!it) return 0;
    if (it.tipo === 'equipamento') {
      return Math.max(0, estoqueTotal(db, itemId) - emManutencao(db, itemId, dataIso));
    }
    return arred(db.lotes
      .filter((l) => l.itemId === itemId && (!l.validade || l.validade >= dataIso))
      .reduce((s, l) => s + num(l.quantidade), 0));
  }

  // ---------- movimentações ----------
  function registrarMov(db, itemId, tipo, quantidade, motivo, data) {
    db.movs.unshift({ id: novoId(), data: data || hoje(), itemId, tipo, quantidade: arred(quantidade), motivo: motivo || '' });
    if (db.movs.length > 2000) db.movs.length = 2000;
  }
  function entradaRemessa(db, linhas, obs, data) {
    // linhas: [{nome, quantidade, validade, tipo, unidade}]
    const criados = [];
    linhas.forEach((ln) => {
      if (!ln.nome || !(num(ln.quantidade) > 0)) return;
      const existia = !!itemPorNome(db, ln.nome);
      const it = garantirItem(db, ln.nome, existia ? null : { tipo: ln.tipo || 'insumo', unidade: ln.unidade || 'un' });
      if (!existia) criados.push(it.nome);
      db.lotes.push({ id: novoId(), itemId: it.id, quantidade: num(ln.quantidade), validade: ln.validade || '', entrada: data || hoje(), obs: obs || '' });
      registrarMov(db, it.id, 'entrada', num(ln.quantidade), obs || 'Remessa', data);
    });
    return criados;
  }
  function baixarLote(db, loteId, quantidade, motivo) {
    const l = db.lotes.find((x) => x.id === loteId);
    if (!l) return;
    const q = quantidade == null ? num(l.quantidade) : Math.min(num(quantidade), num(l.quantidade));
    l.quantidade = arred(num(l.quantidade) - q);
    registrarMov(db, l.itemId, 'baixa', q, motivo || 'Baixa');
    if (l.quantidade <= 0) db.lotes = db.lotes.filter((x) => x.id !== loteId);
  }
  function ajustarEstoque(db, itemId, novoTotal, motivo) {
    // Ajuste direto (equipamentos ou contagem): acerta a diferença no lote sem validade
    const atual = estoqueTotal(db, itemId);
    const dif = arred(num(novoTotal) - atual);
    if (!dif) return;
    if (dif > 0) {
      db.lotes.push({ id: novoId(), itemId, quantidade: dif, validade: '', entrada: hoje(), obs: motivo || 'Ajuste' });
    } else {
      let falta = -dif;
      // tira primeiro dos lotes que vencem antes
      const ls = db.lotes.filter((l) => l.itemId === itemId).sort(ordemValidade);
      for (const l of ls) {
        if (falta <= 0) break;
        const t = Math.min(falta, num(l.quantidade));
        l.quantidade = arred(num(l.quantidade) - t);
        falta = arred(falta - t);
      }
      db.lotes = db.lotes.filter((l) => num(l.quantidade) > 0);
    }
    registrarMov(db, itemId, 'ajuste', dif, motivo || 'Ajuste de contagem');
  }
  function ordemValidade(a, b) {
    if (!a.validade && !b.validade) return 0;
    if (!a.validade) return 1;
    if (!b.validade) return -1;
    return a.validade < b.validade ? -1 : a.validade > b.validade ? 1 : 0;
  }
  function excluirItem(db, itemId) {
    db.itens = db.itens.filter((i) => i.id !== itemId);
    db.lotes = db.lotes.filter((l) => l.itemId !== itemId);
    db.manutencoes = db.manutencoes.filter((m) => m.itemId !== itemId);
    db.paps.forEach((p) => { p.itens = p.itens.filter((x) => x.itemId !== itemId); });
  }

  // ---------- PAPs × aulas ----------
  function papsDaAula(db, aula) {
    const dDisc = norm(aula.disciplina);
    let daDisciplina = db.paps.filter((p) => norm(p.disciplina) === dDisc);
    if (aula.curso) {
      const doCurso = daDisciplina.filter((p) => norm(p.curso) === norm(aula.curso));
      if (doCurso.length) daDisciplina = doCurso;
    }
    if (aula.pap) {
      const n = norm(aula.pap);
      const exatas = daDisciplina.filter((p) => norm(p.nome) === n);
      if (exatas.length) return exatas;
      const parecidas = daDisciplina.filter((p) => norm(p.nome).includes(n) || n.includes(norm(p.nome)));
      if (parecidas.length) return parecidas;
      // PAP informada sem disciplina igual: procura em todas
      const qualquer = db.paps.filter((p) => norm(p.nome) === n);
      if (qualquer.length) return qualquer;
    }
    return daDisciplina;
  }
  function necessidadesDaAula(db, aula) {
    const mapa = new Map();
    papsDaAula(db, aula).forEach((p) => {
      p.itens.forEach((x) => {
        const q = temQuantidade(x.quantidade) ? num(x.quantidade) : null;
        const atual = mapa.has(x.itemId) ? mapa.get(x.itemId) : null;
        // material sem quantidade só precisa estar disponível; com quantidade, soma
        mapa.set(x.itemId, q == null ? atual : arred((atual || 0) + q));
      });
    });
    return mapa;
  }
  function temQuantidade(q) { return q != null && q !== '' && num(q) > 0; }
  function cursos(db) {
    const s = new Map();
    db.paps.forEach((p) => { if (p.curso) s.set(norm(p.curso), p.curso); });
    db.aulas.forEach((a) => { if (a.curso && !s.has(norm(a.curso))) s.set(norm(a.curso), a.curso); });
    return [...s.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }
  /* Lista única de materiais (receita de bolo) de um conjunto de PAPs:
   * [{itemId, quantidade|null, paps: [nomes]}] em ordem alfabética */
  function materiaisDasPaps(db, paps) {
    const mapa = new Map();
    paps.forEach((p) => p.itens.forEach((x) => {
      const m = mapa.get(x.itemId) || { itemId: x.itemId, quantidade: null, paps: [] };
      if (temQuantidade(x.quantidade)) m.quantidade = arred((m.quantidade || 0) + num(x.quantidade));
      if (!m.paps.includes(p.nome)) m.paps.push(p.nome);
      mapa.set(x.itemId, m);
    }));
    const nome = (id) => (itemPorId(db, id) || {}).nome || '';
    return [...mapa.values()].sort((a, b) => nome(a.itemId).localeCompare(nome(b.itemId), 'pt-BR'));
  }
  function disciplinas(db) {
    const s = new Map();
    db.paps.forEach((p) => s.set(norm(p.disciplina), p.disciplina));
    db.aulas.forEach((a) => { if (!s.has(norm(a.disciplina))) s.set(norm(a.disciplina), a.disciplina); });
    return [...s.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  // ---------- extrato ----------
  /* Simula as aulas em ordem de data:
   *  - insumo é consumido (cada aula tira do estoque, usando primeiro o lote que vence antes
   *    e ignorando lotes que já estarão vencidos no dia da aula);
   *  - equipamento é reaproveitado (só precisa existir e não estar em manutenção no dia).
   */
  function extrato(db, de, ate) {
    const aulas = db.aulas
      .filter((a) => a.data >= de && a.data <= ate)
      .sort((a, b) => (a.data + a.disciplina).localeCompare(b.data + b.disciplina));

    const saldo = new Map(); // itemId -> [{validade, quantidade}]
    db.lotes.forEach((l) => {
      if (!saldo.has(l.itemId)) saldo.set(l.itemId, []);
      saldo.get(l.itemId).push({ validade: l.validade || '', quantidade: num(l.quantidade) });
    });
    saldo.forEach((ls) => ls.sort(ordemValidade));

    const resumo = new Map(); // itemId -> {necessario, falta, primeiraFalta, primeiraData}
    const resultado = aulas.map((aula) => {
      const paps = papsDaAula(db, aula);
      const nec = necessidadesDaAula(db, aula);
      const linhas = [];
      nec.forEach((qtd, itemId) => {
        const it = itemPorId(db, itemId) || { nome: '(item removido)', tipo: 'insumo', unidade: '' };
        let disponivel, falta, status, nota = '';
        const semQuantidade = qtd == null;
        if (semQuantidade) {
          // PAP sem quantidade: basta ter o material (válido / fora da manutenção) no dia
          disponivel = it.tipo === 'equipamento' ? disponivelEm(db, itemId, aula.data)
            : arred((saldo.get(itemId) || []).filter((l) => !l.validade || l.validade >= aula.data).reduce((s, l) => s + l.quantidade, 0));
          falta = disponivel > 0 ? 0 : 1;
          if (falta) {
            const fora = it.tipo === 'equipamento' ? emManutencao(db, itemId, aula.data) : 0;
            const vencidos = it.tipo === 'equipamento' ? 0 : arred((saldo.get(itemId) || []).filter((l) => l.validade && l.validade < aula.data).reduce((s, l) => s + l.quantidade, 0));
            nota = fora ? 'em manutenção nesta data' : vencidos ? 'o que existe vence antes da aula' : '';
          }
        } else if (it.tipo === 'equipamento') {
          disponivel = disponivelEm(db, itemId, aula.data);
          falta = Math.max(0, arred(qtd - disponivel));
          const fora = emManutencao(db, itemId, aula.data);
          if (falta && fora) nota = fora + ' em manutenção nesta data';
        } else {
          const ls = saldo.get(itemId) || [];
          const validos = ls.filter((l) => !l.validade || l.validade >= aula.data);
          disponivel = arred(validos.reduce((s, l) => s + l.quantidade, 0));
          let resta = qtd;
          for (const l of validos) {
            if (resta <= 0) break;
            const t = Math.min(resta, l.quantidade);
            l.quantidade = arred(l.quantidade - t);
            resta = arred(resta - t);
          }
          falta = Math.max(0, arred(resta));
          const vencidos = arred(ls.filter((l) => l.validade && l.validade < aula.data).reduce((s, l) => s + l.quantidade, 0));
          if (falta && vencidos) nota = vencidos + ' ' + (it.unidade || '') + ' vencem antes da aula';
        }
        status = falta > 0 ? (disponivel > 0 && !semQuantidade ? 'parcial' : 'falta') : 'ok';
        linhas.push({ itemId, nome: it.nome, tipo: it.tipo, unidade: it.unidade, necessario: qtd, semQuantidade, disponivel, falta, status, nota });

        const r = resumo.get(itemId) || { itemId, nome: it.nome, tipo: it.tipo, unidade: it.unidade, necessario: null, falta: 0, semQuantidade: true, aulas: 0, primeiraData: aula.data, primeiraFalta: '' };
        r.aulas++;
        if (semQuantidade) {
          r.falta = Math.max(r.falta, falta);
        } else if (it.tipo === 'equipamento') {
          r.semQuantidade = false;
          r.necessario = Math.max(r.necessario || 0, qtd);
          r.falta = Math.max(r.falta, falta);
        } else {
          r.semQuantidade = false;
          r.necessario = arred((r.necessario || 0) + qtd);
          r.falta = arred(r.falta + falta);
        }
        if (falta && !r.primeiraFalta) r.primeiraFalta = aula.data;
        resumo.set(itemId, r);
      });
      linhas.sort((a, b) => (b.falta > 0) - (a.falta > 0) || a.nome.localeCompare(b.nome, 'pt-BR'));
      return {
        aula, paps, linhas,
        semPap: paps.length === 0,
        faltas: linhas.filter((l) => l.falta > 0).length,
      };
    });

    const itensResumo = [...resumo.values()].map((r) => Object.assign(r, { estoqueHoje: estoqueTotal(db, r.itemId) }))
      .sort((a, b) => (b.falta > 0) - (a.falta > 0) || (a.primeiraFalta || 'z').localeCompare(b.primeiraFalta || 'z') || a.nome.localeCompare(b.nome, 'pt-BR'));
    return { de, ate, aulas: resultado, resumo: itensResumo };
  }

  // ---------- vencimentos ----------
  function vencimentos(db, dias, ref) {
    const h = ref || hoje();
    const limite = somarDias(h, dias);
    return db.lotes
      .filter((l) => l.validade && num(l.quantidade) > 0 && l.validade <= limite)
      .map((l) => {
        const it = itemPorId(db, l.itemId) || { nome: '?', unidade: '' };
        const d = diasEntre(h, l.validade);
        return { lote: l, item: it, dias: d, vencido: d < 0 };
      })
      .sort((a, b) => a.lote.validade.localeCompare(b.lote.validade));
  }

  // ---------- manutenção ----------
  function manutencoesAbertas(db) {
    return db.manutencoes.filter((m) => !m.retorno).sort((a, b) => (a.previsao || '9999').localeCompare(b.previsao || '9999'));
  }
  function manutencoesAtrasadas(db, ref) {
    const h = ref || hoje();
    return manutencoesAbertas(db).filter((m) => m.previsao && m.previsao < h);
  }

  global.Dados = {
    CHAVE, bancoVazio, novoId, norm, iso, hoje, somarDias, diasEntre, br, diaSemana, num, arred,
    carregar, salvar,
    itemPorId, itemPorNome, garantirItem, estoqueTotal, emManutencao, disponivelEm, excluirItem,
    registrarMov, entradaRemessa, baixarLote, ajustarEstoque, ordemValidade,
    papsDaAula, necessidadesDaAula, disciplinas, cursos, materiaisDasPaps, temQuantidade,
    extrato, vencimentos, manutencoesAbertas, manutencoesAtrasadas,
  };
})(typeof window !== 'undefined' ? window : globalThis);
