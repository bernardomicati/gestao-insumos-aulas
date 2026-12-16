# Gestão de Insumos das Aulas Práticas

Sistema que cruza três bases para saber, com antecedência, o que falta para cada aula prática:

1. **PAPs**: por curso, cada disciplina tem várias PAPs, e cada PAP tem a sua lista de materiais.
2. **Inventário**: o que existe no estoque, com quantidade, lote e validade.
3. **Calendário**: a planilha de datas das aulas, que continua sendo editada no Excel.

## Como abrir

Não precisa instalar nada. Baixe a pasta e abra o `index.html` no **Google Chrome** ou **Microsoft Edge**
(nesses dois o sistema consegue "lembrar" da sua planilha de datas e relê-la com um clique).

Os dados ficam salvos no próprio navegador do computador. Use **Dados → Exportar backup** com frequência:
o backup é uma planilha Excel com tudo (itens, estoque, PAPs, aulas, manutenção, movimentações) e pode ser restaurado.

## O que cada aba faz

| Aba | Para quê |
| --- | --- |
| **Painel** | Resumo: aulas das próximas 3 semanas, itens em falta, vencimentos e manutenções atrasadas. |
| **Extrato** | Escolha o período (ex.: próximas 3 semanas) e veja, aula por aula, o que tem e o que falta, e um resumo do que providenciar e até quando. Exporta para Excel e imprime. |
| **Calendário** | Vincule sua planilha de datas. Mudou uma data no Excel? Clique em **Recarregar planilha**. Também aceita aulas avulsas manuais. |
| **PAPs** | Importa a planilha de cada curso ou as PAPs em PDF. Mostra, por curso e disciplina, a lista única de materiais (sem quantidade), com o que tem em estoque. |
| **Inventário** | Entrada de remessas (com validade por lote), cadastro de itens, ajuste de contagem, baixa de lotes e histórico de movimentações. |
| **Vencimentos** | Lotes vencidos e que vencem nos próximos N dias (padrão 60), com botão para dar baixa. |
| **Manutenção** | Registre a saída de um equipamento (onde está, previsão de retorno, observação) e o retorno. Atrasos aparecem em vermelho. |
| **Dados** | Backup, restauração, modelos de planilha e dados de exemplo. |

## Planilhas aceitas

O sistema procura os cabeçalhos em qualquer aba e nas primeiras linhas (pode ter título acima).
Maiúsculas e acentos não importam.

- **Calendário**: `Data`, `Disciplina` (obrigatórias); `Curso`, `PAP`, `Turma`, `Local` (opcionais).
  Se a coluna PAP ficar em branco, a aula usa todas as PAPs cadastradas daquela disciplina.
- **PAPs (uma planilha por curso)**: `Disciplina`, `Código da PAP`, `Material`. As outras colunas são ignoradas.
  Disciplina e código só precisam aparecer na primeira linha de cada bloco; as linhas abaixo herdam o valor.
  Reimportar um curso substitui todas as PAPs dele. Se o arquivo tiver uma aba por curso (ou uma coluna `Curso`), cada aba vira um curso.
- **PAPs em PDF**: o sistema lê o texto do PDF (curso, disciplina, código "PAP nº ..." e a seção de materiais/equipamentos/reagentes
  até o procedimento) e mostra uma tela de revisão antes de salvar. PDFs escaneados (imagem) não têm texto e não podem ser lidos.
- **Inventário**: `Item`, `Tipo`, `Unidade`, `Quantidade`, `Validade`, `Local`, `Obs`.

Modelos prontos: aba **Dados → Modelos de planilha**.

## Regras do cálculo

- **PAP sem quantidade** (o caso normal): a aula recebe a lista única de materiais de todas as PAPs da disciplina,
  e o sistema confere se cada material existe em estoque (válido e fora da manutenção) no dia da aula.
- Se alguma PAP informar quantidade, as regras abaixo passam a valer para aquele material.

- **Insumo** (tem validade, é consumido): cada aula desconta do estoque, usando primeiro o lote que vence antes.
  Lotes que já estarão vencidos no dia da aula não contam.
- **Equipamento** (sem validade, reaproveitado): só precisa existir na quantidade da aula. Unidades em manutenção
  sem retorno previsto até a data da aula não contam.
- "Providenciar até" é a data da primeira aula em que o item falta.

## Estrutura do código

- `index.html`, `css/app.css`: telas.
- `js/dados.js`: modelo de dados e regras (extrato, vencimentos, manutenção).
- `js/pdf.js`: leitura das PAPs em PDF ([PDF.js](https://mozilla.github.io/pdf.js/), em `vendor/`).
- `js/excel.js`: leitura e geração de planilhas (biblioteca [SheetJS](https://sheetjs.com), em `vendor/`).
- `js/app.js`: interface.
- `js/exemplo.js`: dados fictícios para teste.

## Arquivo único

`python3 ferramentas/gerar_arquivo_unico.py` gera `Insumos-Aulas-Praticas.html`, um só arquivo com tudo embutido que abre com dois cliques no navegador.
