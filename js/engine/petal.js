import { clamp, smooth } from './math.js';

// Integrate a centerline in a radial plane. Its tangent angle (phi) drives
// the surface normal as the blade opens and folds back. u runs from throat
// to tip, and v runs from -1 to 1 across the twisted, ruffled blade.
export function petalSurface(o) {
  const steps = 140;
  const radius = new Float32Array(steps + 1);
  const height = new Float32Array(steps + 1);
  const angle = new Float32Array(steps + 1);
  let r = 0.03 * o.L, z = 0;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const phi = o.phi0 + o.a1 * u + o.a2 * u * u * u;
    radius[i] = r;
    height[i] = z;
    angle[i] = phi;
    r += Math.sin(phi) * o.L / steps;
    z += Math.cos(phi) * o.L / steps;
  }

  const ca = Math.cos(o.az), sa = Math.sin(o.az);
  const width = o.width ?? (u => o.W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(u), 0.78)), 0.72));

  function pos(u, v) {
    u = clamp(u);
    const f = u * steps, i = Math.min(steps - 1, Math.floor(f)), t = f - i;
    const rr = radius[i] + (radius[i + 1] - radius[i]) * t;
    const zz = height[i] + (height[i + 1] - height[i]) * t;
    const phi = angle[i] + (angle[i + 1] - angle[i]) * t;
    const w = width(u);

    // Cup the blade, then layer two scales of edge ripples and a midrib.
    const off = w * (-o.k * v * v
      + o.ruf * Math.sin(u * o.fr + o.ph + v * 1.3) * v * v * smooth(0.15, 0.6, u)
      + o.ruf * 0.5 * Math.sin(u * o.fr * 2.3 + o.ph * 2 - v * 2.0) * Math.abs(v) * v * v * u
      - 0.10 * Math.exp(-(v * v) / 0.02));

    const twist = o.tw * u, ct = Math.cos(twist), st = Math.sin(twist);
    const side = v * w * ct - off * st;
    const normal = v * w * st + off * ct;
    const radial = rr - Math.cos(phi) * normal;
    const axial = zz + Math.sin(phi) * normal;
    const tangent = side + o.bend * u * u * o.L;
    return [ca * radial - sa * tangent, sa * radial + ca * tangent, axial];
  }

  function inner(u) {
    const phi = angle[Math.round(clamp(u) * steps)];
    return [-Math.cos(phi) * ca, -Math.cos(phi) * sa, Math.sin(phi)];
  }

  return { pos, width, inner };
}
