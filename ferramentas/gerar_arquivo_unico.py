"""Gera um único .html com CSS, JS e SheetJS embutidos (abre com dois cliques no navegador).
Uso: python3 ferramentas/gerar_arquivo_unico.py [saida.html]"""
import re, sys, pathlib
raiz = pathlib.Path(__file__).resolve().parent.parent
html = (raiz / 'index.html').read_text(encoding='utf-8')
css = (raiz / 'css/app.css').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="css/app.css">', '<style>\n' + css + '\n</style>')
def embutir(m):
    js = (raiz / m.group(1)).read_text(encoding='utf-8').replace('</script', '<\\/script')
    return '<script>\n' + js + '\n</script>'
html = re.sub(r'<script src="([^"]+)"></script>', embutir, html)
saida = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else raiz / 'Insumos-Aulas-Praticas.html')
saida.write_text(html, encoding='utf-8')
print(saida, len(html))
