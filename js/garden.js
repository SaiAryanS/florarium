import { createWorld,guests,update as animateVisitors } from './life/ecosystem.js';
import { ecosystemPanel } from './life/panel.js';
import { prepare } from './life/render.js';
import { gardenCamera, updateModel } from './engine/garden-pass.js';
import { bouquets, composition, gardenKey } from './compositions.js';
import { clamp } from './engine/math.js';
import { swatches } from './selector.js';

// Only the instances have transforms and editable properties. A single
// uploaded scene belongs to all live instances of a given species.
export function createGarden(canvas, catalog, renderer, requestDraw, resize, message, physics) {
  const find = id => document.getElementById(id);
  const list = find('objects');
  const picker = find('library');
  const panel = find('garden-panel');
  const tag = find('plant-tag');
  const name = find('instance-name');
  const instances = [];
  const assets = new Map();
  const fields = new Map();
  let selected, worker, pending, camera, drag;
  let active = false, initialized = false, serial = 0;
  let yaw = 0, pitch = 0, zoom = 1, seconds = 0;
  const undo = [], redo = [];
  let previous, group, loading = false, storageWarning = false;
  const eco=ecosystemPanel({
    plants:instances,selected:()=>selected,resize,
    change(key){record(key);requestDraw();},
    apply(data){
      const state=composition(data,catalog);
      restore(state);
      physics.restore(state.physics,true);
    }
  });
  function serialize() {
    return {
      version: 3, mode: 'garden', selected: instances.indexOf(selected), yaw, pitch, zoom,
      ecosystem:eco.settings,
      items:instances.map(p=>{
        const {flower,name,x,y,z,rx,ry,rz,scale,colour,bloom,phase,growing}=p;
        return {id:flower.id,name,x,y,z,rx,ry,rz,scale,colour,bloom,phase,growing,age:eco.age(p)};
      }),
    };
  }
  function record(key, save = true, persist = true) {
    if (loading || !initialized) return;
    const next = serialize();
    if (previous && save && (!key || group !== key)) {
      undo.push(previous);
      if (undo.length > 64) undo.shift();
      redo.length = 0;
    }
    group = key;
    previous = next;
    find('undo').disabled = !undo.length;
    find('redo').disabled = !redo.length;
    if (!persist) return;
    try { localStorage.setItem(gardenKey, JSON.stringify(next)); }
    catch {
      if (!storageWarning) message('Garden storage unavailable. Save JSON to keep your edits.');
      storageWarning = true;
    }
  }
  function restore(state, save = true, persist = true) {
    loading = true;
    select(null);
    drag = null;
    instances.length = 0;
    list.replaceChildren();
    yaw = state.yaw;
    pitch = state.pitch;
    setZoom(state.zoom);
    for (const { id, name, ...values } of state.items) {
      const flower = catalog.find(f => f.id === id);
      if (name) values.name = name;
      add(flower, values);
    }
    eco.restore(state.ecosystem);
    select(instances[state.selected] ?? instances.at(-1));
    loading = false;
    sync();
    record(null, save, persist);
  }
  function step(from, to) {
    if (!from.length) return;
    to.push(serialize());
    restore(from.pop(), false);
  }
  find('undo').onclick = () => step(undo, redo);
  find('redo').onclick = () => step(redo, undo);
  for (const title of Object.keys(bouquets)) find('bouquet').add(new Option(title, title));
  find('bouquet').onchange = event => {
    const items = bouquets[event.target.value];
    if (items) restore(composition({ items }, catalog));
    event.target.value = '';
  };
  panel.addEventListener('change', () => { group = null; });
  panel.addEventListener('focusout', () => { group = null; });
  window.addEventListener('keydown', event => {
    if (!editing() || (!event.ctrlKey && !event.metaKey) || event.target.closest('input,select,dialog')) return;
    const key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    find(event.shiftKey || key === 'y' ? 'redo' : 'undo').click();
  });
  const editing = () => active && !document.body.classList.contains('cinematic');

  function load() {
    if (!active || !renderer || pending) return;
    const next = instances.find(item => !item.scene);
    canvas.setAttribute('aria-busy', Boolean(next));
    canvas.setAttribute('aria-label', 'Garden with ' + instances.length + ' flowers');
    if (!next) return;
    if (!worker) {
      worker = new Worker(new URL('./generate-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data: { id, geometry } }) => {
        if (!geometry) return;
        pending = null;
        const owners = instances.filter(item => item.flower.id === id);
        if (owners.length) {
          const scene = renderer.upload(geometry, { garden: id });
          assets.set(id, scene);
          for (const item of owners) item.scene = scene;
        }
        requestDraw();
        load();
      };
      worker.onerror = () => {
        worker.terminate();
        worker = pending = null;
        canvas.setAttribute('aria-busy', 'false');
        message('Unable to load a garden flower. Reopen Garden Studio to retry.');
      };
    }
    pending = next.flower.id;
    worker.postMessage({ garden: pending });
  }

  function release() {
    worker?.terminate();
    worker = pending = null;
    if (renderer) for (const scene of assets.values()) renderer.dispose(scene);
    assets.clear();
    for (const item of instances) item.scene = null;
    camera = drag = null;
  }

  function refreshControls() {
    if (!selected) return;
    for (const [key, input] of fields) {
      if (document.activeElement !== input || input.type === 'range') input.value = selected[key];
      if (input.type === 'range') {
        const fraction = (selected[key] - Number(input.min)) / (input.max - input.min);
        input.style.setProperty('--value', fraction * 100 + '%');
        input.labels[0].querySelector('output').textContent = Math.round(selected[key] * 100) + '%';
      }
    }
    find('garden-colour').value = selected.colour ?? swatches[selected.flower.id];
    find('native-colour').setAttribute('aria-pressed', !selected.colour);
  }

  function update(key) {
    record(key);
    updateModel(selected);
    refreshControls();
    selected.row.style.setProperty('--color', selected.colour ?? swatches[selected.flower.id]);
    requestDraw();
  }

  function reveal(item) {
    if (panel.hidden || !item) return;
    const row = item.row;
    const top = row.offsetTop - list.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    if (top + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top + row.offsetHeight - list.clientHeight;
    }
  }

  function select(item) {
    selected?.row.setAttribute('aria-pressed', false);
    selected = item;
    eco.refresh();
    if (!loading && previous) {
      group = null;
      if (previous.items.length === instances.length) previous.selected = instances.indexOf(selected);
    }
    find('inspector').hidden = !selected;
    if (selected) {
      selected.row.setAttribute('aria-pressed', true);
      reveal(selected);
      name.value = selected.name;
      find('instance-species').textContent = selected.flower.species;
      tag.textContent = selected.name;
      refreshControls();
    }
    requestDraw();
  }

  function sync() {
    find('plant-count').textContent = instances.length;
    find('clear-garden').hidden = !instances.length;
    find('empty-garden').hidden = Boolean(instances.length);
    instances.forEach((item, i) => { item.row.dataset.number = String(i + 1).padStart(2, '0'); });
    for (const [id, scene] of assets) {
      if (instances.some(item => item.scene === scene)) continue;
      renderer.dispose(scene);
      assets.delete(id);
    }
    load();
    requestDraw();
  }

  // Fill gaps without moving or resizing the user's existing composition.
  // New plants in a busy arrangement start smaller and nearer the camera.
  function placement() {
    const n = instances.length;
    if (!n) return { x: 0, y: 0, z: 0, scale: 1 };
    const scale = n < 3 ? 0.84 : n < 6 ? 0.57 : 0.42;
    const z = n < 3 ? 0.35 : n < 6 ? 1.32 : 2.07;
    let best = -Infinity, position;
    for (const y of [0, -0.94, 0.86]) {
      for (const x of [0, 1.45, -1.45, 2.53, -2.53, 0.78, -0.78, 2, -2]) {
        const room = Math.min(...instances.map(item =>
          Math.hypot(x - item.x, 1.45 * (y - item.y)) / (scale + item.scale)));
        const score = room - 0.11 * Math.abs(x) - 0.26 * Math.abs(y);
        if (score > best) {
          position = { x, y, z, scale };
          best = score;
        }
      }
    }
    return position;
  }

  function add(flower, values = placement()) {
    const row = document.createElement('button');
    const item = {
      flower, scene: assets.get(flower.id), matrix: new Float32Array(16),
      row, phase: (++serial * 1.78) % 8, name: flower.name,
      age:1, growing:false, rx: 0, ry: 0, rz: 0, bloom: 1, colour: null,
      ...values,
    };
    const base = item.name;
    for (let i = 2; (!loading || !values.name) && instances.some(other => other.name === item.name); i++) item.name = base.slice(0, 42) + ' ' + i;
    row.append(document.createElement('span'));
    row.firstChild.textContent = item.name;
    row.title = item.name + ' · ' + flower.species;
    row.style.setProperty('--color', item.colour ?? swatches[flower.id]);
    row.onclick = () => select(item);
    list.append(row);
    instances.push(item);
    updateModel(item);
    if (!loading) {
      select(item);
      sync();
      record();
    }
    return item;
  }

  function showPanel(open) {
    panel.hidden = !open;
    find('layers').setAttribute('aria-expanded', open);
    document.body.classList.toggle('garden-open', active && open);
    if (open) reveal(selected);
    resize();
  }
  find('layers').onclick = () => showPanel(panel.hidden);
  find('duplicate').onclick = () => {
    const { flower, name, x, y, z, rx, ry, rz, scale, bloom, colour } = selected;
    add(flower, { age:eco.age(selected),growing:selected.growing,name, x: +(x + (x > 2.5 ? -0.7 : 0.7)).toFixed(2), y, z, rx, ry, rz, scale, bloom, colour });
  };
  find('remove').onclick = () => {
    const i = instances.indexOf(selected);
    selected.row.remove();
    instances.splice(i, 1);
    select(instances[i] ?? instances[i - 1]);
    sync();
    record();
  };
  const confirm = find('confirm-clear');
  find('clear-garden').onclick = () => {
    confirm.returnValue = '';
    confirm.showModal();
  };
  confirm.onclose = () => {
    if (confirm.returnValue !== 'clear') return;
    select(null);
    list.replaceChildren();
    instances.length = 0;
    release();
    sync();
    record();
  };
  find('add-flower').onclick = find('empty-garden').onclick = () => picker.showModal();
  find('close-library').onclick = () => picker.close();
  for (const flower of catalog) {
    const button = document.createElement('button');
    button.textContent = flower.name;
    button.dataset.flower = flower.id;
    button.style.setProperty('--color', swatches[flower.id]);
    button.onclick = () => {
      picker.close();
      if (panel.hidden) showPanel(true);
      add(flower);
    };
    find('library-items').append(button);
  }

  name.oninput = () => {
    selected.name = name.value.trim() || selected.flower.name;
    selected.row.firstChild.textContent = tag.textContent = selected.name;
    record(name);
    selected.row.title = selected.name + ' · ' + selected.flower.species;
  };
  name.onblur = () => { if (selected) name.value = selected.name; };
  name.onkeydown = event => { if (event.key === 'Enter') name.blur(); };
  for (const rotation of [false, true]) {
    const section = document.createElement('div');
    section.className = 'fields';
    for (const axis of ['x', 'y', 'z']) {
      const key = (rotation ? 'r' : '') + axis;
      const label = document.createElement('label');
      label.textContent = axis.toUpperCase();
      const input = document.createElement('input');
      input.id = 'garden-' + key;
      input.type = 'number';
      input.setAttribute('aria-label', (rotation ? 'Rotation ' : 'Position ') + axis.toUpperCase());
      input.step = rotation ? 1 : 0.05;
      input.max = rotation ? 360 : 5;
      input.min = -input.max;
      label.append(input);
      section.append(label);
      fields.set(key, input);
    }
    find(rotation ? 'orientation' : 'position').append(section);
  }
  fields.set('scale', find('scale'));
  fields.set('bloom', find('garden-bloom'));
  for (const [key, input] of fields) {
    input.oninput = () => {
      if (!Number.isFinite(input.valueAsNumber)) return;
      selected[key] = clamp(input.valueAsNumber, Number(input.min), Number(input.max));
      update(input);
    };
    input.onblur = () => { if (selected) input.value = selected[key]; };
    input.onkeydown = event => { if (event.key === 'Enter') input.blur(); };
  }
  find('garden-colour').oninput = event => {
    selected.colour = event.target.value;
    update(event.target);
  };
  find('native-colour').onclick = () => {
    selected.colour = null;
    update();
  };

  function setZoom(value) {
    zoom = clamp(value, 0.4, 2.5);
    record();
    find('reset-view').textContent = Math.round(zoom * 100) + '%';
    requestDraw();
  }
  find('reset-view').onclick = () => {
    yaw = pitch = 0;
    setZoom(1);
  };
  find('zoom-in').onclick = () => setZoom(zoom * 1.15);
  find('zoom-out').onclick = () => setZoom(zoom / 1.15);
  function attach(element) {
    canvas = element;
    drag = null;
    canvas.addEventListener('wheel', event => {
      if (!editing() || event.ctrlKey) return;
      event.preventDefault();
      setZoom(zoom * Math.exp(-0.001 * event.deltaY));
    }, { passive: false });

    let pressNumber = 0;
    canvas.addEventListener('pointerdown', async event => {
      if (!editing() || !camera || !event.isPrimary || event.button !== 0) return;
      const bounds = canvas.getBoundingClientRect();
      const state = drag = { token: ++pressNumber, id: event.pointerId, startX: event.clientX, startY: event.clientY,
        bounds, yaw, pitch, camera, pending: true };
      canvas.setPointerCapture(event.pointerId);
      let item;
      try {
        const drawn=eco.items.map(prepare);
        item = await renderer.pickGarden(drawn, camera, seconds,
          (event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height);
        if(item)item=instances.find(p=>p.row===item.row);
      } catch { return; }
      if (element !== canvas || state.token !== pressNumber || !editing() || (item && !instances.includes(item))) return;
      state.item = item;
      state.pending = false;
      if (item) {
        select(item);
        state.xyz = [item.x, item.y, item.z];
        state.depth = camera.project(...state.xyz).depth;
      }
      if (state.move) move(state, state.move);
    });

    function move(drag, event) {
      const dx = (event.clientX - drag.startX) / drag.bounds.width;
      const dy = (event.clientY - drag.startY) / drag.bounds.height;
      if (drag.item && selected === drag.item) {
        const delta = drag.camera.drag(dx, dy, drag.depth);
        [selected.x, selected.y, selected.z] = delta.map((v, i) => +clamp(drag.xyz[i] + v, -5, 5).toFixed(2));
        update(drag);
      } else {
        yaw = drag.yaw + 3.2 * dx;
        pitch = clamp(drag.pitch + 2.1 * dy, -1.2, 1.2);
        record(drag);
        requestDraw();
      }
    }
    canvas.addEventListener('pointermove', event => {
      if (!editing() || drag?.id !== event.pointerId) return;
      if (drag.pending) drag.move = event;
      else move(drag, event);
    });
    canvas.addEventListener('lostpointercapture', () => { drag = null; });
  }
  attach(canvas);

  function setActive(value) {
    active = value;
    find('garden').hidden = !active;
    document.body.classList.toggle('gardening', active);
    if (active) {
      if (!initialized) {
        initialized = true;
        let saved;
        try {
          const json = localStorage.getItem(gardenKey);
          if (json) saved = composition(JSON.parse(json), catalog);
        } catch { /* Discard an unreadable local record. */ }
        restore(saved?.items ? saved : composition({ items: bouquets['Orchid trio'] }, catalog), false, false);
      }
      showPanel(!panel.hidden);
      sync();
    } else {
      document.body.classList.remove('garden-open');
      renderer.active.life?.clear();
      renderer.active.stats.ecosystem=null;
      release();
    }
  }

  let visitors;
  function draw(dt, pan, tilt,path,e) {
    if(eco.paused)dt=0;
    seconds += dt;
    camera = gardenCamera(canvas.width / canvas.height, yaw + pan+path.yaw, pitch + tilt+path.pitch, zoom*path.zoom);
    eco.frame(dt,renderer.active,seconds,(items,shed)=>physics.update(dt,items,seconds,canvas.width*canvas.height,0,shed));
    if(e.enabled&&e.visitors&&!eco.active){
      visitors??=createWorld();
      animateVisitors(visitors,guests,instances,dt,renderer.active,seconds,()=>{});
    }else visitors=null;
    camera.extras=visitors?.extras??eco.extras;
    renderer.drawGarden(eco.items, camera, seconds);
    tag.hidden = !selected?.scene || !editing();
    if (!tag.hidden) {
      // Follow the local stem through rotations and scale changes.
      const m = selected.matrix;
      const p = camera.project(m[12] - 2.2 * m[4], m[13] - 2.2 * m[5], m[14] - 2.2 * m[6]);
      tag.hidden = p.x < 0.05 || p.x > 0.95 || p.y < 0 || p.y > 0.96;
      tag.style.left = (p.x * canvas.clientWidth + canvas.offsetLeft) + 'px';
      tag.style.top = (p.y * canvas.clientHeight + canvas.offsetTop + 9) + 'px';
    }
    return assets.size > 0 || camera.extras.length > 0;
  }

  return {
    draw, setActive, attach, serialize, restore,
    get rate(){return eco.rate;},
    get focus(){return camera?.extras?.find(p=>p.fore!=null);},
    addButterfly(id){showPanel(true);find('ecosystem').open=true;eco.add(id);},
    addPlant(id,age){
      if(age<1)eco.enableGrowth();
      add(catalog.find(f=>f.id===id),{...placement(),age,growing:age<1});
      showPanel(true);
    },
    snapshot(pan, tilt) {
      const items = eco.items.map(({ flower, matrix, scale, bloom, colour, phase,life },i) =>
        ({flower,life, matrix:matrix.slice(),scale,bloom,colour,phase,age:eco.age(instances[i]),
          baseBloom:instances[i].bloom,growing:instances[i].growing}));
      const world=visitors??eco.world;
      const agents=world.agents.map(({rand,rnd,target,last,donor,...agent})=>({
        ...structuredClone(agent),
        targetIndex:instances.findIndex(p=>p.matrix===target?.key),site:target?.j,
        lastIndex:instances.findIndex(p=>p.matrix===last),donorIndex:instances.findIndex(p=>p.matrix===donor),
      }));
      return { items, flight:{agents,elapsed:world.elapsed,time:world.time},ecosystem:eco.settings, extras:structuredClone(camera?.extras??eco.extras), yaw: yaw + pan, pitch: pitch + tilt, zoom, time: seconds,
        name: ['Garden', ...instances.slice(0, 3).map(item => item.name)].join(' '),
        focus: selected?.flower.id ?? instances[0]?.flower.id };
    },
  };
}
