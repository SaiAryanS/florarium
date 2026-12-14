export const swatches = {
  lily: '#fe7ca9', 'spider-lily': '#ff463a', rose: '#d42147', lotus: '#ffb7d6',
  'cherry-blossom': '#ffe8f0', sunflower: '#ffca39', wisteria: '#bd99ff', 'butterfly-pea': '#7775ff',
};

export function setupSelector(flowers, onSelect) {
  const selector = document.querySelector('#selector');
  const trigger = document.querySelector('#current');
  const list = document.querySelector('#species');
  const common = document.querySelector('#common');
  const scientific = document.querySelector('#scientific');
  let selected = 0, focused = 0;
  const wrap = i => (i + flowers.length) % flowers.length;

  const options = flowers.map((flower, index) => {
    const item = document.createElement('div');
    item.id = 'species-' + flower.id;
    item.setAttribute('role', 'option');
    item.style.setProperty('--color', swatches[flower.id] ?? 'var(--mint)');
    item.textContent = flower.name;
    item.dataset.key = index + 1;
    item.addEventListener('click', () => choose(index));
    return item;
  });
  list.append(...options);
  selector.hidden = false;

  function highlight(index) {
    focused = wrap(index);
    list.setAttribute('aria-activedescendant', options[focused].id);
    options.forEach((item, i) => item.classList.toggle('focused', i === focused));
    options[focused].scrollIntoView({ block: 'nearest' });
  }

  function close(restoreFocus = true) {
    if (list.hidden) return;
    list.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  function choose(index) {
    close();
    selected = wrap(index);
    const flower = flowers[selected];
    common.textContent = flower.name;
    scientific.textContent = flower.species;
    options.forEach((item, i) => item.setAttribute('aria-selected', i === selected));
    onSelect(flower);
  }

  trigger.addEventListener('click', () => {
    if (!list.hidden) return close();
    list.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    list.focus({ preventScroll: true });
    highlight(selected);
  });
  document.querySelector('#previous').addEventListener('click', () => choose(selected - 1));
  document.querySelector('#next').addEventListener('click', () => choose(selected + 1));
  document.addEventListener('pointerdown', event => {
    if (!selector.contains(event.target)) close(false);
  });
  document.addEventListener('focusin', event => {
    if (!selector.contains(event.target)) close(false);
  });
  window.addEventListener('keydown', event => {
    if (event.target.matches('input') || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key;
    const shortcut = /^[1-9]$/.test(key) && Number(key) <= flowers.length;
    if (shortcut) {
      choose(Number(key) - 1);
      event.preventDefault();
      return;
    }
    if (!list.hidden) {
      if (key === 'Tab') return close();
      if (['ArrowDown', 'ArrowRight'].includes(key)) highlight(focused + 1);
      else if (['ArrowUp', 'ArrowLeft'].includes(key)) highlight(focused - 1);
      else if (key === 'Home') highlight(0);
      else if (key === 'End') highlight(flowers.length - 1);
      else if (key === ' ' || key === 'Enter') choose(focused);
      else if (key === 'Escape') close();
      else return;
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      choose(selected + (key === 'ArrowLeft' ? -1 : 1));
    } else if ((key === 'ArrowUp' || key === 'ArrowDown') && selector.getClientRects().length) {
      trigger.click();
    } else return;
    event.preventDefault();
  });
  choose(0);
  return { next: () => choose(selected + 1), close };
}
