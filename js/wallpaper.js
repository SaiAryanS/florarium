import { record, formats } from './cinema/video.js';
import { editor } from './cinema/editor.js';
import { clamp } from './engine/math.js';
import { defaultCamera, previewScene } from './engine/preview.js';
import { finish } from './engine/finish.js';

const presets = {
  Desktop: [
    ['Full HD', 1920, 1080], ['QHD', 2560, 1440], ['4K UHD', 3840, 2160],
    ['Ultrawide', 3440, 1440], ['Super Ultrawide', 5120, 1440],
  ],
  Apple: [
    ['MacBook Air 13-inch', 2560, 1664], ['MacBook Air 15-inch', 2880, 1864],
    ['MacBook Pro 14-inch', 3024, 1964], ['MacBook Pro 16-inch', 3456, 2234],
    ['iPhone 16 Pro', 1206, 2622], ['iPad Air 10.9-inch', 1640, 2360],
  ],
  General: [['Square', 1080, 1080], ['Portrait', 1080, 1920]],
};

const get = id => document.getElementById(id);
const dialog = get('paper'), canvas = get('print'), frame = get('frame');
const preset = get('preset'), width = get('paper-width'), height = get('paper-height');
const format = get('format'), background = get('background'), quality = get('quality');
const freeze = get('freeze'), save = get('export'), message = get('paper-message');
const zoom = get('paper-zoom'), density = get('paper-density');
const ranges = dialog.querySelectorAll('input[type=range]');

for (const [title, sizes] of Object.entries(presets)) {
  const group = document.createElement('optgroup');
  group.label = title;
  for (const [name, w, h] of sizes) group.append(new Option(name + ' · ' + w + ' × ' + h, w + 'x' + h));
  preset.append(group);
}
preset.add(new Option('Custom size', 'custom'));
const probe = document.createElement('canvas');
probe.width = probe.height = 1;
if (probe.toDataURL('image/webp').startsWith('data:image/webp')) format.add(new Option('WebP', 'webp'));

function fit() {
  if (!dialog.open || !width.validity.valid || !height.validity.valid) return;
  const mat = get('mat');
  const ratio = width.valueAsNumber / height.valueAsNumber;
  const w = Math.min(mat.clientWidth, mat.clientHeight * ratio);
  frame.style.width = w + 'px';
  frame.style.height = w / ratio + 'px';
}
new ResizeObserver(fit).observe(get('mat'));

function fileName(name) {
  const slug = name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 75).replace(/^-|-$/g, '');
  return (slug || 'florarium') + '-' + width.value + 'x' + height.value + '.' + format.value;
}

