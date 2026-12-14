import { frame, scale } from '../engine/math.js';
import { oval } from '../engine/botany.js';

// Each bloom has its own facing direction and roll. Local +Z projects
// out of the throat, so the lip can curve forward independently of the stem.
export function orchidFrame(center, axis, radius, roll) {
  const fr = frame(center, axis);
  const c = Math.cos(roll), s = Math.sin(roll);
  const at = (x, y, z) => fr.pt(scale([c * x - s * y, s * x + c * y, z], radius));
  const radial = (a, r, side, z) =>
    at(r * Math.cos(a) - side * Math.sin(a), r * Math.sin(a) + side * Math.cos(a), z);

  function column(g, size) {
    const w = size * radius;
    oval(g, at(0, 0.048, 0.19), axis, 0.083 * w, 0.175 * w, [0.96, 0.62, 0.69], 690);
    oval(g, at(0, 0.064, 0.34), axis, 0.084 * w, 0.073 * w, [1, 0.94, 0.84], 580);
    for (const sign of [-1, 1]) {
      g.pollen(at(sign * 0.034, -0.008, 0.38));
      oval(g, at(sign * 0.034, -0.008, 0.38), axis, 0.024 * w, 0.033 * w, [1, 0.7, 0.07], 130);
    }
  }
  return { at, radial, column };
}
