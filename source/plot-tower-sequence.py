"""Rebuild the finite-height phase portraits with Node.js and Pillow.

Run from any directory with python3 source/plot-tower-sequence.py.
"""
import json
from pathlib import Path
import subprocess

from PIL import Image

root = Path(__file__).resolve().parents[1]
renderer = """
require('./assets/tower-orbit.js');
const spec = JSON.parse(process.argv[1]);
const rgba = Buffer.alloc(spec.width * spec.height * 4);
for (let y = 0; y < spec.height; y++) {
  TowerOrbit.row(spec, y, rgba, 4 * spec.width * y);
}
process.stdout.write(rgba);
"""
for height in (2, 6, 16):
    spec = dict(width=500, height=350, cx=0, cy=0, span=5, n=height, radius=8, mode='phase')
    pixels = subprocess.check_output(['node', '-e', renderer, json.dumps(spec)], cwd=root)
    picture = Image.frombytes('RGBA', (spec['width'], spec['height']), pixels).convert('L')
    picture.save(root / 'assets' / 'figures' / f'tower-phase-{height}.png', optimize=True)
