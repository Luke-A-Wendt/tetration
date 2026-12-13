"""Reproduce the two base-e comparisons in MATH with Python, NumPy, SciPy and Node.js.

Run python source/verify-guide.py from the release directory. Each check prints
the observed maximum, which can vary with the platform and math libraries.
"""
from pathlib import Path
import json
import subprocess

import numpy as np
from kneser_numerics import Kneser

ROOT = Path(__file__).resolve().parents[1]


def browser_values(points):
    script = """
    require('./assets/tetration.js');
    const points = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
    const values = points.map(([x,y]) => {
        const w = Tetration.evaluate(x,y);
        if (!Number.isFinite(w.re) || !Number.isFinite(w.im))
            throw new Error('Missing browser value at ' + [x,y]);
        return [w.re,w.im];
    });
    process.stdout.write(JSON.stringify(values));
    """
    pairs = [[v.real, v.imag] for v in points.ravel()]
    result = subprocess.run(['node', '-e', script], check=True,
                            cwd=ROOT, input=json.dumps(pairs),
                            text=True, capture_output=True)
    xy = np.asarray(json.loads(result.stdout))
    return (xy[:, 0] + 1j * xy[:, 1]).reshape(points.shape)


if __name__ == '__main__':
    reference = Kneser()
    t = np.linspace(-4., 4., 1001)
    # Compute both sides independently of the recurrence in Kneser.__call__.
    left = reference.central(-.5 + 1j*t)
    right = reference.central(.5 + 1j*t)
    residual = np.abs(right - np.exp(left))
    print(f'{len(t)} strip pairs, maximum absolute residual {residual.max():.5g}')

    z = np.linspace(-4.5, 3.25, 60) + 1j*np.linspace(-8., 8., 50)[:, None]
    u = browser_values(z)
    v = reference(z)
    error = np.abs(u - v) / np.maximum(1., np.abs(v))
    print(f'{z.size} heights, maximum scaled discrepancy {error.max():.5g}')
    # Broad regression thresholds for this particular grid only.
    if not (residual.max() < 1e-11 and error.max() < 1e-10):
        raise SystemExit('Review the numerical comparisons before publication.')
