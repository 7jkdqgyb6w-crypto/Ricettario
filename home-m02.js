/* Homepage discovery: independent groups, native global-search destination. */
(() => {
  'use strict';
  const shuffled = values => {
    const a = [...values];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  async function get(url) {
    const response = await fetch(url, {cache: 'no-store'});
    if (!response.ok) throw Error('Caricamento non riuscito');
    return response;
  }
  async function recipes() {
    const doc = new DOMParser().parseFromString(await (await get('/indici/ricette.html')).text(), 'text/html');
    const rows = new Map();
    doc.querySelectorAll('a[href]').forEach(a => {
      const url = new URL(a.getAttribute('href'), location.origin + '/indici/ricette.html');
      const match = url.pathname.match(/^\/ricette\/([^/]+)\/(?:index\.html)?$/);
      const title = a.textContent.trim();
      if (match && title && url.origin === location.origin && !rows.has(match[1]))
        rows.set(match[1], {id: match[1], title, href: '/ricette/' + match[1] + '/'});
    });
    return [...rows.values()];
  }
  let featurePromise;
  const features = () => featurePromise ||= get('/home-features.json').then(response => response.json());
  const recipeDetails = new Map();
  async function detail(item) {
    if (!recipeDetails.has(item.id)) recipeDetails.set(item.id, (async () => {
      const doc = new DOMParser().parseFromString(await (await get(item.href)).text(), 'text/html');
      const intro = doc.querySelector('.lead');
      const text = intro?.querySelector('p')?.textContent.trim().replace(/\s+/g, ' ') || '';
      const image = intro?.querySelector('img[src]') || doc.querySelector('.recipe-hero img[src],.step-photo img[src]');
      return {...item, excerpt: text.slice(0, 180) + (text.length > 180 ? ' (…)': ''),
        src: image ? new URL(image.getAttribute('src'), location.origin + item.href).href : ''};
    })());
    return recipeDetails.get(item.id);
  }
  function photoOrder(rows) {
    const random = shuffled(rows), albums = new Set(), first = [], rest = [];
    random.forEach(row => {
      if (albums.has(row.album_id)) rest.push(row);
      else { albums.add(row.album_id); first.push(row); }
    });
    return first.concat(rest);
  }
  function card(row, kind, onImageFailure) {
    const article = document.createElement('article'); article.className = 'home-card'; article.dataset.id = row.id;
    if (row.album_id) article.dataset.albumId = row.album_id;
    const link = document.createElement(kind === 'sources' ? 'div' : 'a'); link.className = 'home-card-link'; if (kind !== 'sources') link.href = row.href;
    const media = document.createElement('div'); media.className = 'home-card-media'; media.setAttribute('aria-hidden', 'true');
    if (row.src) {
      const img = document.createElement('img'); img.src = row.src; img.alt = ''; img.loading = 'lazy';
      img.addEventListener('error', () => { if (kind === 'excellences') { article.remove(); onImageFailure(row.id); } else { img.remove(); link.classList.remove('has-image'); } }, {once: true}); media.append(img); link.classList.add('has-image');
    }
    link.append(media);
    const copy = document.createElement('div'), title = document.createElement('h3'); title.textContent = row.title; copy.append(title);
    if (kind !== 'photography' && row.excerpt) { const p = document.createElement('p'); p.textContent = row.excerpt; copy.append(p); }
    link.append(copy); article.append(link);
    if (row.src && row.rights) {
      const credit = document.createElement('p'); credit.className = 'home-image-credit';
      const source = document.createElement('a'); source.href = row.rights.source_page_url;
      source.textContent = row.rights.author || row.rights.source_label || 'scheda editoriale'; source.title = row.rights.source_label || '';
      source.target = '_blank'; source.rel = 'noopener noreferrer';
      if (row.rights.status === 'not_stated_in_editorial_card') {
        credit.append('Provenienza: ', source, '. Crediti fotografici non riportati nella scheda.');
      } else if (row.rights.credit_text && !row.rights.license) {
        credit.append(row.rights.credit_text, ' · ', source);
      } else {
        credit.append('Immagine: ', source, ' · ');
        if (row.rights.license_url) {
          const license = document.createElement('a'); license.href = row.rights.license_url;
          license.textContent = row.rights.license; license.target = '_blank'; license.rel = 'noopener noreferrer'; credit.append(license);
        } else credit.append(row.rights.license);
      }
      article.append(credit);
    }
    return article;
  }
  async function group(section) {
    const kind = section.dataset.homeDiscovery, photography = kind === 'photography';
    const list = section.querySelector('.home-discovery-grid'), count = section.querySelector('[data-count]');
    const refresh = section.querySelector('[data-refresh]'), more = section.querySelector('[data-more]'), all = section.querySelector('[data-all]'), collapse = section.querySelector('[data-collapse]');
    let rows = [], order = [], visible = 4, busy = false;
    const initialOrder = () => photography ? photoOrder(rows) : shuffled(rows);
    function disable(value) { [refresh, more, all, collapse].filter(Boolean).forEach(b => b.disabled = value); }
    async function render() {
      busy = true; disable(true); list.setAttribute('aria-busy', 'true');
      try {
        const wanted = order.slice(0, visible);
        section.dataset.available = String(rows.length);
        const details = kind === 'recipes' ? await Promise.all(wanted.map(detail)) : wanted;
        list.replaceChildren(...details.map(row => card(row, kind, removeUnavailable)));
        list.classList.toggle('is-expanded', visible > 4);
        count.textContent = rows.length ? 'Proposte aggiornate.' : (photography ? 'Nessuna fotografia selezionata.' : 'Nessuna proposta disponibile.');
        count.classList.toggle('sr-only', rows.length > 0);
        section.querySelector('.home-discovery-heading').hidden = rows.length === 0;
        section.querySelector('.home-discovery-actions').hidden = rows.length <= 4;
        more.hidden = visible >= rows.length;
        all.hidden = rows.length <= 4;
        const complete = visible >= rows.length;
        all.setAttribute('aria-expanded', String(complete));
        all.setAttribute('aria-label', complete ? 'Riduci a quattro proposte' : 'Espandi tutte le proposte disponibili');
        all.title = all.getAttribute('aria-label');
        all.classList.toggle('is-collapse', complete);
        if (collapse) collapse.hidden = visible <= 4 || complete;
      } finally { busy = false; disable(false); list.setAttribute('aria-busy', 'false'); }
    }
    async function removeUnavailable(id) {
      if (!rows.some(row => row.id === id)) return;
      if (busy) { setTimeout(() => removeUnavailable(id), 30); return; }
      rows = rows.filter(row => row.id !== id); order = order.filter(row => row.id !== id);
      visible = Math.min(visible, Math.max(4, rows.length));
      await render();
    }
    async function run(action) {
      if (busy) return;
      const old = {order, visible};
      try { action(); await render(); }
      catch (_) { order = old.order; visible = old.visible; count.textContent = 'Caricamento non riuscito. Riprova.'; }
    }
    refresh.addEventListener('click', () => run(() => {
      const previous = order.slice(0, 4).map(r => r.id).sort().join('|');
      order = initialOrder();
      if (order.length > 4 && order.slice(0, 4).map(r => r.id).sort().join('|') === previous)
        [order[3], order[4]] = [order[4], order[3]];
      visible = 4;
    }));
    more.addEventListener('click', () => run(() => { visible = Math.min(rows.length, visible + 6); }));
    all.addEventListener('click', () => run(() => { visible = visible >= rows.length ? 4 : rows.length; }));
    if (collapse) collapse.addEventListener('click', () => run(() => { visible = 4; }));
    try {
      if (kind === 'recipes') rows = await recipes();
      else if (photography) rows = (await (await get(section.dataset.source || '/home-photographs.json')).json()).photographs;
      else if (kind === 'excellences') rows = (await features()).excellences;
      else rows = (await (await get('/home-fonti-prova.json')).json()).sources;
      order = initialOrder(); await render(); section.dataset.ready = 'true';
    } catch (_) { count.textContent = 'Caricamento non riuscito. Riprova.'; disable(true); }
  }
  (async () => {
    const slot = document.querySelector('[data-featured-reading]');
    if (!slot) return;
    try {
      const item = (await features()).featured_article;
      if (!item) return;
      const title = document.createElement('h3'), link = document.createElement('a'), excerpt = document.createElement('p');
      link.href = item.href; link.textContent = item.title; title.append(link);
      excerpt.className = 'home-reading-excerpt'; excerpt.textContent = item.excerpt;
      slot.replaceChildren(title, excerpt); slot.hidden = false;
    } catch (_) { /* The full reading index remains available. */ }
  })();
  document.querySelectorAll('[data-home-discovery]').forEach(section => group(section));
})();
