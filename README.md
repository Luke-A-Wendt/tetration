# Tetration Explorer

Edition 1.58. The [explorer](index.html) opens directly to the height plane. **MATH** opens the [mathematical guide and references](math.html) in a new tab.

## Publish on GitHub Pages

1. Extract the **contents** of the release ZIP into your repository. The top level should contain `index.html`, `math.html`, `height/`, `base/`, `math/`, `assets/`, `source/`, and `.nojekyll`.
2. Commit and push those files. In the repository’s **Settings → Pages**, choose **Deploy from a branch**, select the branch you pushed, and choose **/ (root)**.
3. Open the Pages URL shown by GitHub when deployment completes. The site uses relative paths, including when published under a repository name.

The published files need no build step. For local testing, serve the extracted folder over HTTP. After editing either top-level HTML file, run `python source/clean-paths.py` to regenerate the three directory pages. Access permissions are determined by the host. [GitHub Pages publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Explore

Use **Height map** to choose a base and plot the tower over complex heights. Use **Base map** to plot a fixed integer height over complex bases. Both slices offer Cartesian, phase and magnitude contours, grayscale shading, and mapped grids. Switching from the Height map uses the nearest allowed integer to the real part of the pinned height.

Select the equation or the information icon for an introduction and navigation tips. Open **Settings** for sampling and overlays. **Details** beneath the plot shows the current resolution and contour intervals.

Both planes refine local detail while the view is still. **Fit levels to view** automatically chooses closer contour levels where the output varies slowly. Clear it to compare fixed intervals between views. **Shade unresolved regions** marks cells skipped by the contour renderer in dark gray. The legend reports the active spacing. [Compare levels near a fixed point](index.html#preset-flat)

[Compare a dense winding](index.html#preset-precision) with [the same point at higher zoom](index.html#preset-detail). When the final exponent is small, the explorer retains the log magnitude and phase of the displacement from 1. [The underflow example](index.html#preset-underflow) recovers curves even where the ordinary value rounds to 1. [A later winding near T(2)](index.html#preset-winding) shows why a tiny imaginary part can produce many crossings. [Zoom in](index.html#preset-resolved) to resolve them. Dark gray includes unresolved angle estimates, curves packed too tightly to plot, cutoffs and chart gaps. These tests are local estimates of reliability.

### Choosing a fixed height

In [Base map](index.html#base), drag the slider or type a height from 1 to 100. The default is Cartesian contours at height 100.


[Super-exponentiation](math.html#iteration), [super-logarithms](math.html#super-logarithm) and [super-roots](math.html#super-roots) are developed in MATH, including the [real square super-root graph](math.html#root-figure).

## Edit or reproduce

The explorer layout is in `source/template.html`. The build regenerates both pages. Keep their relative paths together when deploying.

- **Article and bibliography** · Edit `source/chapters/`, `source/math-template.html` or `source/references.html`. With Node.js and Python 3 installed, run `npm install --prefix source` followed by `python3 source/build.py` from the repository root. Commit both generated HTML pages. Equations are typeset as native MathML with a bundled math font.
- **Interactive figures** · Edit the JavaScript and CSS in `assets/`. The site loads the scripts and figures locally. Run `node source/verify-bases.cjs`, `node source/verify-continuity.cjs` and `node source/verify-base-field.cjs` to check numerical behavior. Run `node source/verify-precision.cjs` and `node source/verify-rendering.cjs` to test small displacements from tower values, contour locations on both sides of real and complex chart cuts and gray masks. Run `node source/verify-contour-levels.cjs` to check automatic contour selection. Run `node source/verify-base-worker.cjs` to check progressive frames against a direct calculation.
- **Independent calculations** · The article links to its Python strip solver, polynomial-fit scripts and data. The numerical chapters distinguish the published constructions, the browser’s approximations, and their tested ranges. The annotated bibliography and font notices accompany the release.
