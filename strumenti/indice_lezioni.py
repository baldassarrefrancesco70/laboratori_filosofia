#!/usr/bin/env python3
"""Rigenera lezioni/indice.json (lezioni) e lezioni/indice_quiz.json (quiz, letti dal portale quiz/) leggendo i campi <meta name="portale:..."> e il percorso Firebase
di ogni lezione in lezioni/*.html. Lo esegue l'azione GitHub «indice-lezioni» a ogni caricamento;
si può lanciare anche a mano: python3 strumenti/indice_lezioni.py"""
import html, json, re, pathlib, sys

RADICE = pathlib.Path(__file__).resolve().parent.parent
CARTELLA = RADICE / 'lezioni'
META = re.compile(r'<meta\s+name="portale:([a-z]+)"\s+content="([^"]*)"\s*/?>', re.I)
PERCORSO = re.compile(r"percorso:\s*['\"]([A-Za-z0-9_]+)['\"]")

def leggi(f, tipologia='lezione'):
    testo = f.read_text(encoding='utf-8')
    # unescape: nei meta l'apostrofo può essere scritto &#x27;, e il portale mostra il testo così com'è
    campi = {k.lower(): html.unescape(v) for k, v in META.findall(testo)}
    if campi.get('tipologia') != tipologia:
        return None
    m = PERCORSO.search(testo)
    voce = {
        'file': f.name,
        'titolo': campi.get('titolo') or f.stem,
        'materia': campi.get('materia', ''),
        'classe': campi.get('classe', ''),
        'descrizione': campi.get('descrizione', ''),
        'percorso': m.group(1) if m else '',
    }
    # portale:sezioni (facoltativo, es. "4A" o "4A, 4D"): il portale mostra i pulsanti solo per quelle classi
    sezioni = [x.strip().upper() for x in campi.get('sezioni', '').split(',') if x.strip()]
    if sezioni:
        voce['sezioni'] = sezioni
    # le correzioni delle verifiche (portale:uso = correzione) stanno in una sezione a parte del portale
    if campi.get('uso') == 'correzione':
        voce['uso'] = 'correzione'
    return voce

def scrivi(nome, chiave, tipologia):
    voci = [v for v in (leggi(f, tipologia) for f in sorted(CARTELLA.glob('*.html')) if f.name != 'index.html') if v]
    voci.sort(key=lambda v: (v['materia'], v['classe'], v['file']))
    nuovo = json.dumps({chiave: voci}, ensure_ascii=False, indent=2) + '\n'
    dest = CARTELLA / nome
    vecchio = dest.read_text(encoding='utf-8') if dest.exists() else ''
    if nuovo != vecchio:
        dest.write_text(nuovo, encoding='utf-8')
        print(f'{nome} aggiornato: {len(voci)} voci')
    else:
        print(f'{nome} invariato: {len(voci)} voci')
    senza = [v['file'] for v in voci if not v['classe'] or (not v['percorso'] and v.get('uso') != 'correzione')]
    if senza:
        print('ATTENZIONE, manca portale:classe o percorso in:', ', '.join(senza), file=sys.stderr)

def fuori_posto():
    # temi.json dice al portale in quale tema e in che ordine mostrare le lezioni
    temi = json.loads((CARTELLA / 'temi.json').read_text(encoding='utf-8'))['temi']
    messe = {f for t in temi for f in t['file']}
    senza = [f.name for f in sorted(CARTELLA.glob('*.html')) if f.name != 'index.html' and leggi(f) and f.name not in messe]
    if senza:
        print('::warning::Lezioni da inserire in lezioni/temi.json (ora sono in «Altre lezioni»): ' + ', '.join(senza))

def main():
    scrivi('indice.json', 'lezioni', 'lezione')
    scrivi('indice_quiz.json', 'quiz', 'quiz')
    fuori_posto()

if __name__ == '__main__':
    main()
