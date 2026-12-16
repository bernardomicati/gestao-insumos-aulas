/* Leitura de PAPs em PDF (usa PDF.js em vendor/).
 * Extrai o texto, identifica curso, disciplina, código(s) da PAP e a lista de materiais.
 * O resultado sempre passa por uma tela de revisão antes de ser salvo. */
(function (global) {
  'use strict';
  const D = global.Dados;

  // Títulos de seção que abrem a lista de materiais
  const INICIO_MATERIAIS = /^(materia(l|is)|insumos?|reagentes?|equipamentos?|vidrarias?|instrumentais?|recursos( materiais| necess[aá]rios)?|lista de materia(l|is)|materiais? (e|para|necess[aá]rios|utilizados)\b.*|amostras? biol[oó]gicas?|epis?\b.*)\s*[:\-–]?/i;
  // Títulos de seção que fecham a lista
  const FIM_MATERIAIS = /^(\d+[.)]?\s*)?(procedimentos?|metodologia|m[eé]todos?|objetivos?|introdu[cç][aã]o|resultados?|refer[eê]ncias?|bibliografia|descarte|discuss[aã]o|avalia[cç][aã]o|seguran[cç]a|orienta[cç][oõ]es|desenvolvimento|t[eé]cnica|fundamentos?|princ[ií]pio|etapas?|passo a passo|roteiro|question[aá]rio|quest[oõ]es|conclus[aã]o|observa[cç][oõ]es|cuidados|interpreta[cç][aã]o|valores de refer[eê]ncia|elabora|aprova|revis[aã]o|data\b|assinatura|respons[aá]vel|p[aá]gina \d)/i;
  const CODIGO_PAP = /\b(PAP|PAPs)\s*(n[º°o.]*\s*)?[-:–]?\s*([A-Z]{0,5}[-\s]?\d+[\w.\-/]*)/i;

  async function lerLinhas(arrayBuffer) {
    const pdfjs = global.pdfjsLib;
    if (!pdfjs) throw new Error('Leitor de PDF não carregado.');
    const doc = await pdfjs.getDocument({ data: new Uint8Array(arrayBuffer), isEvalSupported: false }).promise;
    const linhas = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const pag = await doc.getPage(n);
      const tc = await pag.getTextContent();
      const grupos = [];
      tc.items.forEach((it) => {
        if (!it.str || !it.str.trim()) return;
        const x = it.transform[4], y = it.transform[5];
        let g = grupos.find((gr) => Math.abs(gr.y - y) < 3);
        if (!g) { g = { y, partes: [] }; grupos.push(g); }
        g.partes.push({ x, fim: x + (it.width || 0), str: it.str });
      });
      grupos.sort((a, b) => b.y - a.y);
      grupos.forEach((g) => {
        g.partes.sort((a, b) => a.x - b.x);
        let txt = '', fimAnt = null;
        g.partes.forEach((p) => {
          if (fimAnt != null) txt += (p.x - fimAnt > 14 ? ' | ' : (p.x - fimAnt > 1 ? ' ' : ''));
          txt += p.str;
          fimAnt = p.fim;
        });
        txt = txt.replace(/\s+/g, ' ').trim();
        if (txt) linhas.push(txt);
      });
    }
    return linhas;
  }

  function limparMaterial(s) {
    return s
      .replace(/^[\s•●◦▪■□☐✓✔\-–—*·>]+/, '')
      .replace(/^(\d{1,2}|[a-z])[.)]\s+/i, '')
      .replace(/\s+/g, ' ')
      .replace(/[;.,:]+$/, '')
      // quantidade no fim ("Tubo de ensaio 30", "Pipeta 5 un") não faz parte do nome
      .replace(/\s+\d+([.,]\d+)?\s*(un|und|unid|unidades?|pe[cç]as?|cx|caixas?|pct|pacotes?|frascos?|kits?|pares?)?\.?$/i, '')
      .trim();
  }
  function ehCabecalhoTabela(s) {
    return /^(materia(l|is)|item|descri[cç][aã]o|quantidade|qtd|qtde|unidade)(\s*\|\s*(quantidade|qtd|qtde|unidade|materia(l|is)|descri[cç][aã]o|item))*$/i.test(D.norm(s).replace(/\s*\|\s*/g, ' | '));
  }

  /* Devolve [{curso, disciplina, codigo, materiais: []}] — normalmente 1, mais se o PDF tiver várias PAPs. */
  function extrairPaps(linhas, nomeArquivo) {
    let curso = '', disciplina = '';
    const blocos = [];
    let atual = null, lendo = false;
    const novoBloco = (codigo) => { atual = { codigo, materiais: [] }; blocos.push(atual); };

    linhas.forEach((linhaBruta) => {
      const linha = linhaBruta.trim();
      const semTabela = linha.replace(/\s*\|\s*/g, ' ');
      let m;
      if (!curso && (m = semTabela.match(/\bcurso\s*[:\-–]\s*([^|]+?)(\s{2,}|\s+(disciplina|per[ií]odo|turma|semestre)\b|$)/i))) curso = m[1].trim();
      if (!disciplina && (m = semTabela.match(/\b(disciplina|unidade curricular|componente curricular)\s*[:\-–]\s*([^|]+?)(\s{2,}|\s+(curso|per[ií]odo|turma|semestre|professor|docente|c[oó]digo|pap)\b|$)/i))) disciplina = m[2].trim();

      const cod = semTabela.match(CODIGO_PAP);
      if (cod && !lendo) {
        const codigo = ('PAP ' + cod[3]).replace(/\s+/g, ' ').trim();
        if (!atual || D.norm(atual.codigo) !== D.norm(codigo)) {
          if (!atual || atual.materiais.length || atual.codigo) novoBloco(codigo); else atual.codigo = codigo;
        }
      }

      const inicio = semTabela.match(INICIO_MATERIAIS);
      if (inicio && semTabela.length < 120) {
        lendo = true;
        if (!atual) novoBloco('');
        // "Materiais: lâmina, lamínula, ..." na mesma linha
        const resto = semTabela.slice(inicio[0].length).trim();
        if (resto && !/^(quantidade|qtd|qtde|unidade|descri)/i.test(D.norm(resto))) resto.split(/[;,]|\s{2,}/).forEach((x) => adicionar(x));
        return;
      }
      if (lendo && FIM_MATERIAIS.test(semTabela)) { lendo = false; return; }
      if (!lendo) return;
      if (ehCabecalhoTabela(linha)) return;
      // tabela: primeira célula é o material; texto corrido: separa por ; ou ,
      const celula = linha.split(' | ')[0];
      if (/[;]/.test(celula) || (celula.split(',').length > 2 && celula.length > 40)) celula.split(/[;,]/).forEach((x) => adicionar(x));
      else adicionar(celula);
    });

    function adicionar(bruto) {
      const t = limparMaterial(bruto);
      if (!t || t.length < 2 || t.length > 90) return;
      if (/^\d+([.,]\d+)?\s*(un|unid|ml|l|g|mg|kg|cx|pct|frasco)?$/i.test(t)) return; // só quantidade
      if (/^p[aá]gina\s*\d+/i.test(t)) return;
      if (!atual.materiais.some((x) => D.norm(x) === D.norm(t))) atual.materiais.push(t);
    }

    const base = String(nomeArquivo || '').replace(/\.pdf$/i, '');
    if (!blocos.length) blocos.push({ codigo: '', materiais: [] });
    return blocos
      .filter((b, i) => b.materiais.length || i === 0)
      .map((b) => ({ curso, disciplina, codigo: b.codigo || base, materiais: b.materiais }));
  }

  async function lerPapsPdf(arrayBuffer, nomeArquivo) {
    const linhas = await lerLinhas(arrayBuffer);
    if (!linhas.length) throw new Error('"' + nomeArquivo + '" não tem texto selecionável (parece ser imagem escaneada).');
    return extrairPaps(linhas, nomeArquivo);
  }

  global.PdfPaps = { lerLinhas, extrairPaps, lerPapsPdf };
})(typeof window !== 'undefined' ? window : globalThis);
