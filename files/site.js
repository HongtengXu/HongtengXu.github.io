// Read the saved preference before the first paint.
const root = document.documentElement;
try {
  root.dataset.theme = localStorage.getItem('theme') || 'light';
} catch { /* Storage may be disabled. */ }

document.addEventListener('DOMContentLoaded', () => {
  const theme = document.querySelector('.theme');
  theme.hidden = false;
  theme.setAttribute('aria-label', 'Dark mode');
  theme.setAttribute('aria-pressed', root.dataset.theme === 'dark');
  theme.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    theme.setAttribute('aria-pressed', root.dataset.theme === 'dark');
    try { localStorage.setItem('theme', root.dataset.theme); } catch {}
  });

  const menu = document.querySelector('.menu-toggle');
  menu.hidden = false;
  function toggleMenu(open) {
    menu.setAttribute('aria-expanded', open);
    document.querySelector('.bar').classList.toggle('expanded', open);
    if (open) document.querySelector('#navigation a').focus();
  }
  menu.addEventListener('click', () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      toggleMenu(false);
      menu.focus();
    }
  });

  const copy = document.querySelector('.copy-email');
  if (copy && navigator.clipboard) {
    const status = document.querySelector('.email [role=status]');
    let timer;
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      clearTimeout(timer);
      try {
        await navigator.clipboard.writeText(document.querySelector('.email a').textContent.trim());
        status.textContent = 'Copied';
        copy.classList.add('success');
      } catch {
        status.textContent = 'Copy failed';
      }
      timer = setTimeout(() => {
        copy.classList.remove('success');
        status.textContent = '';
      }, 2000);
    });
  }

  const curves = document.getElementById('curves');
  if (curves) drawContours(curves);

  const viewer = document.getElementById('figure-viewer');
  if (viewer?.showModal) {
    for (const link of document.querySelectorAll('.paper-figure')) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const fullSize = document.createElement('a');
        fullSize.className = 'full-size';
        fullSize.setAttribute('aria-label', 'Open full-size image');
        fullSize.href = link.querySelector('img').currentSrc || link.href;
        const image = link.firstElementChild.cloneNode(true);
        fullSize.append(image);
        fullSize.querySelector('img').loading = 'eager';
        const description = viewer.querySelector('#figure-description');
        description.before(fullSize);
        description.textContent = link.querySelector('img').alt;
        viewer.querySelector('h3').textContent = link.dataset.caption;
        viewer.showModal();
      });
    }
    viewer.querySelector('button').addEventListener('click', () => viewer.close());
    viewer.addEventListener('close', () => viewer.querySelector('.full-size')?.remove());
    viewer.addEventListener('click', event => {
      if (event.target === viewer) viewer.close();
    });
  }
});

// Closed contours around the portrait, each with a slightly shifted phase.
function drawContours(svg) {
  const { PI, sin, cos } = Math;
  function point(t, u) {
    const radius = 182 + 30 * cos(3 * t + u) + 11 * sin(2 * t - u);
    return [radius * cos(t) * 1.09, radius * sin(t) * .94];
  }
  function add(name, attributes) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    svg.append(element);
  }
  for (let i = 0; i < 32; i++) {
    const points = [];
    for (let j = 0; j < 200; j++) {
      const xy = point(j * PI / 100, i * .115 - 1.3);
      points.push(xy.map(value => value.toFixed(1)).join(','));
    }
    add('path', { d: 'M' + points.join('L') + 'Z', fill: 'none', stroke: 'currentColor',
      'stroke-width': .78, opacity: .58 });
  }
  for (const [t, u, r] of [[.45, -.8, 4.5], [2.52, -.85, 5], [4.87, -1, 3.5]]) {
    const [cx, cy] = point(t, u);
    add('circle', { cx, cy, r, fill: 'currentColor' });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const filters = document.querySelector('.filters');
  if (!filters) return;

  function redirectResearch() {
    if (location.hash === '#research') location.replace('index.html#research');
  }
  redirectResearch();
  window.addEventListener('hashchange', redirectResearch);

  const heading = document.querySelector('.pub-heading');
  const input = filters.querySelector('input');
  const years = document.getElementById('years');
  const types = document.getElementById('types');
  const favorites = filters.querySelector('.favorites');
  const status = filters.querySelector('[role=status]');
  const empty = document.querySelector('.empty');
  const normalize = value => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  const groups = Array.from(document.querySelectorAll('.year'), section => {
    const year = section.querySelector('h2').textContent;
    years.add(new Option(year, year));
    const items = Array.from(section.querySelectorAll('li'), item => ({
      item, favorite: !!item.querySelector('.favorite-tag'),
      text: normalize(item.textContent + ' ' + year)
    }));
    return { section, year, items };
  });

  function filterPapers(event) {
    // A search begun halfway down the archive should show the first match.
    const start = heading.getBoundingClientRect().bottom;
    if (event && start < 0) window.scrollBy(0, start);
    const terms = normalize(input.value.trim()).split(/\s+/);
    const onlyFavorites = favorites.getAttribute('aria-pressed') === 'true';
    let count = 0;
    for (const { section, year, items } of groups) {
      const previous = count;
      for (const { item, text, favorite } of items) {
        item.hidden = (years.value && years.value !== year) ||
          (types.value && types.value !== item.dataset.type) ||
          (onlyFavorites && !favorite) ||
          !terms.every(term => text.includes(term));
        if (!item.hidden) count++;
      }
      section.hidden = previous === count;
    }
    status.textContent = count + (count === 1 ? ' paper' : ' papers');
    empty.hidden = count > 0;
  }

  filters.hidden = false;
  filters.addEventListener('input', filterPapers);
  favorites.addEventListener('click', event => {
    favorites.setAttribute('aria-pressed', favorites.getAttribute('aria-pressed') !== 'true');
    filterPapers(event);
  });
  empty.querySelector('button').addEventListener('click', () => {
    input.value = years.value = types.value = '';
    favorites.setAttribute('aria-pressed', 'false');
    filterPapers();
    input.focus();
  });
  filterPapers();
});
