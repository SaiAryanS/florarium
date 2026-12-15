import { butterflies, byId } from './life/butterflies.js';
import { botany as plants } from './botanical-records.js';
import { defaultCamera, previewScene } from './engine/preview.js';
import { clamp } from './engine/math.js';
import { swatches } from './selector.js';

const botany={...plants,...byId};
const get = id => document.getElementById(id);
const book = get('book'), canvas = get('specimen'), area = get('specimen-area');
const picker = get('book-picker'), search = get('book-search'), list = get('book-list');
const status = get('model-status'), pause = get('model-pause');

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function describe(entry) {
  get('plant-name').textContent = entry.common;
  get('latin').textContent = entry.scientific;
  get('family').textContent = entry.family;
  get('traits').textContent = entry.traits;
  const fields = entry.insect ? [['Range',entry.native],['Habitat',entry.habitat],['Adult diet',entry.food],['Field note',entry.fact],['Model','Stylised dorsal study. Wing patterns and flight are illustrative.']] : [
    ['Native range', entry.native], ['Flowering season', entry.season],
    ['Colours', entry.colours], ['Cultural symbolism', entry.symbolism], ['Field note', entry.fact],
  ];
  get('notes').replaceChildren(...fields.flatMap(([label, text]) => [element('dt', label), element('dd', text)]));
  get('sources').replaceChildren(...entry.references.map(([title, href]) => {
    const link = element('a', title);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }));
  get('entry').scrollTop = 0;
  canvas.setAttribute('aria-label', entry.common + ', interactive model. Drag or use arrow keys to rotate.');
}

