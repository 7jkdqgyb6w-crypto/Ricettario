(function () {
  'use strict';
  if (window.RicettarioPhotoInformation) return;
  var style = document.createElement('link');
  style.rel = 'stylesheet'; style.href = '/foto/ui/photo-viewer-info.css?v=3';
  document.head.appendChild(style);
  var serial = 0;
  var fields = [
    ['copyright', 'Autore / attribuzione'], ['title', 'Titolo'], ['description', 'Descrizione'],
    ['editorial_place', 'Luogo attribuito alla fotografia'], ['capture_date', 'Data dello scatto'],
    ['editorial_date', 'Data editoriale della fotografia'], ['aperture', 'Diaframma'],
    ['exposure', 'Esposizione'], ['iso', 'Sensibilità'], ['focal_length', 'Lunghezza focale'],
    ['camera', 'Fotocamera'], ['lens', 'Obiettivo'], ['license', 'Condizioni registrate']
  ];
  function text(value) { return typeof value === 'string' ? value.trim() : ''; }
  function authentic(value) {
    value = text(value);
    return /^(?:(?:fotografia|foto|immagine)\s*\d+(?:\s*[-–—·]\s*foto di pierre)?|foto di pierre)$/i.test(value) ? '' : value;
  }
  function read(node, caption) {
    var result = {};
    try { result = JSON.parse(node.getAttribute('data-photo-info') || '{}'); } catch (_) {}
    if (!result || typeof result !== 'object' || Array.isArray(result)) result = {};
    try {
      var declared = node.getAttribute('src');
      var key = declared && decodeURIComponent(new URL(declared, document.baseURI).pathname);
      if (key && window.RicettarioEditorialPhotoInformation && window.RicettarioEditorialPhotoInformation[key]) {
        result = Object.assign({}, result, window.RicettarioEditorialPhotoInformation[key]);
      }
    } catch (_) {}
    var info = {};
    fields.forEach(function (field) { if (text(result[field[0]])) info[field[0]] = text(result[field[0]]); });
    if (info.title) info.title = authentic(info.title);
    var creditOnly = /^(?:foto(?:grafia)? di |©\s*)pierre(?: piccotti)?[.]?$/i.test(text(caption));
    if (!info.copyright && creditOnly) info.copyright = '© Pierre Piccotti';
    if (!info.description && !creditOnly && authentic(caption)) info.description = authentic(caption);
    return info;
  }
  function create(host, controls, onLayout) {
    // Reserve a clipped image area: zoomed pixels cannot cover the controls.
    var photograph = host.querySelector('img');
    if (photograph && !photograph.parentElement.classList.contains('photo-viewer-stage')) {
      var stage = document.createElement('div'); stage.className = 'photo-viewer-stage';
      photograph.parentNode.insertBefore(stage, photograph); stage.appendChild(photograph);
      host.classList.add('photo-viewer-framed');
    }
    var button = document.createElement('button'); button.type = 'button';
    button.className = 'photo-information-button'; button.innerHTML = '<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" focusable="false"><circle cx="16" cy="16" r="13"/><path d="M16 14v10M16 8v2"/></svg>';
    button.setAttribute('aria-label', 'Informazioni sulla fotografia'); button.title = 'Informazioni sulla fotografia';
    var panel = document.createElement('section'); panel.className = 'photo-information-panel';
    panel.id = 'photo-information-' + (++serial); panel.hidden = true;
    panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', 'Informazioni sulla fotografia');
    button.setAttribute('aria-controls', panel.id); button.setAttribute('aria-expanded', 'false');
    var close = document.createElement('button'); close.type = 'button'; close.className = 'photo-information-close';
    close.textContent = '×'; close.setAttribute('aria-label', 'Chiudi informazioni'); close.title = 'Chiudi informazioni';
    var heading = document.createElement('h2'); heading.textContent = 'Informazioni';
    var list = document.createElement('dl'); panel.append(close, heading, list);
    controls.appendChild(button); host.appendChild(panel);
    var immersive = document.createElement('button'); immersive.type = 'button';
    immersive.className = 'photo-immersive-button';
    immersive.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M4 12V4h8M20 4h8v8M28 20v8h-8M12 28H4v-8"/></svg>';
    immersive.setAttribute('aria-label', 'Nascondi comandi');
    immersive.setAttribute('aria-pressed', 'false');
    immersive.title = 'Nascondi comandi; tocca la foto per mostrarli';
    controls.insertBefore(immersive, button);
    if (!host.hasAttribute('tabindex')) host.setAttribute('tabindex', '-1');
    function setImmersive(active, focus) {
      host.classList.toggle('photo-viewer-immersive', active);
      immersive.setAttribute('aria-pressed', String(active));
      if (active) visible(false, false);
      if (focus) (active ? host : immersive).focus({preventScroll:true});
      if (onLayout) onLayout();
    }
    function reveal() {
      if (!host.classList.contains('photo-viewer-immersive')) return false;
      setImmersive(false, true); return true;
    }
    immersive.addEventListener('click', function(event) {event.stopPropagation();setImmersive(true, true);});
    host.addEventListener('keydown', function(event) {
      if (event.key === 'Escape' && host.classList.contains('photo-viewer-immersive')) {
        event.preventDefault(); event.stopImmediatePropagation(); reveal();
      }
    }, true);
    // Legacy single-image fallbacks have no pan/swipe handler to arbitrate taps.
    if (!onLayout) host.addEventListener('click', function(event) {
      if (event.target === photograph && reveal()) {event.preventDefault();event.stopImmediatePropagation();}
    }, true);

    function visible(open, focus) {
      panel.hidden = !open; button.setAttribute('aria-expanded', String(open));
      if (focus) (open ? close : button).focus();
    }
    button.addEventListener('click', function (event) { event.stopPropagation(); visible(panel.hidden, true); });
    close.addEventListener('click', function (event) { event.stopPropagation(); visible(false, true); });
    panel.addEventListener('click', function (event) { event.stopPropagation(); });
    return {
      update: function (info) {
        list.replaceChildren();
        fields.forEach(function (field) {
          var value = text((info || {})[field[0]]); if (!value) return;
          var label = document.createElement('dt'); label.textContent = field[1];
          var content = document.createElement('dd'); content.textContent = value; list.append(label, content);
        });
      },
      reset: function () { setImmersive(false, false); visible(false, false); list.replaceChildren(); },
      reveal: reveal,
      button: button, panel: panel
    };
  }
  function swipeStart(event, scale) {
    if (event.touches.length !== 1 || scale !== 1) return null;
    return {x:event.touches[0].clientX, y:event.touches[0].clientY,
      endX:event.touches[0].clientX, endY:event.touches[0].clientY, start:Date.now(), cancelled:false, moved:false};
  }
  function swipeMove(state, event, scale) {
    if (!state) return null;
    if (event.touches.length !== 1 || scale !== 1) { state.cancelled = true; return state; }
    state.endX = event.touches[0].clientX; state.endY = event.touches[0].clientY;
    var dx = Math.abs(state.endX-state.x), dy = Math.abs(state.endY-state.y);
    if (dx+dy > 10) state.moved = true;
    if (dy > 24 && dy > dx*1.25) state.cancelled = true;
    return state;
  }
  function swipeEnd(state, event, scale) {
    if (!state || state.cancelled || scale !== 1 || event.touches.length || Date.now()-state.start > 1200) return 0;
    var dx = state.endX-state.x, dy = state.endY-state.y;
    return Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy)*1.5 ? (dx < 0 ? 1 : -1) : 0;
  }
  window.RicettarioPhotoInformation = {read:read, authentic:authentic, create:create,
    swipeStart:swipeStart, swipeMove:swipeMove, swipeEnd:swipeEnd};
}());
