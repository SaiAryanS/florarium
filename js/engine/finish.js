// Work across the assembled image so halos and gradients cross tile boundaries.
// Only the diffuse light layers are sampled at a reduced resolution.
function light(ctx, bloom, glow) {
  const { width, height } = ctx.canvas;
  const layer = document.createElement('canvas');
  const ratio = Math.min(1, 640 / Math.max(width, height));
  const w = layer.width = Math.max(1, Math.round(width * ratio));
  const h = layer.height = Math.max(1, Math.round(height * ratio));
  const small = layer.getContext('2d', { willReadFrequently: bloom });
  small.imageSmoothingQuality = 'high';
  small.drawImage(ctx.canvas, 0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  function halo(radius, strength) {
    // Spread on the small layer. Translated samples also work in browsers
    // without CanvasRenderingContext2D.filter.
    const soft = document.createElement('canvas');
    soft.width = w;
    soft.height = h;
    const blur = soft.getContext('2d');
    if ('filter' in blur) {
      blur.filter = 'blur(' + radius + 'px)';
      blur.drawImage(layer, 0, 0);
    } else {
      blur.globalCompositeOperation = 'lighter';
      blur.globalAlpha = 1 / 24;
      for (let i = 0; i < 24; i++) {
        const r = radius * Math.sqrt(i / 8);
        blur.drawImage(layer, r * Math.cos(i * 2.4), r * Math.sin(i * 2.4));
      }
    }
    ctx.globalAlpha = strength;
    ctx.drawImage(soft, 0, 0, width, height);
    soft.width = 1;
  }
  const scale = Math.min(w, h);
  if (glow) halo(Math.max(2, scale * 0.04), 0.32);
  if (bloom) {
    const pixels = small.getImageData(0, 0, w, h);
    const data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      data[i + 3] *= Math.max(0, (Math.max(data[i], data[i + 1], data[i + 2]) - 140) / 115);
    }
    small.putImageData(pixels, 0, 0);
    halo(Math.max(1, scale * 0.009), 0.28);
  }
  ctx.restore();
  layer.width = 1;
}

export function finish(ctx, { background, base, end, bloom, glow, vignette }) {
  const { width, height } = ctx.canvas;
  if (bloom || glow) light(ctx, bloom, glow);
  ctx.save();
  if (background !== 'transparent') {
    ctx.globalCompositeOperation = 'destination-over';
    if (background === 'gradient') {
      const sky = ctx.createLinearGradient(0, 0, width * 0.32, height);
      sky.addColorStop(0, base);
      sky.addColorStop(1, end);
      ctx.fillStyle = sky;
    } else ctx.fillStyle = background === 'black' ? '#000000' : base;
    ctx.fillRect(0, 0, width, height);
  }
  if (vignette) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.scale(width, height);
    const edge = ctx.createRadialGradient(0.5, 0.5, 0.22, 0.5, 0.5, 0.71);
    edge.addColorStop(0, 'transparent');
    edge.addColorStop(1, 'rgba(0,0,0,0.64)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 1, 1);
  }
  ctx.restore();
}
