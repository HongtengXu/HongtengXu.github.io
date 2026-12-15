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

// Use the displayed paper details as the source of truth. Only the key and
// publication metadata that aren't shown in the list live in data attributes.
function formatBibTeX(item, year) {
  const link = item.querySelector('h3 a');
  const data = item.dataset;
  const journal = data.type === 'journal';
  const venue = item.querySelector('.venue').firstChild.textContent.split('·')[0].trim();
  const doi = data.doi || new URL(link.href).pathname.match(/10\.\d{4,9}\/.+$/)?.[0];
  const tex = value => value.replace(/[&%#_]/g, '\\$&').replaceAll('²', '$^{2}$').replaceAll('é', "{\\'e}");
  const authors = item.querySelector('h3 + p').textContent.replaceAll('*', '').trim();
  const fields = {
    author: tex(authors.split(/,\s*/).join(' and ')),
    title: '{' + tex(link.textContent.trim()) + '}',
    journal: journal && tex(venue.replace(/ \([^)]+\)$/, '')),
    booktitle: !journal && tex(data.booktitle || venue),
    year,
    series: data.series,
    volume: data.volume,
    number: data.number,
    articleno: data.articleno,
    pages: data.pages,
    publisher: data.publisher,
    doi,
    url: !doi && link.href
  };
  const lines = Object.entries(fields).filter(([, value]) => value)
    .map(([name, value]) => '  ' + name + ' = {' + value + '}');
  return (journal ? '@article{' : '@inproceedings{') + data.cite + ',\n' + lines.join(',\n') + '\n}';
}

function setupCitations(groups) {
  const dialog = document.getElementById('bibtex-dialog');
  if (!dialog?.showModal) return;
  const tag = document.getElementById('bibtex-tag').content.firstElementChild;
  const citation = dialog.querySelector('pre');
  const copy = dialog.querySelector('.copy-bibtex');
  const label = copy.querySelector('span');
  const status = dialog.querySelector('[role=status]');
  let timer;
  function resetCopy() {
    clearTimeout(timer);
    copy.classList.remove('success');
    label.textContent = 'Copy';
    status.textContent = '';
  }

  for (const { year, items } of groups) {
    for (const { item } of items) {
      const title = item.querySelector('h3 a');
      const button = tag.cloneNode(true);
      button.setAttribute('aria-label', 'BibTeX for ' + title.textContent);
      title.after('\u00a0', button);
      button.addEventListener('click', () => {
        resetCopy();
        citation.textContent = formatBibTeX(item, year);
        dialog.showModal();
        citation.scrollTop = 0;
      });
    }
  }
  dialog.querySelector('.close-bibtex').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  copy.addEventListener('click', async () => {
    const text = citation.textContent;
    resetCopy();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      if (!dialog.open || citation.textContent !== text) return;
      // Keep the entry selected for manual copying if both clipboard methods fail.
      citation.focus();
      window.getSelection().selectAllChildren(citation);
      let copied = false;
      try { copied = document.execCommand?.('copy'); } catch { /* Clipboard access is blocked. */ }
      if (!copied) {
        status.textContent = 'Citation selected. Use your device’s Copy command.';
        return;
      }
      window.getSelection().removeAllRanges();
      copy.focus();
    }
    if (!dialog.open || citation.textContent !== text) return;
    copy.classList.add('success');
    label.textContent = 'Copied';
    timer = setTimeout(resetCopy, 2000);
  });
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
  // Add the tags after capturing search text so they don't affect filtering.
  setupCitations(groups);
});
