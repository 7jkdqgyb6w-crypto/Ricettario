(() => {
  'use strict';
  document.querySelectorAll('[data-photo-print]').forEach(button => button.addEventListener('click', event => {
    event.preventDefault();
    window.print();
  }));
  document.querySelectorAll('[data-photo-copy]').forEach(button => button.addEventListener('click', async event => {
    event.preventDefault();
    const originalTitle = button.title;
    try {
      await navigator.clipboard.writeText(window.location.href);
      button.title = 'Link copiato';
    } catch (_error) {
      window.prompt('Copia il link della pagina:', window.location.href);
    }
    window.setTimeout(() => { button.title = originalTitle; }, 1800);
  }));
  const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('it').trim();
  const form = document.querySelector('[data-photo-filters]');
  if (form) {
    const list = document.querySelector('.photo-catalog .photo-album-list');
    const rows = [...document.querySelectorAll('[data-photo-album]')];
    const result = document.querySelector('[data-photo-result]');
    const empty = document.querySelector('[data-photo-empty]');
    const orderLabels = {time: 'dal più recente', place: 'per luogo', title: 'per titolo'};
    function compareRows(left, right, order) {
      if (order === 'time') {
        const delta = Number(right.dataset.year) - Number(left.dataset.year);
        if (delta) return delta;
      }
      if (order === 'place') {
        const delta = left.dataset.placeLabel.localeCompare(right.dataset.placeLabel, 'it');
        if (delta) return delta;
      }
      return left.dataset.title.localeCompare(right.dataset.title, 'it');
    }
    function update() {
      const query = normalize(form.elements.q.value);
      const decade = form.elements.decade.value;
      const place = form.elements.place.value;
      const order = form.elements.order.value || 'time';
      rows.sort((left, right) => compareRows(left, right, order)).forEach(row => list.append(row));
      let count = 0;
      rows.forEach(row => {
        const match = (!query || row.dataset.title.includes(query)) && (!decade || row.dataset.decade === decade) && (!place || row.dataset.places.split(' ').includes(place));
        row.hidden = !match;
        if (match) count++;
      });
      result.textContent = `${count} ${count === 1 ? 'raccolta' : 'raccolte'} su ${rows.length} · ${orderLabels[order]}`;
      empty.hidden = count !== 0;
      syncPlaceLabel();
      const url = new URL(location.href);
      for (const name of ['q', 'decade', 'place', 'order']) {
        const value = form.elements[name].value;
        if (value && !(name === 'order' && value === 'time')) url.searchParams.set(name, value);
        else url.searchParams.delete(name);
      }
      history.replaceState(null, '', url);
    }
    const picker = form.querySelector('[data-photo-place-picker]');
    const placeControl = form.elements.place;
    const placeOptions = [...placeControl.options].map(option => ({
      value: option.value, label: option.textContent,
      search: normalize(option.textContent + ' ' + (option.dataset.search || ''))
    }));
    const searchPlace = picker?.querySelector('[data-photo-place-search]');
    const choices = picker?.querySelector('[data-photo-place-choices]');
    function syncPlaceLabel() {
      if (!picker) return;
      const current = placeOptions.find(option => option.value === placeControl.value) || placeOptions[0];
      picker.querySelector('#photo-place-current').textContent = current.label;
      picker.querySelector('summary').title = current.label;
    }
    function renderPlaceChoices() {
      if (!picker) return;
      const query = normalize(searchPlace.value);
      const matches = placeOptions.filter(option => option.value && (!query || option.search.includes(query)));
      // I nomi che iniziano con la ricerca precedono i soli riscontri nel contesto.
      if (query) matches.sort((a,b) => {
        const rank = option => normalize(option.label.split(' — ')[0]).startsWith(query) ? 0
          : normalize(option.label.split(' — ')[0]).includes(query) ? 1 : 2;
        return rank(a)-rank(b);
      });
      choices.replaceChildren();
      [placeOptions[0], ...matches].forEach(option => {
        const node = new Option(option.label, option.value);
        node.title = option.label;
        choices.add(node);
      });
      choices.value = placeControl.value;
      if ((query && !placeControl.value) || ![...choices.options].some(option => option.value === placeControl.value)) choices.selectedIndex = -1;
      picker.querySelector('[data-photo-place-count]').textContent = matches.length
        ? `${matches.length} ${matches.length === 1 ? 'luogo trovato' : 'luoghi trovati'}. Scegli dall’elenco per filtrare gli album.`
        : 'Nessun luogo trovato. Prova un altro nome oppure scegli Tutti i luoghi.';
    }
    if (picker) {
      let pointerChoice = false;
      const closePicker = () => { picker.open = false; picker.querySelector('summary').focus(); };
      const applyPlace = () => {
        if (choices.selectedIndex < 0) return;
        placeControl.value = choices.value;
        syncPlaceLabel(); update();
      };
      searchPlace.addEventListener('input', event => { event.stopPropagation(); renderPlaceChoices(); });
      searchPlace.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown' || event.key === 'Enter') { event.preventDefault(); choices.focus(); if (choices.selectedIndex < 1 && choices.options.length > 1) choices.selectedIndex = 1; }
      });
      choices.addEventListener('pointerdown', () => { pointerChoice = true; });
      choices.addEventListener('keydown', event => {
        pointerChoice = false;
        if (event.key === 'Enter') { event.preventDefault(); applyPlace(); closePicker(); }
      });
      choices.addEventListener('input', event => event.stopPropagation());
      choices.addEventListener('change', event => {
        event.stopPropagation(); applyPlace();
        if (pointerChoice) closePicker();
        pointerChoice = false;
      });
      picker.addEventListener('keydown', event => { if (event.key === 'Escape') {event.preventDefault(); closePicker();} });
      picker.addEventListener('toggle', () => { if (picker.open) {renderPlaceChoices(); searchPlace.focus();} });
      document.addEventListener('pointerdown', event => { if (picker.open && !picker.contains(event.target)) picker.open = false; });
      form.addEventListener('reset', () => setTimeout(() => {searchPlace.value = ''; renderPlaceChoices(); syncPlaceLabel(); picker.open = false;}, 0));
      renderPlaceChoices(); syncPlaceLabel();
    }

    const initial = new URLSearchParams(location.search);
    for (const name of ['q', 'decade', 'place', 'order']) {
      const control = form.elements[name];
      if (!initial.has(name)) continue;
      if (control.tagName !== 'SELECT' || [...control.options].some(option => option.value === initial.get(name))) control.value = initial.get(name);
    }
    renderPlaceChoices(); syncPlaceLabel();
    form.hidden = false;
    form.addEventListener('input', update);
    form.addEventListener('change', update);
    form.addEventListener('submit', event => { event.preventDefault(); update(); });
    form.addEventListener('reset', () => setTimeout(update, 0));
    update();
  }

  const gallery = document.querySelector('[data-photo-gallery]');
  const dialog = document.querySelector('[data-photo-lightbox]');
  if (!gallery || !dialog || typeof dialog.showModal !== 'function') return;
  const links = [...gallery.querySelectorAll('[data-photo-open]')];
  const image = dialog.querySelector('img');
  const caption = dialog.querySelector('[data-photo-caption]');
  const closeButton = dialog.querySelector('[data-photo-close]');
  const previousButton = dialog.querySelector('[data-photo-prev]');
  const nextButton = dialog.querySelector('[data-photo-next]');
  closeButton.title = 'Chiudi';
  previousButton.title = 'Fotografia precedente';
  nextButton.title = 'Fotografia successiva';
  const bar = dialog.querySelector('.photo-lightbox-bar');
  const zoomIn = document.createElement('button');
  const zoomOut = document.createElement('button');
  zoomIn.type = zoomOut.type = 'button';
  zoomIn.className = 'photo-lightbox-zoom';
  zoomOut.className = 'photo-lightbox-zoom';
  zoomIn.textContent = '+';
  zoomOut.textContent = '−';
  zoomIn.setAttribute('aria-label', 'Ingrandisci fotografia');
  zoomOut.setAttribute('aria-label', 'Riduci fotografia');
  zoomIn.title = 'Ingrandisci fotografia';
  zoomOut.title = 'Riduci fotografia';
  bar.insertBefore(zoomIn, closeButton);
  bar.insertBefore(zoomOut, closeButton);
  const information = window.RicettarioPhotoInformation;
  const info = information.create(dialog, bar, renderZoom);
  let swipe = null;
  let current = 0;
  let scale = 1;
  let panX = 0;
  let panY = 0;
  let dragging = false;
  let moved = false;
  let lastX = 0;
  let lastY = 0;
  let pinchDistance = 0;
  let pinchScale = 1;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  function renderZoom() {
    const maxX = Math.max(0, (image.offsetWidth * scale - image.parentElement.clientWidth) / 2);
    const maxY = Math.max(0, (image.offsetHeight * scale - image.parentElement.clientHeight) / 2);
    panX = clamp(panX, -maxX, maxX);
    panY = clamp(panY, -maxY, maxY);
    image.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
    image.classList.toggle('is-zoomed', scale > 1);
    zoomOut.disabled = scale <= 1;
    zoomIn.disabled = scale >= 6;
    if (document.activeElement === zoomOut && zoomOut.disabled) zoomIn.focus();
    if (document.activeElement === zoomIn && zoomIn.disabled) zoomOut.focus();
  }
  function setZoom(next, x = image.parentElement.getBoundingClientRect().left + image.parentElement.clientWidth / 2, y = image.parentElement.getBoundingClientRect().top + image.parentElement.clientHeight / 2) {
    const old = scale;
    scale = clamp(next, 1, 6);
    if (scale === 1) panX = panY = 0;
    else {
      panX = (panX + (image.parentElement.getBoundingClientRect().left + image.parentElement.clientWidth / 2) - x) * scale / old - ((image.parentElement.getBoundingClientRect().left + image.parentElement.clientWidth / 2) - x);
      panY = (panY + (image.parentElement.getBoundingClientRect().top + image.parentElement.clientHeight / 2) - y) * scale / old - ((image.parentElement.getBoundingClientRect().top + image.parentElement.clientHeight / 2) - y);
    }
    renderZoom();
  }
  function touchDistance(touches) {
    return Math.hypot(touches[0].clientX - touches[1].clientX,
                      touches[0].clientY - touches[1].clientY);
  }
  function show(index) {
    current = (index + links.length) % links.length;
    const link = links[current];
    image.src = link.dataset.large;
    image.alt = link.dataset.caption;
    caption.textContent = ''; caption.hidden = true;
    info.update(information.read(link, ''));
    scale = 1;
    panX = panY = 0;
    renderZoom();
  }
  links.forEach((link, index) => link.addEventListener('click', event => {
    event.preventDefault();
    info.reset();
    show(index);
    dialog.showModal();
    document.body.classList.add('photo-lightbox-open');
  }));
  closeButton.addEventListener('click', () => dialog.close());
  previousButton.addEventListener('click', () => show(current - 1));
  nextButton.addEventListener('click', () => show(current + 1));
  zoomIn.addEventListener('click', () => setZoom(scale * 1.5));
  zoomOut.addEventListener('click', () => setZoom(scale / 1.5));
  image.addEventListener('load', renderZoom);
  image.addEventListener('mousedown', event => {
    if (event.button !== 0 || scale <= 1) return;
    event.preventDefault();
    dragging = true;
    moved = false;
    lastX = event.clientX;
    lastY = event.clientY;
    image.classList.add('is-dragging');
  });
  window.addEventListener('mousemove', event => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
    panX += dx;
    panY += dy;
    lastX = event.clientX;
    lastY = event.clientY;
    renderZoom();
  });
  window.addEventListener('mouseup', () => {
    dragging = false;
    image.classList.remove('is-dragging');
  });
  image.addEventListener('click', event => {
    if (moved) { moved = false; return; }
    if (info.reveal()) { event.stopPropagation(); return; }
    if (scale === 1) setZoom(2, event.clientX, event.clientY);
  });
  image.addEventListener('touchstart', event => {
    if (event.touches.length === 1) moved = false;
    swipe = information.swipeStart(event, scale);
    if (event.touches.length === 2) {
      pinchDistance = touchDistance(event.touches);
      pinchScale = scale;
    } else if (event.touches.length === 1) {
      lastX = event.touches[0].clientX;
      lastY = event.touches[0].clientY;
    }
  }, {passive: false});
  image.addEventListener('touchmove', event => {
    swipe = information.swipeMove(swipe, event, scale);
    if (swipe && swipe.moved) moved = true;
    event.preventDefault();
    if (event.touches.length === 2 && pinchDistance) {
      const centerX = (event.touches[0].clientX + event.touches[1].clientX) / 2;
      const centerY = (event.touches[0].clientY + event.touches[1].clientY) / 2;
      setZoom(pinchScale * touchDistance(event.touches) / pinchDistance, centerX, centerY);
    } else if (event.touches.length === 1 && scale > 1) {
      panX += event.touches[0].clientX - lastX;
      panY += event.touches[0].clientY - lastY;
      renderZoom();
    }
    if (event.touches.length === 1) {
      lastX = event.touches[0].clientX;
      lastY = event.touches[0].clientY;
    }
  }, {passive: false});
  image.addEventListener('touchend', event => {
    const step = information.swipeEnd(swipe, event, scale);
    if (step) { show(current + step); moved = true; }
    if (!event.touches.length) swipe = null;
    if (event.touches.length < 2) pinchDistance = 0;
    if (event.touches.length === 1) {
      lastX = event.touches[0].clientX;
      lastY = event.touches[0].clientY;
    }
  });
  image.addEventListener('touchcancel', () => {swipe = null; pinchDistance = 0; moved = true;});
  image.addEventListener('dragstart', event => event.preventDefault());
  dialog.addEventListener('keydown', event => {
    if (event.key === '+' || event.key === '=') { event.preventDefault(); setZoom(scale * 1.5); }
    if (event.key === '-') { event.preventDefault(); setZoom(scale / 1.5); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); show(current - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); show(current + 1); }
  });
  dialog.addEventListener('close', () => {
    image.removeAttribute('src'); info.reset(); swipe = null;
    document.body.classList.remove('photo-lightbox-open');
    links[current].focus();
  });
  window.addEventListener('resize', renderZoom);
})();