export function openWallpaper(source, done) {
  const view = defaultCamera();
  const env=get('paper-env');
  env.replaceChildren();
  const refresh=editor(env,()=>source.environment,()=>{
    if(ready&&frozen&&source.items&&!source.ecosystem?.enabled)scene.advance(0);
    background.value=source.environment.enabled?'environment':'black';
    update(background);
  },()=>!frozen);
  let ready = false, frozen = true, pan = false, drag, last = 0, raf = 0, timer;
  let painting, revision = 0;
  let exact = false, exporting = false, changed = false, sceneClosed = false;
  const scene = previewScene(source, () => { ready = true; schedule(true); }, fail);

  function fail(text) {
    save.disabled = film.disabled = true;
    message.textContent = text;
    message.hidden = false;
    setFrozen(true);
  }

  function valid() {
    return width.validity.valid && height.validity.valid && width.value * height.value <= 24000000;
  }

  async function tick(now) {
    raf = 0;
    if (!ready || !valid() || !dialog.open || exporting) return;
    if (painting) { raf = requestAnimationFrame(tick); return; }
    if (!frozen) {
      const dt = last ? Math.min((now - last) / 1000, 0.08) : 0;
      last = now;
      const speed = source.settings?.speed ?? 1;
      const flight = source.transition;
      const elapsed = dt * (flight ? speed + (flight.settings.speed - speed) * flight.progress : speed);
      source.time += elapsed;
      if (source.replaying && !flight) source.settings.bloom = Math.min(1, source.settings.bloom + elapsed / 6.5);
      if (source.settings?.auto && !source.transition) source.orbit += elapsed * 0.16;
      if (source.transition) {
        source.transition.progress += dt / 2.65;
        if (source.transition.progress >= 1) {
          Object.assign(source, source.transition, { transition: null });
          get('paper-name').textContent = source.name = source.flower.name;
          if (view.density == null) {
            density.value = Math.round(source.settings.density * 100);
            density.nextElementSibling.value = density.value + '%';
          }
        }
      }
      scene.advance(dt);refresh(true);
    }
    try {
      painting = paint(exact);
      await painting;
      if (!raf && !frozen && !exporting && !sceneClosed) raf = requestAnimationFrame(tick);
    } catch (error) {
      if (!sceneClosed) fail(error.message);
    } finally {
      painting = null;
    }
  }

  async function paint(atSize) {
    const w = width.valueAsNumber, h = height.valueAsNumber;
    const scale = atSize ? 1 : Math.min(1, 1350 / Math.max(w, h));
    const current = revision;
    source.sky=background.value==='environment';
    const ctx = await scene.render(canvas, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), { ...view });
    if (!ctx || sceneClosed) return;
    finish(ctx, {
      background: background.value==='environment'?'black':background.value, base: get('base').value, end: get('end').value,
      bloom: get('light-bloom').checked, glow: get('glow').checked, vignette: get('vignette').checked,
    });
    if (ctx.isContextLost?.()) throw new Error('The image is too large for this browser. Try a smaller size.');
    if (current !== revision || !valid()) return;
    changed = false;
    message.hidden = true;
    save.disabled = exporting;
    film.disabled=exporting||!types.options.length;
  }

  // Interactive motion uses a smaller projection. Once settled the preview
  // canvas itself becomes the full-resolution file, including the effects.
  function schedule(atSize = false) {
    clearTimeout(timer);
    revision++;
    if (!valid()) return fail('Use 64–16,384 whole pixels per side and at most 24 megapixels.');
    fit();
    changed = true;
    if (!ready || exporting) return;
    exact = atSize && frozen;
    if (!raf) raf = requestAnimationFrame(tick);
    if (frozen && !atSize) timer = setTimeout(() => schedule(true), 175);
  }

  function setFrozen(value) {
    frozen = value;
    last = 0;
    freeze.setAttribute('aria-label', frozen ? 'Play animation' : 'Freeze animation');
    freeze.textContent = frozen ? 'Play' : 'Freeze';
    freeze.title = frozen ? 'Resume animation' : 'Freeze this frame';
  }

  function mode(value) {
    pan = value;
    get('orbit').setAttribute('aria-pressed', !pan);
    get('pan').setAttribute('aria-pressed', pan);
    canvas.style.cursor = pan ? 'move' : 'grab';
  }

  function move(dx, dy, shift) {
    if (pan || shift) {
      view.x = clamp(view.x + dx, -2, 2);
      view.y = clamp(view.y + dy, -2, 2);
    } else {
      view.yaw += dx * 4;
      view.pitch = clamp(view.pitch + dy * 2.7, -Math.PI, Math.PI);
    }
    schedule();
  }

  function clean(value) {
    dialog.classList.toggle('clean', value);
    if (value) canvas.focus();
    else get('paper-clean').focus();
  }

  function update(field) {
    if (field === preset && preset.value !== 'custom') {
      [width.value, height.value] = preset.value.split('x');
    }
    if (field === width || field === height) preset.value = 'custom';
    const movie=get('video-size');
    if(movie.value!==[width.value,height.value,get('video-fps').value].join('x'))movie.value='';
    const transparent = background.value === 'transparent';
    if (transparent) format.value = 'png';
    format.disabled = transparent;
    quality.parentElement.hidden = format.value === 'png';
    get('base').hidden = !['gradient', 'solid'].includes(background.value);
    get('end').hidden = background.value !== 'gradient';
    frame.classList.toggle('alpha', transparent);
    frame.classList.toggle('device', get('device').checked);
    frame.classList.toggle('guides', get('guides').checked);
    for (const input of ranges) input.nextElementSibling.value = input.value + '%';
    view.zoom = zoom.value / 100;
    view.brightness = get('brightness').value / 100;
    if (field === density) view.density = density.value / 100;
    if (![quality, format, get('guides'), get('device')].includes(field)) schedule();
  }

  const film=get('record'),types=get('video-type'),report=get('video-info'),bar=get('video-progress');
  const controls=get('paper-options');
  let abort;
  types.replaceChildren(...formats().map(([type,title])=>new Option(title,type)));
  get('video-grow').parentElement.hidden=!source.items;
  film.disabled=true;
  report.textContent=types.options.length?'':'This browser does not offer a supported video encoder.';
  get('video-fps').onchange=()=>get('video-size').value='';
  get('video-size').onchange=e=>{
    if(!e.target.value)return;
    const [w,h,fps]=e.target.value.split('x');
    width.value=w;height.value=h;get('video-fps').value=fps;
    update(width);
  };
  get('cancel-film').onclick=()=>abort?.abort();
  film.onclick=async()=>{
    if(exporting||!ready||!valid())return;
    const options={type:types.value,width:+width.value,height:+height.value,seconds:+get('video-duration').value,
      fps:+get('video-fps').value,quality:+get('video-quality').value,speed:+get('video-speed').value,
      loop:get('video-loop').checked,grow:get('video-grow').checked};
    if(background.value==='transparent'){report.textContent='Select an opaque video background.';return;}
    abort=new AbortController();
    exporting=controls.inert=get('artboard').inert=film.disabled=save.disabled=true;
    bar.hidden=false;bar.firstElementChild.value=0;
    report.textContent='Preparing '+options.seconds+' s clip…';
    clearTimeout(timer);cancelAnimationFrame(raf);raf=0;
    try{
      await painting;
      if(sceneClosed)return;
      source.sky=background.value==='environment';
      const start=performance.now();
      const blob=await record(source,scene,{...view},{
        background:source.sky?'black':background.value,base:get('base').value,end:get('end').value,
        bloom:get('light-bloom').checked,glow:get('glow').checked,vignette:get('vignette').checked,
      },options,f=>{
        if(sceneClosed)return;
        bar.firstElementChild.value=f;
        const eta=Math.ceil((performance.now()-start)/1000*(1-f)/f);
        report.textContent=Math.round(100*f)+'% · '+(eta?'about '+eta+' s left':'finishing…');
      },abort.signal);
      if(sceneClosed)return;
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download=fileName(source.name).replace(/\.[^.]+$/, '-'+options.fps+'fps.'+blob.type.split('/')[1]);
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      report.textContent='Saved '+options.seconds+' s · '+(blob.size/1048576).toFixed(1)+' MiB';
    }catch(e){
      if(!sceneClosed)report.textContent=abort.signal.aborted?'Recording cancelled.':'Video failed. '+e.message;
    }finally{
      if(!sceneClosed){
        exporting=controls.inert=get('artboard').inert=film.disabled=save.disabled=false;
        bar.hidden=true;last=0;
        if(changed||!frozen)schedule(frozen);
      }
    }
  };

  async function download() {
    if (!ready || !valid() || exporting || save.disabled) return;
    exporting = film.disabled = save.disabled = true;
    save.textContent = 'Preparing image…';
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    raf = 0;
    get('paper-options').inert = get('artboard').inert = true;
    const mime = 'image/' + format.value;
    const name = fileName(source.name);
    try {
      // No clock advance between the last displayed pose and the high-res draw.
      await painting;
      if (sceneClosed) return;
      if (changed || canvas.width !== width.valueAsNumber || canvas.height !== height.valueAsNumber) await paint(true);
      if (sceneClosed) return;
      const blob = await new Promise(resolve => canvas.toBlob(resolve, mime, quality.value / 100));
      if (!dialog.open || sceneClosed) return;
      if (!blob || blob.type !== mime) throw new Error('Encoding failed. Try PNG or a smaller size.');
      const anchor = document.createElement('a');
      anchor.href = URL.createObjectURL(blob);
      anchor.download = name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
    } catch (error) {
      if (!sceneClosed) fail(error.message);
    } finally {
      if (!sceneClosed) {
        get('paper-options').inert = get('artboard').inert = false;
        exporting = false;
        save.textContent = 'Export wallpaper';
        save.disabled = !valid();film.disabled=!types.options.length;
        last = 0;
        if (changed || !frozen) schedule(frozen);
      }
    }
  }

  get('paper-name').textContent = source.name;
  dialog.classList.remove('clean');
  get('paper-options').scrollTop = 0;
  get('video-size').value='';
  for (const input of dialog.querySelectorAll('input:not([data-env])')) {
    input.value = input.defaultValue;
    input.checked = false;
  }
  density.value = Math.round(100 * (source.settings?.density ?? 1));
  background.value = source.environment.enabled?'environment':'black';
  format.value = 'png';
  preset.selectedIndex = 0;
  save.disabled = true;
  save.textContent = 'Export wallpaper';
  message.textContent = 'Preparing composition…';
  message.hidden = false;
  setFrozen(true);
  mode(false);
  dialog.showModal();
  update(preset);
  get('paper-options').oninput = event => {if(!event.target.closest('.movie-box'))update(event.target);};
  get('swap').onclick = () => {
    [width.value, height.value] = [height.value, width.value];
    get('video-size').value='';
    const size = width.value + 'x' + height.value;
    preset.value = [...preset.options].some(option => option.value === size) ? size : 'custom';
    schedule();
  };
  get('orbit').onclick = () => mode(false);
  get('pan').onclick = () => mode(true);
  get('reframe').onclick = () => {
    Object.assign(view, { yaw: 0, pitch: 0, x: 0, y: 0 });
    zoom.value = 100;
    update(zoom);
  };
  freeze.onclick = () => { setFrozen(!frozen); schedule(frozen); };
  get('paper-clean').onclick = () => clean(true);
  dialog.querySelector('.dismiss').onclick = () => dialog.close();
  dialog.oncancel = event => {
    if (dialog.classList.contains('clean')) {
      event.preventDefault();
      clean(false);
    }
  };
  save.onclick = download;
  get('mat').onclick = () => { if (dialog.classList.contains('clean')) clean(false); };
  canvas.onpointerdown = event => {
    if (dialog.classList.contains('clean') || event.button || !event.isPrimary) return;
    canvas.setPointerCapture(event.pointerId);
    drag = event;
  };
  canvas.onpointermove = event => {
    if (drag?.pointerId !== event.pointerId) return;
    move((event.clientX - drag.clientX) / frame.clientWidth, (event.clientY - drag.clientY) / frame.clientHeight, event.shiftKey);
    drag = event;
  };
  canvas.onlostpointercapture = () => { drag = null; };
  canvas.onwheel = event => {
    event.preventDefault();
    zoom.value = zoom.value * Math.exp(-event.deltaY * 0.0015);
    update(zoom);
  };
  canvas.onkeydown = event => {
    const arrow = { ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0] }[event.key];
    if (!arrow) return;
    event.preventDefault();
    move(arrow[0] * 0.025, arrow[1] * 0.025, event.shiftKey);
  };
  dialog.onclose = () => {
    abort?.abort();bar.hidden=true;
    get('paper-options').inert = get('artboard').inert = false;
    sceneClosed = true;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    scene.close();
    canvas.width = canvas.height = 1;
    done();
  };
}
