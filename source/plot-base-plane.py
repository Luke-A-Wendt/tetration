"""Generate the base-parameter plate. Requires Matplotlib and NumPy."""
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
import numpy as np

mpl.rcParams.update({
    "svg.hashsalt": "tetration-atlas-base-plane",
    "svg.fonttype": "path",
    "font.family": "DejaVu Sans",
    "mathtext.fontset": "stix",
    "text.color": "white",
    "axes.edgecolor": "#555555",
    "axes.labelcolor": "white",
    "xtick.color": "#bcbcbc",
    "ytick.color": "#bcbcbc",
})

fig, ax = plt.subplots(figsize=(4.25, 4.4), facecolor="black")
fig.subplots_adjust(left=.115, right=.97, top=.92, bottom=.13)
ax.set(facecolor="black", aspect="equal", xlim=(-.6, 3.08), ylim=(-2.18, 2.18),
       xticks=(0, 1, 2, 3), yticks=(-2, -1, 0, 1, 2))
ax.tick_params(length=3, width=.7, labelsize=10.7, pad=4)
ax.spines[["top", "right"]].set_visible(False)
ax.set_axisbelow(True)
fig.text(.1, .985, r"$\mathrm{Im}\,\lambda$", fontsize=14, va="top")
fig.text(.96, .012, r"$\mathrm{Re}\,\lambda$", fontsize=14, ha="right", va="bottom")

# k = mu*exp(-mu) lies in |k| <= e < pi, so the principal base
# logarithm recovers k from lambda=exp(k) everywhere on this curve.
mu = np.exp(1j*np.linspace(0, 2*np.pi, 1441))
boundary = np.exp(mu*np.exp(-mu))
ax.fill(boundary.real, boundary.imag, facecolor="#181818", lw=0, zorder=1)
ax.axhline(0, color="#777777", linewidth=.65, zorder=2)
ax.axvline(0, color="#515151", linewidth=.6, zorder=2)
ax.axvline(1, color="#aaaaaa", linewidth=1, linestyle=(0, (3, 4)), zorder=2)
ax.plot(boundary.real, boundary.imag, color="white", lw=1.5, zorder=3)

def point(z, label, offset, neutral=False):
    ax.plot(z.real, z.imag, marker="D" if neutral else "o",
            markersize=5.3 if neutral else 4.6, markeredgewidth=.9,
            markerfacecolor="black" if neutral else "white",
            markeredgecolor="white", zorder=4)
    ax.annotate(label, (z.real,z.imag), xytext=offset,
                textcoords="offset points", fontsize=13.5,
                va="center", ha="left" if offset[0]>=0 else "right", zorder=5)

point(np.e, r"$e$", (5, 10))
point(np.exp(-np.e), r"$e^{-e}$", (5, 12), neutral=True)
point(np.exp(1/np.e), r"$e^{1/e}$", (-4, -19), neutral=True)

dest = Path(__file__).resolve().parents[1] / "assets/figures/base-plane.svg"
fig.savefig(dest, metadata={"Date": None, "Title": "Attracting fixed points in the complex base plane"})
plt.close(fig)
