"""python3 make.py [card ...]  ->  public/brand/promos/<name>.json (then: python3 render.py)"""
import importlib, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'cards')]
OUT = os.path.join(HERE, '..', '..', 'public', 'brand', 'promos')
for m in sys.argv[1:] or sorted(f[:-3] for f in os.listdir(os.path.join(HERE, 'cards')) if f.endswith('.py')):
    p = importlib.import_module(m).build().save(OUT); print(f'{os.path.basename(p):32} {os.path.getsize(p) / 1024:6.0f} KB')