export function openBook(source, done, catalog) {
  const flowers = catalog.filter(flower => botany[flower.id]).concat(butterflies);
  let painting, openId, blooming = false;
  let current, scene, model, camera, raf, last, drag, ready;
  let paused = source.paused || matchMedia('(prefers-reduced-motion: reduce)').matches;
  function fail(error) {
    ready = false;
    status.textContent = error;
    status.hidden = false;
  }
  function schedule() {
    if (ready && !raf && book.open) raf = requestAnimationFrame(draw);
  }
  async function draw(now) {
    raf = 0;
    if (!ready || !book.open) return;
    if (painting === scene) { schedule(); return; }
    if (!paused && last) {
      const dt = Math.min((now - last) / 1000, 0.08);
      model.time += dt;
      if(model.extras){
        const p=model.extras[0],t=model.time;
        p.fore=.21+.73*Math.sin(t*4-1.7);p.hind=.18+.62*Math.sin(t*4-1.95);
        p.x=blooming?.91*Math.sin(t*1.2):0;p.y=blooming?.51*Math.sin(t*2.15):0;
        p.rz=blooming?-34*Math.cos(t*1.2):0;
      }else if (blooming) {
        model.settings.bloom = Math.min(1, model.settings.bloom + dt / 6.5);
        if (model.settings.bloom === 1) blooming = false;
      }
    }
    last = now;
    const { clientWidth: w, clientHeight: h } = area;
    if (!w || !h) return;
    const dpr = Math.min(2, devicePixelRatio, 2000 / Math.max(w, h));
    const active = painting = scene;
    try {
      await scene.render(canvas, Math.round(w * dpr), Math.round(h * dpr), camera);
      if (scene !== active || !book.open) return;
      status.hidden = true;
      if (!paused) schedule();
    } catch (error) {
      if (scene === active && book.open) fail(error.message);
    } finally {
      if (painting === active) painting = null;
    }
  }

  function show(index) {
    blooming = false;
    current = (index + flowers.length) % flowers.length;
    const flower = flowers[current];
    picker.value = flower.id;
    get('plate').textContent = String(current + 1).padStart(2, '0') + ' / ' + flowers.length;
    for (const row of list.children) row.setAttribute('aria-current', row.value === flower.id);
    list.children[current].scrollIntoView({ block: 'nearest' });
    describe(botany[flower.id]);
    scene?.close();
    ready = false;
    last = 0;
    drag = null;
    canvas.width = 1;
    status.hidden = false;
    status.textContent = 'Growing ' + flower.name.toLowerCase() + '…';
    camera = defaultCamera();
    model = { gpu: source.gpu, flower, settings: { zoom: 0.89, density: 1 }, x: 0, y: 0, orbit: 0, time: 0 };
    get('model-bloom').textContent=flower.insect?'Fly':'Bloom';
    get('model-studio').textContent=flower.insect?'Add to garden':'Open in Studio';
    if(flower.insect)model={gpu:source.gpu,items:[],time:0,yaw:0,pitch:0,zoom:1,extras:[{id:flower.id,study:true,size:2.54}]};
    scene = previewScene(model, () => { ready = true; schedule(); }, fail);
  }

  function rotate(x, y) {
    camera.yaw += x;
    camera.pitch = clamp(camera.pitch + y, -1.5, 1.5);
    schedule();
  }

  picker.replaceChildren();
  search.value = '';
  get('no-results').hidden = true;
  list.replaceChildren(...flowers.map(({ id, name }, index) => {
    const entry = botany[id];
    picker.add(new Option(entry.common, id));
    const row = document.createElement('button');
    row.value = id;
    row.style.setProperty('--petal', entry.colour??swatches[id]);
    if(id==='morpho')row.className='collection';
    row.append(element('strong', entry.common), element('i', entry.scientific));
    row.dataset.search = [name, entry.common, entry.scientific, entry.family].join(' ').toLowerCase();
    row.onclick = () => show(index);
    return row;
  }));
  search.oninput = () => {
    const query = search.value.trim().toLowerCase();
    for (const row of list.children) row.hidden = !row.dataset.search.includes(query);
    get('no-results').hidden = !!list.querySelector('button:not([hidden])');
  };
  search.onkeydown = event => {
    if (event.key === 'Enter') list.querySelector('button:not([hidden])')?.click();
  };
  picker.onchange = () => show(picker.selectedIndex);
  get('prev-plant').onclick = () => show(current - 1);
  get('next-plant').onclick = () => show(current + 1);
  get('model-bloom').onclick = () => {
    if(model.extras){
      blooming=!blooming;
      model.extras[0].size=blooming?1.31:2.54;
      get('model-bloom').textContent=blooming?'Perch':'Fly';
    }else{
      model.settings.bloom = 0;
      blooming = true;
    }
    last = 0;
    paused = false;
    pause.textContent = 'Pause';
    schedule();
  };
  get('model-studio').onclick = () => {
    openId = flowers[current].id;
    book.close();
  };
  get('model-reset').onclick = () => { camera = defaultCamera(); schedule(); };
  pause.textContent = paused ? 'Resume' : 'Pause';
  pause.onclick = () => {
    paused = !paused;
    last = 0;
    pause.textContent = paused ? 'Resume' : 'Pause';
    schedule();
  };
  canvas.onpointerdown = event => {
    if (!event.isPrimary || event.button) return;
    canvas.setPointerCapture(event.pointerId);
    drag = event;
  };
  canvas.onpointermove = event => {
    if (drag?.pointerId !== event.pointerId) return;
    rotate((event.clientX - drag.clientX) * 0.009, (event.clientY - drag.clientY) * 0.006);
    drag = event;
  };
  canvas.onlostpointercapture = () => { drag = null; };
  canvas.onwheel = event => {
    event.preventDefault();
    camera.zoom = clamp(camera.zoom * Math.exp(-0.001 * event.deltaY), 0.5, 3);
    schedule();
  };
  book.onkeydown = event => {
    if (event.target.matches('input,select') || event.ctrlKey || event.altKey || event.metaKey) return;
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
    const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
    if (event.target === canvas && (dx || dy)) {
      event.preventDefault();
      rotate(dx * 0.18, dy * 0.15);
    } else if (dx) show(current + dx);
  };
  const resize = new ResizeObserver(schedule);
  resize.observe(area);
  book.querySelector('.dismiss').onclick = () => book.close();
  book.onclose = () => {
    resize.disconnect();
    cancelAnimationFrame(raf);
    scene?.close();
    canvas.width = canvas.height = 1;
    done();
    if(byId[openId])source.addButterfly(openId);
    else if (openId) source.openPlant(openId);
  };
  book.showModal();
  const id = source.focus ?? source.flower?.id;
  show(Math.max(0, flowers.findIndex(flower => flower.id === id)));
}
