"""Base-e Kneser tetration by numerical Cauchy integration.

Method: D. Kouznetsov, Math. Comp. 78 (2009), sections 4–6,
https://doi.org/10.1090/S0025-5718-09-02188-7 .
Dependencies: NumPy and SciPy. Use T = Kneser(); T(1j).
"""
import numpy as np
from scipy.optimize import brentq
from scipy.special import lambertw, roots_legendre


class Kneser:
    """Quadrature approximation for finite heights inside |Im z| < height."""

    def __init__(self, height=24., nodes=800):
        if nodes < 2 or nodes % 2 or height <= 0:
            raise ValueError("Choose positive height and a positive even node count.")
        self.height = height
        # This root satisfies exp(L)=L and Im L>0.
        self.fixed = -lambertw(-1., -1)
        rule_nodes, weights = roots_legendre(nodes)
        y = height * rule_nodes
        self.iy = 1j * y
        weights *= height / (2 * np.pi)

        # Boundary values on the lines Re z = +1 and -1 are exp(E) and log(E).
        delta = self.iy[None, :] - self.iy[:, None]
        right = weights / (1 + delta)
        left = weights / (-1 + delta)
        caps = self._caps(self.iy)
        fp = self.fixed
        E = fp.real + (1 - fp.real) / np.cosh(y) + 1j * fp.imag * np.tanh(y)
        exponential = np.exp(E)
        logarithm = np.log(E)
        for _ in range(80):
            max_change = 0.
            for i in range(nodes // 2, nodes):
                value = right[i] @ exponential - left[i] @ logarithm + caps[i]
                max_change = max(max_change, abs(value - E[i]))
                j = nodes - 1 - i
                E[i], E[j] = value, value.conjugate()
                exponential[i], logarithm[i] = np.exp(value), np.log(value)
                exponential[j] = exponential[i].conjugate()
                logarithm[j] = logarithm[i].conjugate()
            if max_change < 1e-13:
                break
        else:
            raise ArithmeticError("The Cauchy iteration did not converge.")

        self.right_values = exponential * weights
        self.left_values = logarithm * weights
        # The functional equation is invariant under horizontal translation.
        self.offset = brentq(lambda x: self._cauchy(x).real - 1, -.45, .45,
                             xtol=1e-15)

    def _caps(self, z):
        """Top and bottom edges, integrated with constant fixed-point data."""
        h = 1j * self.height
        top = np.log(-1 + h - z) - np.log(1 + h - z)
        bottom = np.log(1 - h - z) - np.log(-1 - h - z)
        return (self.fixed * top + self.fixed.conjugate() * bottom) / (2j * np.pi)

    def _cauchy(self, z):
        points = np.asarray(z, dtype=complex)
        flat = points.ravel()
        values = np.empty(flat.size, dtype=complex)
        for begin in range(0, flat.size, 512):
            batch = flat[begin:begin + 512]
            delta = self.iy - batch[:, None]
            right = np.sum(self.right_values / (1 + delta), axis=1)
            left = np.sum(self.left_values / (-1 + delta), axis=1)
            values[begin:begin + batch.size] = right - left + self._caps(batch)
        return values.reshape(points.shape)[()]

    def central(self, z):
        """Evaluate directly in the central strip; both edges ±0.5 are valid."""
        z = np.asarray(z, dtype=complex)
        if np.any(abs(z.imag) >= self.height) or np.any(abs(z.real + self.offset) >= 1):
            raise ValueError("Argument is outside the quadrature rectangle.")
        value = self._cauchy(z + self.offset)
        value = np.where(z.imag == 0, value.real, value)
        return np.where(z == 0, 1.0, value)[()]

    def __call__(self, z):
        """Evaluate on complex scalars/arrays. The cut x ≤ -2 is returned as NaN."""
        z = np.asarray(z, dtype=complex)
        flat = z.ravel()
        shifts = np.floor(flat.real + .5).astype(int)
        values = self.central(flat - shifts)
        with np.errstate(divide='ignore', invalid='ignore', over='ignore', under='ignore'):
            for j in range(1, shifts.max(initial=0) + 1):
                mask = shifts >= j
                values[mask] = np.exp(values[mask])
            for j in range(1, -shifts.min(initial=0) + 1):
                mask = shifts <= -j
                values[mask] = np.log(values[mask])
        values[flat == -1] = 0
        values[(flat.imag == 0) & (flat.real <= -2)] = np.nan
        return values.reshape(z.shape)[()]
