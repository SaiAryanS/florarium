import { preference, preferenceKey } from './engine/backend.js';

export function setupDiagnostics(active, change) {
  const get = id => document.getElementById(id);
  const panel = get('settings'), button = get('preferences'), select = get('backend');
  const metrics = get('metrics'), details = get('diagnostics');
  let previous = 0, elapsed = 0, frames = 0, noticeTimer, clock;

  function update() {
    const renderer = active();
    if (!renderer) return;
    const canvas = get('flower'), stats = renderer.stats;
    const ms = frames && elapsed ? elapsed / frames : 0;
    const simulation = renderer.simulation.stats;
    const rows = {
      Engine: renderer.name, FPS: ms ? (1000 / ms).toFixed(1) : '—',
      'Frame interval': ms ? ms.toFixed(2) + ' ms' : '—',
      'Flower instances': stats.instances ?? 0,
      'Particles submitted': (stats.particles ?? 0).toLocaleString(),
      'Draw calls': stats.calls ?? 0,
      'Simulation': simulation.backend,
      'Physics quality': simulation.quality,
      'Active / budget': (simulation.pollen + simulation.petals) + ' / ' + simulation.budget,
      'Pollen / petals': simulation.pollen + ' / ' + simulation.petals,
      'Simulation step': (simulation.step * 1000).toFixed(2) + ' ms',
      'Compute dispatches': simulation.dispatches.toLocaleString(),
      'Simulation buffers': (simulation.bytes / 1048576).toFixed(2) + ' MiB',
      'Tracked buffers': stats.buffers,
      'Buffer allocations': (stats.bytes / 1048576).toFixed(2) + ' MiB',
      ...(stats.ecosystem?{'Butterfly instances':stats.butterflies,...stats.ecosystem}:{}),
      Canvas: canvas.width + ' × ' + canvas.height, 'Device pixel ratio': devicePixelRatio,
    };
    frames = elapsed = 0;
    metrics.replaceChildren(...Object.entries(rows).flatMap(([key, value]) => {
      const label = document.createElement('dt'), output = document.createElement('dd');
      label.textContent = key;
      output.textContent = value;
      return [label, output];
    }));
  }

  function measure() {
    clearInterval(clock);
    previous = frames = elapsed = 0;
    if (details.open && !panel.hidden) {
      update();
      clock = setInterval(update, 750);
    }
  }
  function show(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', open);
    measure();
  }
  function notice(text) {
    get('notice').textContent = text;
    get('notice').hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { get('notice').hidden = true; }, 6000);
  }
  function report(message, busy) {
    select.disabled = busy;
    const renderer = active(), gpu = renderer?.gpu;
    get('engine-info').textContent = message || (renderer ? 'Active · ' + renderer.name : 'No renderer available.');
    if (message && !busy && panel.hidden) notice(message);
    get('capabilities').textContent = gpu
      ? Object.entries(gpu.limits).map(([k, v]) => k + ' · ' + v).join('\n') +
        '\nAdapter features\n' + (gpu.features.join(', ') || 'None reported')
      : navigator.gpu ? 'Select Auto or WebGPU to check an adapter.' : 'WebGPU API unavailable here.';
    measure();
  }

  select.value = preference();
  select.onchange = () => {
    try { localStorage.setItem(preferenceKey, select.value); } catch { notice('Renderer preference applies to this visit only.'); }
    change(select.value);
  };
  details.ontoggle = measure;
  button.onclick = () => show(panel.hidden);
  get('settings-close').onclick = () => { show(false); button.focus(); };
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !button.contains(event.target) && !panel.contains(event.target)) show(false);
  });
  document.addEventListener('keydown', event => {
    if (!panel.hidden && event.key === 'Escape') {
      show(false);
      event.stopPropagation();
      button.focus();
    }
  });
  return {
    report, notice, show,
    frame(now) {
      if (panel.hidden || !details.open) return;
      if (previous && now - previous < 1000) { elapsed += now - previous; frames++; }
      previous = now;
    },
  };
}
