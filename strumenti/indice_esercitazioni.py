#!/usr/bin/env python3
"""Rigenera esercitazioni/indice.json leggendo i campi <meta name="portale:..."> e il labId di tutte le
esercitazioni del repository, in qualunque cartella. Entrano solo le pagine che includono addestramento.v1.js
E hanno portale:uso = addestramento. Lo esegue l'azione GitHub «indice-esercitazioni» a ogni caricamento;
si può lanciare anche a mano: python3 strumenti/indice_esercitazioni.py
Lo stesso file sta in laboratori_filosofia e in laboratori_storia: tenere uguali le due copie."""
import html, json, os, re, pathlib, sys

RADICE = pathlib.Path(__file__).resolve().parent.parent
DEST = RADICE / 'esercitazioni' / 'indice.json'
META = re.compile(r'<meta\s+name="portale:([a-z]+)"\s+content="([^"]*)"\s*/?>', re.I)
ADATTATORE = re.compile(r'<script[^>]*\bsrc="[^"]*addestramento\.v1\.js', re.I)
# Le forme in uso: labId: "x" · "labId":"x" · LAB_ID = "x"
LAB_ID = re.compile(r'''(?:\blabId["']?\s*:|\bLAB_ID\s*=)\s*(["'])([A-Za-z0-9_-]+)\1''')
ANNI = ['prima', 'seconda', 'terza', 'quarta', 'quinta']

def avvisa(testo):
    print('ATTENZIONE:', testo, file=sys.stderr)
    if os.environ.get('GITHUB_ACTIONS'):
        print(f'::warning::{testo}')

def leggi(f):
    testo = f.read_text(encoding='utf-8')
    campi = {k.lower(): html.unescape(v).strip() for k, v in META.findall(testo)}
    if campi.get('uso') != 'addestramento' or not ADATTATORE.search(testo):
        return None
    url = f.relative_to(RADICE).as_posix()
    trovati = sorted({m[1] for m in LAB_ID.findall(testo)})
    if len(trovati) != 1:
        # senza un labId certo l'esercitazione non si può aprire alle classi: resta fuori dall'elenco
        avvisa(f'{url}: ' + ('labId mancante' if not trovati else 'più labId nel file: ' + ', '.join(trovati)) + ' (esclusa)')
        return None
    dichiarati = [a.strip().lower() for a in campi.get('classe', '').split(',') if a.strip()]
    ignoti = [a for a in dichiarati if a not in ANNI]
    if ignoti:
        avvisa(f'{url}: anno non riconosciuto in portale:classe: ' + ', '.join(ignoti))
    anni = [a for a in ANNI if a in dichiarati]
    if not anni:
        avvisa(f'{url}: manca l\'anno (portale:classe)')
    return {
        'labId': trovati[0],
        'url': url,
        'titolo': campi.get('titolo') or f.stem,
        'materia': campi.get('materia', ''),
        'tipologia': campi.get('tipologia', ''),
        'descrizione': campi.get('descrizione', ''),
        'anni': anni,
    }

def main():
    voci = [v for v in (leggi(f) for f in sorted(RADICE.rglob('*.html'))) if v]
    voci.sort(key=lambda v: (v['materia'], [ANNI.index(a) for a in v['anni']], v['url']))
    per_id = {}
    for v in voci:
        per_id.setdefault(v['labId'], []).append(v['url'])
    for lab, url in per_id.items():
        if len(url) > 1:
            avvisa(f'labId doppio {lab}: ' + ', '.join(url))
    nuovo = json.dumps({'esercitazioni': voci}, ensure_ascii=False, indent=2) + '\n'
    vecchio = DEST.read_text(encoding='utf-8') if DEST.exists() else ''
    if nuovo != vecchio:
        DEST.parent.mkdir(exist_ok=True)
        DEST.write_text(nuovo, encoding='utf-8')
    print(f"indice.json {'aggiornato' if nuovo != vecchio else 'invariato'}: {len(voci)} voci")

if __name__ == '__main__':
    main()
