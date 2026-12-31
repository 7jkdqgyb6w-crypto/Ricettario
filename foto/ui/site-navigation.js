(function () {
  'use strict';

  var script = document.currentScript;
  if (!script || !script.src) return;
  var siteRoot = new URL('../../', script.src);
  var urls = {
    ricette: new URL('indici/ricette.html', siteRoot).href,
    ingredienti: new URL('indici/ingredienti.html', siteRoot).href,
    fonti: new URL('indici/fonti.html', siteRoot).href,
    geografia: new URL('geografia/', siteRoot).href,
    approfondimenti: new URL('approfondimenti/', siteRoot).href,
    fotografia: new URL('fotografia/', siteRoot).href,
    cerca: new URL('cerca/', siteRoot).href
  };
  var mobileQuery = window.matchMedia('(max-width: 54rem)');

  function editorialTarget(href) {
    if (!href || href.startsWith('#')) return null;
    var url = new URL(href, document.baseURI);
    if (url.origin !== siteRoot.origin || !url.pathname.startsWith(siteRoot.pathname)) return null;
    var relative = url.pathname.slice(siteRoot.pathname.length);
    var match = relative.match(/^(fotografia|indici\/ingredienti|geografia|approfondimenti|ricette)\/([^/]+)(?:\/index\.html|\/)?$/i);
    if (!match) return null;
    var slug;
    try { slug = decodeURIComponent(match[2]); } catch (error) { return null; }
    return /^[a-z0-9][a-z0-9_-]*$/i.test(slug) ? { kind: match[1].toLowerCase(), slug: slug } : null;
  }

  function setupEditorialShortcut() {
    var selected = null;
    function remember(event) {
      var link = event.target.closest && event.target.closest('a[href]');
      if (link) selected = editorialTarget(link.getAttribute('href'));
    }
    document.addEventListener('mouseover', remember, true);
    document.addEventListener('focusin', remember, true);
    document.addEventListener('keydown', function (event) {
      if (!event.ctrlKey || !event.altKey || (event.key || '').toLowerCase() !== 'e' || event.repeat) return;
      var field = event.target;
      if (field && (field.isContentEditable || /^(input|textarea|select)$/i.test(field.tagName))) return;
      var target = selected || editorialTarget(window.location.href);
      if (!target || target.kind === 'ricette') return;

      var base = 'http://127.0.0.1:5000';
      var location = window.location;
      if (location.port === '5000' || /\.app\.github\.dev$/i.test(location.hostname)) base = location.origin;
      try {
        base = window.localStorage.getItem('ricettario.cmsBaseUrl') || base;
      } catch (error) {}
      var album = target.kind === 'fotografia';
      var editor;
      try { editor = new URL(album ? 'fotografia-editor/' : '', base.replace(/\/+$/, '') + '/'); }
      catch (error) { return; }
      if (!/^https?:$/.test(editor.protocol)) return;
      if (album) {
        editor.searchParams.set('album_slug', target.slug);
      } else {
        editor.searchParams.set('mode', 'index-cards');
        editor.searchParams.set('kind', target.kind === 'indici/ingredienti' ? 'ingredienti' : target.kind);
        editor.searchParams.set('card', target.slug);
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      window.open(editor.href, '_blank', 'noopener');
    }, true);
  }
  setupEditorialShortcut();

  function shuffledCopy(items, chooseIndex) {
    var shuffled = items.slice();
    for (var index = shuffled.length - 1; index > 0; index -= 1) {
      var selected = chooseIndex(index + 1);
      if (!Number.isInteger(selected) || selected < 0 || selected > index) {
        throw new RangeError('Indice di permutazione non valido');
      }
      var swap = shuffled[index];
      shuffled[index] = shuffled[selected];
      shuffled[selected] = swap;
    }
    return shuffled;
  }

  function cryptoIndex(upperExclusive) {
    var range = 0x100000000;
    var ceiling = Math.floor(range / upperExclusive) * upperExclusive;
    var values = new Uint32Array(1);
    var value;
    do {
      window.crypto.getRandomValues(values);
      value = values[0];
    } while (value >= ceiling);
    return value % upperExclusive;
  }

  function initializeGroupedSequence(sequence, chooseIndex, classes) {
    if (!sequence || sequence.dataset.presentationReady === 'true') return false;

    var groups = Array.prototype.filter.call(sequence.children, function (node) {
      return node.classList.contains(classes.group);
    });
    var actions = Array.prototype.filter.call(sequence.children, function (node) {
      return node.classList.contains(classes.actions);
    });
    var groupSizes = [];
    var items = [];
    groups.forEach(function (group) {
      var groupItems = Array.prototype.filter.call(group.children, function (node) {
        return node.classList.contains(classes.item);
      });
      groupSizes.push(groupItems.length);
      items = items.concat(groupItems);
    });
    if (!groups.length) {
      items = Array.prototype.filter.call(sequence.children, function (node) {
        return node.classList.contains(classes.item);
      });
    }

    var shuffled = shuffledCopy(items, chooseIndex);
    var offset = 0;
    if (groups.length) {
      groups.forEach(function (group, index) {
        shuffled.slice(offset, offset + groupSizes[index]).forEach(function (item) {
          group.appendChild(item);
        });
        offset += groupSizes[index];
        group.hidden = index !== 0;
      });
    } else {
      shuffled.forEach(function (item) { sequence.appendChild(item); });
    }
    actions.forEach(function (action, index) {
      action.hidden = index !== 0;
    });
    sequence.dataset.presentationReady = 'true';
    return true;
  }

  function initializeStorySequence(sequence, chooseIndex) {
    return initializeGroupedSequence(sequence, chooseIndex, {
      group: 'story-continue-group', actions: 'story-actions', item: 'story-item'
    });
  }

  function initializePlaceCorpusSequence(sequence, chooseIndex) {
    return initializeGroupedSequence(sequence, chooseIndex, {
      group: 'place-corpus-group', actions: 'place-corpus-actions', item: 'place-content-card'
    });
  }

  function initializeInlineGallery(sequence) {
    if (sequence.dataset.inlineGalleryReady === 'true') return;
    var toggle = sequence.querySelector('[data-inline-gallery-toggle]');
    var gallery = sequence.querySelector('[data-inline-gallery]');
    if (!toggle || !gallery) return;
    var groups = Array.prototype.slice.call(sequence.querySelectorAll('.place-corpus-group'));
    var more = sequence.querySelector('.place-corpus-continue');
    var recipes = sequence.hasAttribute('data-ingredient-recipes');
    var actions = toggle.parentElement;
    var moreLabel = more && more.textContent;
    if (recipes) {
      toggle.textContent = 'Tutti';
      toggle.setAttribute('aria-expanded', 'false');
    }
    toggle.addEventListener('click', function () {
      var opening = gallery.hidden;
      gallery.hidden = !opening;
      groups.forEach(function (group, index) { group.hidden = opening || index !== 0; });
      if (more) more.hidden = opening;
      if (recipes) {
        toggle.textContent = opening ? 'Riduci ↑' : 'Tutti ↓';
        toggle.setAttribute('aria-expanded', String(opening));
        if (opening) gallery.after(actions);
        else gallery.before(actions);
        if (more) more.textContent = moreLabel;
        toggle.focus();
      } else {
        toggle.textContent = opening ? 'Chiudi ↑' : 'Tutte';
      }
    });
    if (recipes) {
      gallery.addEventListener('click', function (event) {
        var link = event.target.closest('a[href]');
        if (!link || event.defaultPrevented || event.button !== 0
            || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
            || (link.target && link.target !== '_self')
            || new URL(link.href).origin !== location.origin) return;
        history.replaceState(Object.assign({}, history.state, {
          ingredientRecipeReturn: { href: link.href, top: link.getBoundingClientRect().top }
        }), '');
      });
      window.addEventListener('pageshow', function (event) {
        var entry = performance.getEntriesByType('navigation')[0];
        var saved = history.state && history.state.ingredientRecipeReturn;
        if (event.persisted || !entry || entry.type !== 'back_forward' || !saved) return;
        var link = Array.from(gallery.querySelectorAll('a[href]')).find(function (item) {
          return item.href === saved.href;
        });
        if (!link) return;
        if (gallery.hidden) toggle.click();
        requestAnimationFrame(function () {
          link.focus({ preventScroll: true });
          window.scrollBy(0, link.getBoundingClientRect().top - saved.top);
        });
      });
    }
    sequence.dataset.inlineGalleryReady = 'true';
  }

  function initializePlaceImages(nodes, chooseIndex) {
    var used = new Set();
    Array.prototype.forEach.call(nodes, function (node) {
      if (!node || node.dataset.presentationReady === 'true') return;
      var candidates;
      try { candidates = JSON.parse(node.dataset.imageCandidates || '[]'); }
      catch (error) { candidates = []; }
      candidates = candidates.filter(function (candidate) { return candidate && !used.has(candidate); });
      var image = node.querySelector('img');
      if (image && candidates.length) {
        var selected = candidates[chooseIndex(candidates.length)];
        image.setAttribute('src', selected);
        used.add(selected);
      }
      node.dataset.presentationReady = 'true';
    });
  }

  function setupVariablePresentations() {
    document.querySelectorAll('[data-inline-gallery-sequence]').forEach(initializeInlineGallery);
    if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') return;
    document.querySelectorAll('.transversal-continuation .story-sequence').forEach(function (sequence) {
      initializeStorySequence(sequence, cryptoIndex);
    });
    document.querySelectorAll('.place-corpus-fotografie .place-corpus-sequence, .place-corpus-ricette .place-corpus-sequence, .transversal-continuation .place-corpus-sequence').forEach(function (sequence) {
      initializePlaceCorpusSequence(sequence, cryptoIndex);
    });
    document.querySelectorAll('.photo-related-albums .place-corpus-sequence').forEach(function (sequence) {
      initializePlaceCorpusSequence(sequence, cryptoIndex);
    });
    initializePlaceImages(document.querySelectorAll('.story-place[data-image-candidates]'), cryptoIndex);
  }


  function setupIngredientExcellenceLists() {
    document.querySelectorAll('[data-excellence-list]').forEach(function (section) {
      if(section.dataset.excellenceControlsReady==='true') return;
      var rows = Array.from(section.querySelectorAll(':scope > [data-excellence-position]'));
      var more = section.querySelector('[data-excellence-more]');
      if (!more || rows.length < 4) return;
      var moreRow = more.parentElement;
      var toggle = section.querySelector('[data-excellence-all]');
      if (!toggle) {
        toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'place-corpus-show-all';
        toggle.dataset.excellenceAll = '';
        moreRow.appendChild(toggle);
      }
      var actions = more.parentElement;
      var previousActions = toggle.parentElement;
      actions.appendChild(more);actions.appendChild(toggle);
      if(previousActions!==actions && !previousActions.children.length && !previousActions.textContent.trim()) previousActions.remove();
      section.dataset.excellenceControlsReady='true';
      var count = section.querySelector('[data-excellence-count]');
      var marker = document.createComment('excellence list controls');
      actions.before(marker);
      var collapse = document.createElement('button');
      collapse.type = 'button';collapse.className = 'place-corpus-collapse';
      collapse.textContent = 'Riduci elenco';collapse.title = collapse.textContent;
      collapse.setAttribute('aria-label',collapse.textContent);actions.appendChild(collapse);
      function update(focus) {
        actions.hidden=false;
        var shown = rows.filter(function(row){return !row.hidden;}).length;
        var remaining = rows.length-shown;
        toggle.textContent = 'Mostra tutto (' + remaining + ' nascosti)';
        toggle.setAttribute('aria-expanded',String(remaining === 0));
        toggle.hidden = remaining <= 6;
        more.hidden = remaining === 0;
        collapse.hidden = shown <= 3;
        more.textContent = 'Mostra altre voci ('+remaining+' nascoste)';
        if (shown > 3) rows.filter(function(row){return !row.hidden;}).slice(-1)[0].after(actions);
        else marker.after(actions);
        if (count) count.textContent = shown + ' di ' + rows.length;
        if (focus) (remaining ? more : collapse).focus();
      }
      section.addEventListener('click',function(event){
        if(event.target.closest('[data-excellence-all]')===toggle){
          event.preventDefault();event.stopImmediatePropagation();
          rows.forEach(function(row){row.hidden=false;});update(true);
        }else if(event.target.closest('[data-excellence-more]')===more){
          event.preventDefault();event.stopImmediatePropagation();
          rows.filter(function(row){return row.hidden;}).slice(0,6).forEach(function(row){row.hidden=false;});update(true);
        }else if(event.target.closest('.place-corpus-collapse')===collapse){
          event.preventDefault();event.stopImmediatePropagation();
          rows.forEach(function(row,index){row.hidden=index>=3;});update(true);
        }
      },true);
      update(false);
    });
  }

  function setupRecipeBack(nav) {
    var back = nav.querySelector('.recipe-nav-back, .recipe-back-link');
    if (!back || !/^\/ricette\/[^/]+(?:\/|$)/.test(location.pathname)) return;
    var fallback = new URL('indici/ricette.html', siteRoot);
    back.href = fallback.href;
    back.addEventListener('click', function (event) {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      var stack = window.navigation;
      var current = stack && stack.currentEntry;
      var previous = current && stack.canGoBack
        ? stack.entries().find(function (entry) { return entry.index === current.index - 1; }) : null;
      if (previous && previous.url && new URL(previous.url).origin === location.origin
          && previous.url !== location.href) {
        history.back();
      } else {
        location.assign(fallback.href);
      }
    }, true);
  }

  function setupReversiblePlaceLists() {
    document.querySelectorAll(".place-corpus-sequence, .story-sequence").forEach(function (sequence) {
      if (sequence.querySelector(':scope > .place-corpus-sequence, :scope > .story-sequence')) return;
      var prefix = sequence.classList.contains('story-sequence') ? 'story' : 'place-corpus';
      var groupClass = prefix === 'story' ? 'story-continue-group' : 'place-corpus-group';
      var cardClass = prefix === 'story' ? 'story-item' : 'place-content-card';
      sequence.dataset.relatedTotal = sequence.querySelectorAll('.' + cardClass).length;
      sequence.dataset.relatedColumns = Array.from(sequence.querySelectorAll('.' + cardClass)).filter(function(card){return !card.closest('[hidden]');}).length >= 4 ? '2' : '1';
      if (sequence.dataset.reversiblePlaceListsReady === "true") return;
      var groups = Array.from(sequence.children).filter(function (node) {
        return node.classList.contains(groupClass);
      });
      var actions = Array.from(sequence.children).filter(function (node) {
        return node.classList.contains(prefix + '-actions');
      });
      var buttons = actions.map(function (row) {
        var all = row.querySelector('.' + prefix + '-show-all');
        if(!all){all=document.createElement('button');all.type='button';all.className=prefix+'-show-all';all.textContent='Mostra tutto';row.appendChild(all);}
        return all;
      });
      if (!sequence.querySelector(':scope > [data-place-corpus-count]')) {
        var counter = document.createElement('p');counter.className='place-corpus-count';
        counter.dataset.placeCorpusCount='';counter.setAttribute('aria-live','polite');
        counter.textContent = Math.min(3,Number(sequence.dataset.relatedTotal)) + ' di ' + sequence.dataset.relatedTotal;
        if(groups.length) groups[0].before(counter);else sequence.prepend(counter);
      }
      if (groups.length < 2 || !buttons.length || buttons.some(function (button) { return !button; })) return;
      var original = buttons.map(function (button) { return button.textContent.trim(); });
      var collapses = actions.map(function (row) {
        var control = document.createElement('button');
        control.type = 'button';
        control.className = prefix + '-collapse';
        control.textContent = 'Riduci ↑';
        control.setAttribute('aria-label', 'Riduci elenco');
        control.title = 'Riduci elenco';
        control.hidden = true;
        row.appendChild(control);
        return control;
      });
      sequence.dataset.reversiblePlaceListsReady = "true";

      function groupSize(group) {
        return group.querySelectorAll('.' + cardClass).length;
      }

      function shownCount() {
        return groups.filter(function (group) { return !group.hidden; }).reduce(
          function (total, group) { return total + groupSize(group); }, 0);
      }

      function totalCount() {
        return groups.reduce(function (total, group) { return total + groupSize(group); }, 0);
      }

      function updateCounter() {
        sequence.dataset.relatedColumns = shownCount() >= 4 ? '2' : '1';
        var counter = sequence.querySelector(':scope > [data-place-corpus-count]');
        if (!counter) return;
        counter.textContent = shownCount() + ' di ' + totalCount();
      }

      function remainingCount() {
        return totalCount() - shownCount();
      }

      function remainingLabel(count) {
        return count + (count === 1 ? " nascosto" : " nascosti");
      }

      function lastVisibleGroupIndex() {
        var index = 0;
        groups.forEach(function (group, candidate) {
          if (!group.hidden) index = candidate;
        });
        return index;
      }

      function update(restoreFocus) {
        var expanded = groups.slice(1).some(function (group) { return !group.hidden; });
        var remaining = remainingCount();
        var activeIndex = Math.min(lastVisibleGroupIndex(), actions.length - 1);
        var activeRow = actions[activeIndex];
        sequence.classList.toggle("is-expanded", expanded);
        actions.forEach(function (row) { row.hidden = true; });
        if (!remaining) {
          activeRow = actions[0];
          groups[groups.length - 1].after(activeRow);
        } else if (!expanded) {
          activeRow = actions[0];
          groups[0].after(activeRow);
        }
        activeRow.hidden = false;
        var next = activeRow.querySelector('.' + prefix + '-continue');
        if (next) {
          next.hidden = !remaining;
          var nextLabel = sequence.closest("main.geography-page") ? "Mostra altre voci" : "Continua…";
          next.textContent = remaining ? nextLabel + " (" + remainingLabel(remaining) + ")" : nextLabel;
        }
        buttons.forEach(function (control, index) {
          control.hidden = remaining <= 6;
          control.textContent = original[index] + " (" + remainingLabel(remaining) + ") ↓";
          control.setAttribute("aria-expanded", "false");
          control.setAttribute("aria-label", original[index] + ", " + remainingLabel(remaining));
          control.title = original[index] + ", " + remainingLabel(remaining);
        });
        collapses.forEach(function (control) { control.hidden = !expanded; });
        updateCounter();
        if (restoreFocus) {
          var focusTarget = activeRow.querySelector('.' + prefix + '-continue:not([hidden]), .' + prefix + '-collapse');
          if (focusTarget) focusTarget.focus();
        }
      }

      function collapse() {
        groups.forEach(function (group, index) { group.hidden = index !== 0; });
      }

      function revealNextBatch() {
        var revealed = 0;
        groups.forEach(function (group) {
          if (!group.hidden || revealed >= 6) return;
          var size = groupSize(group);
          if (revealed && revealed + size > 6) return;
          group.hidden = false;
          revealed += size;
        });
      }

      buttons.forEach(function (button) {
        button.removeAttribute("onclick");
        button.addEventListener("click", function (event) {
          event.preventDefault();
          event.stopImmediatePropagation();
          groups.forEach(function (group) { group.hidden = false; });
          update(true);
        });
      });
      collapses.forEach(function (button) {
        button.addEventListener('click', function (event) {
          event.preventDefault();
          event.stopImmediatePropagation();
          collapse();
          update(true);
        });
      });
      actions.forEach(function (row) {
        var next = row.querySelector('.' + prefix + '-continue');
        if (!next) return;
        next.removeAttribute('onclick');
        next.addEventListener('click', function (event) {
          event.preventDefault();
          event.stopImmediatePropagation();
          revealNextBatch();
          update(true);
        });
      });
      collapse();
      update(false);
    });
  }

  function labelProgressionControls() {
    document.querySelectorAll('.story-actions button, .place-corpus-actions button').forEach(function (button) {
      function updateLabel() {
        var label = button.textContent.trim();
        if (!label) return;
        if (label === 'Tutti' || label === 'Tutte') label = 'Mostra tutte';
        button.title = label;
        button.setAttribute('aria-label', label);
      }
      updateLabel();
      new MutationObserver(updateLabel).observe(button, {childList:true, characterData:true, subtree:true});
    });
    document.querySelectorAll('.story-actions > a, .place-corpus-actions > a').forEach(function (link) {
      var label = link.textContent.trim();
      if (!label) return;
      link.title = label;
      link.setAttribute('aria-label', label);
    });
    document.querySelectorAll('.photo-neighbors a[rel="prev"], .photo-neighbors a[rel="next"]').forEach(function (link) {
      var title = link.textContent.replace(/^[←\s]+|[→\s]+$/g, '').trim()
        .replace(/^Album (?:precedente|successivo):\s*/i, '');
      var label = (link.rel === 'prev' ? 'Album precedente: ' : 'Album successivo: ') + title;
      link.textContent = label;
      link.title = label;
      link.setAttribute('aria-label', label);
    });
    document.querySelectorAll('.ingredient-excellence-details').forEach(function (details) {
      var summary = details.querySelector('summary');
      if (!summary) return;
      function updateTitle() {
        var label = details.open ? 'Comprimi' : 'Espandi';
        summary.title = label;
        summary.setAttribute('aria-label', label);
      }
      updateTitle();
      details.addEventListener('toggle', updateTitle);
    });
    document.querySelectorAll('.place-corpus-continue, .place-corpus-more').forEach(function (details) {
      var summary = details.querySelector('summary');
      if (!summary) return;
      var label = details.getAttribute('data-continue-label') ||
        (details.classList.contains('place-corpus-more') ? 'Mostra tutte' : 'Continua');
      function updateTitle() {
        var current = details.open ? 'Comprimi' : label;
        summary.title = current;
        summary.setAttribute('aria-label', current);
      }
      updateTitle();
      details.addEventListener('toggle', updateTitle);
    });
  }

  window.RicettarioTransversalPresentation = Object.freeze({
    initializeSequence: initializeStorySequence,
    initializePlaceCorpusSequence: initializePlaceCorpusSequence,
    initializePlaceImages: initializePlaceImages,
    shuffledCopy: shuffledCopy
  });

  function normalizedPage(url) {
    return new URL(url, location.href).href
      .replace(/index\.html(?=([?#]|$))/i, '')
      .replace(/[?#].*$/, '');
  }

  var primaryItems = [
    { key: 'ricette', label: 'Ricette', compact: true },
    { key: 'ingredienti', label: 'Ingredienti', compact: false },
    { key: 'fonti', label: 'Fonti', compact: false },
    { key: 'geografia', label: 'Geografia', compact: true },
    { key: 'approfondimenti', label: 'Approfondimenti', compact: false },
    { key: 'fotografia', label: 'Fotografia', compact: false }
  ];

  function currentPrimaryKey() {
    var current = normalizedPage(location.href);
    var path = new URL(current).pathname;
    if (path.indexOf('/geografia/') === 0) return 'geografia';
    if (path.indexOf('/ricette/') === 0 || path.indexOf('/indici/ricette.html') !== -1) return 'ricette';
    if (path.indexOf('/fotografia/') === 0) return 'fotografia';
    if (path.indexOf('/approfondimenti/') === 0) return 'approfondimenti';
    for (var i = 0; i < primaryItems.length; i += 1) {
      var item = primaryItems[i];
      if (current === normalizedPage(urls[item.key])) return item.key;
    }
    return '';
  }

  function omitFromNavigation(item) {
    var active = currentPrimaryKey();
    if (item.key === 'ingredienti' || item.key === 'fonti') return active !== 'ricette';
    return item.key === active;
  }

  function iconButton() {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'site-search-button js-global-search-open';
    button.setAttribute('aria-label', 'Cerca nel ricettario');
    button.setAttribute('title', 'Cerca nel ricettario');
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"></circle><path d="M15.5 15.5L21 21"></path></svg>';
    return button;
  }

  function link(label, href, className, role) {
    var anchor = document.createElement('a');
    anchor.href = href;
    anchor.textContent = label;
    if (className) anchor.className = className;
    if (role) anchor.setAttribute('role', role);
    if (normalizedPage(location.href) === normalizedPage(href)) {
      anchor.setAttribute('aria-current', 'page');
    }
    return anchor;
  }

  function closeMore(nav, restoreFocus) {
    var button = nav.querySelector('.global-nav-more-toggle');
    var menu = nav.querySelector('.global-nav-more-menu');
    if (!button || !menu || menu.hidden) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (restoreFocus) button.focus();
  }

  function setupMore(nav, wrap) {
    var button = wrap.querySelector('.global-nav-more-toggle');
    var menu = wrap.querySelector('.global-nav-more-menu');
    button.addEventListener('click', function () {
      var open = button.getAttribute('aria-expanded') === 'true';
      menu.hidden = open;
      button.setAttribute('aria-expanded', open ? 'false' : 'true');
    });
    button.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        menu.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        var first = menu.querySelector('[role="menuitem"]');
        if (first) first.focus();
      }
    });
    nav.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMore(nav, true);
      }
    });
    document.addEventListener('click', function (event) {
      if (!wrap.contains(event.target)) closeMore(nav, false);
    });
    var onBreakpoint = function () { if (!mobileQuery.matches) closeMore(nav, false); };
    if (mobileQuery.addEventListener) mobileQuery.addEventListener('change', onBreakpoint);
    else mobileQuery.addListener(onBreakpoint);
  }

  function setupFallbackSearch(button) {
    if (button.dataset.globalSearchTrigger === 'ready') return;
    button.dataset.globalSearchTrigger = 'ready';
    button.classList.add('js-global-search-open');
    // Riusa il pannello editoriale quando esiste e crea quello globale solo
    // nelle pagine che ne sono prive. In questo modo la lente resta operativa
    // anche se uno script specifico della pagina non viene inizializzato.
    var overlay = document.getElementById('recipeSearchOverlay');
    var lastTrigger = button;
    var triggers = Array.prototype.slice.call(document.querySelectorAll('.js-global-search-open'));
    if (triggers.indexOf(button) === -1) triggers.push(button);
    var sourceIcon = button.querySelector('svg');
    var liveItems = null;
    var liveInput = null;
    var liveOutput = null;
    var kindLabels = { ricette: 'Ricetta', fotografie: 'Album fotografico', approfondimenti: 'Approfondimento', geografia: 'Luogo', ingredienti: 'Ingrediente', eccellenze: 'Eccellenza' };
    function normalizeSearch(value) {
      return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('it').replace(/\s+/g, ' ').trim();
    }

    function searchWords(value) {
      return normalizeSearch(value).match(/[\p{L}\p{N}]+/gu) || [];
    }

    function containsSearchWords(value, words) {
      var available = new Set(searchWords(value));
      return words.length > 0 && words.every(function (word) { return available.has(word); });
    }

    function renderLiveSearch() {
      if (!liveInput || !liveOutput) return;
      var query = normalizeSearch(liveInput.value);
      liveOutput.replaceChildren();
      liveOutput.hidden = !query;
      if (!query) return;
      if (!liveItems) {
        liveOutput.textContent = 'Caricamento risultati…';
        return;
      }
      var words = searchWords(query);
      var found = liveItems.filter(function (item) {
        return containsSearchWords((item.title || '') + ' ' + (item.text || ''), words);
      });
      // Exact entity titles remain visible in the eight live suggestions.
      function score(item) {
        var title = normalizeSearch(item.title);
        return title === query ? 2 : containsSearchWords(title, words) ? 1 : 0;
      }
      found.sort(function (a, b) { return score(b) - score(a); });
      var status = document.createElement('p');
      status.className = 'global-nav-search-live-status';
      status.textContent = found.length + (found.length === 1 ? ' risultato' : ' risultati');
      liveOutput.appendChild(status);
      found.slice(0, 8).forEach(function (item) {
        var link = document.createElement('a');
        link.className = 'global-nav-search-live-result';
        link.href = item.url;
        var label = document.createElement('small');
        label.textContent = kindLabels[item.kind] || item.kind || '';
        var title = document.createElement('strong');
        title.textContent = item.title || '';
        link.appendChild(label);
        link.appendChild(title);
        liveOutput.appendChild(link);
      });
    }
    function prepareLiveSearch(form) {
      if (!form) return;
      liveInput = form.querySelector('input[type="search"]');
      if (!liveInput) return;
      liveOutput = form.querySelector('.global-nav-search-live');
      if (!liveOutput) {
        liveOutput = document.createElement('div');
        liveOutput.className = 'global-nav-search-live';
        liveOutput.hidden = true;
        liveOutput.setAttribute('aria-live', 'polite');
        form.appendChild(liveOutput);
      }
      if (liveInput.dataset.globalLiveSearch !== 'ready') {
        liveInput.dataset.globalLiveSearch = 'ready';
        liveInput.addEventListener('input', renderLiveSearch);
        fetch(new URL('assets/search-data.json', siteRoot).href, { cache: 'no-store' })
          .then(function (response) { return response.ok ? response.json() : []; })
          .then(function (items) {
            liveItems = Array.isArray(items) ? items : [];
            renderLiveSearch();
          })
          .catch(function () {
            liveItems = [];
            renderLiveSearch();
          });
      }
    }
    triggers.forEach(function (trigger) {
      if (trigger === button || !sourceIcon || trigger.querySelector('svg')) return;
      var clonedIcon = sourceIcon.cloneNode(true);
      clonedIcon.setAttribute('class', 'home-term-search-icon');
      trigger.appendChild(clonedIcon);
    });
    function close() {
      if (!overlay) return;
      overlay.classList.remove('is-open');
      overlay.setAttribute('aria-hidden', 'true');
      lastTrigger.focus();
    }
    function wireOverlay() {
      if (!overlay) return;
      var form = overlay.querySelector('form');
      if (form) {
        form.action = urls.cerca;
        prepareLiveSearch(form);
        var hint = overlay.querySelector('.recipe-search-hint');
        if (hint) hint.textContent = 'La ricerca interroga tutti gli archivi; potrai restringere i risultati nella pagina successiva.';
      }
      if (overlay.dataset.globalSearchFallback === 'ready') return;
      overlay.dataset.globalSearchFallback = 'ready';
      overlay.querySelectorAll('.js-site-search-close, .js-recipe-search-close, .global-nav-search-backdrop, .global-nav-search-close').forEach(function (control) {
        control.addEventListener('click', close);
      });
      overlay.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') { event.preventDefault(); close(); }
      });
    }
    function open(event) {
      if (event) event.preventDefault();
      lastTrigger = event && event.currentTarget ? event.currentTarget : button;
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.className = 'global-nav-search-overlay';
        overlay.setAttribute('aria-hidden', 'true');
        overlay.innerHTML = '<div class="global-nav-search-backdrop"></div><section class="global-nav-search-dialog" role="dialog" aria-modal="true" aria-labelledby="global-search-title"><button class="global-nav-search-close" type="button" aria-label="Chiudi ricerca">×</button><h2 id="global-search-title">Cerca nel ricettario</h2><form method="get"><label for="global-search-input">Parole da cercare</label><input class="global-nav-search-input" id="global-search-input" name="q" type="search" autocomplete="off"><button class="global-nav-search-submit" type="submit">Cerca</button></form></section>';
        overlay.querySelector('form').action = urls.cerca;
        document.body.appendChild(overlay);
      }
      wireOverlay();
      overlay.classList.add('is-open');
      overlay.setAttribute('aria-hidden', 'false');
      var input = overlay.querySelector('input');
      if (input) {
        input.value = '';
        renderLiveSearch();
        input.focus();
      }
    }
    wireOverlay();
    triggers.forEach(function (trigger) { trigger.addEventListener('click', open); });
  }

  function setupPrebuiltRecipeNavigation(nav, index) {
    if (!nav.querySelector('.recipe-back-link') || nav.querySelector('.global-nav-more')) return;
    var wideLabels = new Set(primaryItems.filter(function (item) {
      return !item.compact;
    }).map(function (item) { return item.label; }));
    var wideLinks = Array.prototype.filter.call(nav.children, function (child) {
      return child.tagName === 'A' && wideLabels.has(child.textContent.trim());
    });
    if (!wideLinks.length) return;

    var more = document.createElement('div');
    more.className = 'global-nav-more';
    var menuId = 'global-nav-more-menu-' + index;
    more.innerHTML = '<button class="global-nav-more-toggle" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="' + menuId + '">Altro</button><div class="global-nav-more-menu" id="' + menuId + '" role="menu" hidden></div>';
    var menu = more.querySelector('.global-nav-more-menu');
    wideLinks.forEach(function (anchor) {
      anchor.classList.add('global-nav-wide');
      var menuLink = anchor.cloneNode(true);
      menuLink.classList.remove('global-nav-wide');
      menuLink.setAttribute('role', 'menuitem');
      menu.appendChild(menuLink);
    });
    nav.insertBefore(more, nav.querySelector('.site-search-button'));
    setupMore(nav, more);
  }

  function setupNavigation(header, index) {
    var nav = header.querySelector('nav');
    if (!nav) return;
    if (nav.dataset.globalNav === 'ready') {
      setupRecipeBack(nav);
      setupPrebuiltRecipeNavigation(nav, index);
      var prebuiltSearch = nav.querySelector('.site-search-button');
      if (prebuiltSearch && prebuiltSearch.dataset.globalSearchTrigger !== 'ready') {
        // Replace the legacy open listener while retaining its existing icon
        // and placement; reuse the same overlay and the global search index.
        var unifiedSearch = prebuiltSearch.cloneNode(true);
        prebuiltSearch.replaceWith(unifiedSearch);
        setupFallbackSearch(unifiedSearch);
      }
      return;
    }
    var back = nav.querySelector('.recipe-nav-back, .index-nav-back');
    var search = nav.querySelector('.site-search-button') || iconButton();
    var currentKey = currentPrimaryKey();
    if (back) {
      // Le pagine storiche possono avere già un listener inline sul Back.
      // Clonandolo eliminiamo i listener precedenti e garantiamo un solo passo indietro.
      var cleanBack = back.cloneNode(true);
      back.remove();
      back = cleanBack;
    }
    search.remove();
    nav.replaceChildren();
    nav.dataset.globalNav = 'ready';
    nav.setAttribute('aria-label', 'Navigazione principale');
    if (back) {
      back.setAttribute('href', '#');
      back.removeAttribute('onclick');
      back.dataset.globalBack = 'ready';
      back.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (history.length > 1) history.back();
        else location.href = siteRoot.href;
      }, true);
      nav.appendChild(back);
    }
    primaryItems.forEach(function (item) {
      if (item.key === currentKey || omitFromNavigation(item)) return;
      nav.appendChild(link(item.label, urls[item.key], item.compact ? '' : 'global-nav-wide'));
    });

    var more = document.createElement('div');
    more.className = 'global-nav-more';
    var menuId = 'global-nav-more-menu-' + index;
    more.innerHTML = '<button class="global-nav-more-toggle" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="' + menuId + '">Altro</button><div class="global-nav-more-menu" id="' + menuId + '" role="menu" hidden></div>';
    var menu = more.querySelector('.global-nav-more-menu');
    primaryItems.forEach(function (item) {
      if (item.compact || item.key === currentKey || omitFromNavigation(item)) return;
      menu.appendChild(link(item.label, urls[item.key], '', 'menuitem'));
    });
    nav.appendChild(more);
    nav.appendChild(search);
    setupMore(nav, more);
    setupFallbackSearch(search);
  }

  // The same dead-end source viewer serves Recipes and Ingredient editorial links.
  function ensureDocumentarySourceStyles() {
    if (document.querySelector('link[data-documentary-source-styles]')) return;
    var style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/foto/ui/source-viewer.css?v=1';
    style.setAttribute('data-documentary-source-styles', '');
    document.head.appendChild(style);
  }

  function openDocumentarySource(link) {
    var sourceURL;
    try { sourceURL = new URL(link.getAttribute('href'), document.baseURI); } catch(error) { return; }
    ensureDocumentarySourceStyles();
    var overlay = document.getElementById('recipeLicenseOverlay');
    if (overlay && !overlay.classList.contains('site-source-viewer')) {
      overlay.remove();
      overlay = null;
    }
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'recipeLicenseOverlay';
      overlay.className = 'recipe-license-overlay site-source-viewer is-hidden';
      overlay.innerHTML = '<div class="site-source-viewer-panel" role="dialog" aria-modal="true" aria-label="Visualizzatore del Ricettario"><div class="site-source-viewer-bar"><div class="recipe-license-title"></div><a class="recipe-license-open" target="_blank" rel="noopener noreferrer">Apri la fonte separatamente</a><button type="button" class="recipe-license-close site-source-viewer-close">Chiudi</button></div><p class="recipe-license-hint">Fonte nel visualizzatore del Ricettario. Se il sito impedisce la visualizzazione qui, puoi aprirlo separatamente. Chiudi per tornare a questa pagina.</p><iframe class="recipe-license-frame" title="Fonte documentaria"></iframe></div>';
      document.body.appendChild(overlay);
      overlay.querySelector('.site-source-viewer-close').addEventListener('click', closeDocumentarySource);
      overlay.addEventListener('click', function (event) {
        if (event.target === overlay) closeDocumentarySource();
      });
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && !overlay.classList.contains('is-hidden')) closeDocumentarySource();
      });
    }
    overlay.querySelector('.recipe-license-title').textContent = link.getAttribute('title') || link.textContent.trim() || 'Fonte documentaria';
    overlay.querySelector('.recipe-license-open').href = sourceURL.href;
    overlay.querySelector('.recipe-license-frame').src = sourceURL.href;
    overlay._returnFocus = link;
    overlay.classList.remove('is-hidden');
    overlay.querySelector('.site-source-viewer-close').focus();
  }

  function closeDocumentarySource() {
    var overlay = document.getElementById('recipeLicenseOverlay');
    if (!overlay) return;
    overlay.classList.add('is-hidden');
    overlay.querySelector('.recipe-license-frame').src = 'about:blank';
    if (overlay._returnFocus && overlay._returnFocus.isConnected) overlay._returnFocus.focus();
  }

  window.RicettarioDocumentarySource = { open: openDocumentarySource, close: closeDocumentarySource };
  document.addEventListener('click', function (event) {
    var link = event.target.closest && event.target.closest('a[href]');
    if (!link) return;
    var url;
    try { url = new URL(link.getAttribute('href'), document.baseURI); } catch(error) { return; }
    if (!/^https?:$/.test(url.protocol)) return;
    var license = link.matches('.cc-link');
    var sourceScope = link.closest('.ingredient-opening, .ingredient-excellence, .recipe-content');
    if (!license && !sourceScope) return;
    if (!license && /(^|\.)(photos\.app\.goo\.gl|inao\.gouv\.fr)$/i.test(url.hostname)) return;
    var external = url.origin !== window.location.origin;
    var documentFile = /\.pdf$/i.test(url.pathname);
    if (!license && !external && !documentFile) return;
    event.preventDefault();
    event.stopPropagation();
    openDocumentarySource(link);
  }, true);

  if (/^\/geografia(?:\/|$)/.test(location.pathname)) {
    document.querySelectorAll('footer.site-footer a[href*="opendatacommons.org/licenses/by"]').forEach(function (link) {
      link.href = "https://creativecommons.org/licenses/by-nc-sa/4.0/";
      link.classList.add("cc-link", "site-footer-cc");
      link.title = "Licenza Creative Commons BY-NC-SA 4.0";
      link.setAttribute("aria-label", link.title);
      var icon = document.createElement("img");
      icon.src = "/foto/licenze/Cc-by-nc-sa_icon.svg";
      icon.alt = link.title;
      link.replaceChildren(icon);
    });
  }
  setupIngredientExcellenceLists();
  labelProgressionControls();
  function setupIngredientTerritoryDoors() {
    if (!location.pathname.startsWith('/indici/ingredienti/')) return;
    document.querySelectorAll('.ingredient-excellence-territory-doors').forEach(function (section) {
      var doors = Array.from(section.querySelectorAll('.excellence-territory-door'));
      if (!doors.length) return;
      var card = section.closest('.ingredient-excellence');
      var places = card ? Array.from(card.querySelectorAll('a.excellence-territory-document')) : [];
      doors.forEach(function (door) {
        var imageLink = door.querySelector('a[href]');
        var caption = door.querySelector('figcaption');
        var place = places.find(function (link) { return link.href === imageLink.href; });
        if (place && caption) caption.prepend(place.cloneNode(true));
      });
      var previous = section.querySelector('.excellence-territory-more');
      if (previous) {
        doors.forEach(function (door) { previous.before(door); });
        previous.remove();
      }
      if (doors.length <= 3) return;
      if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        doors = shuffledCopy(doors, cryptoIndex);
        doors.forEach(function (door) { section.appendChild(door); });
      }
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'place-corpus-show-all';
      doors[2].after(toggle);
      function update(expanded) {
        doors.slice(3).forEach(function (door) { door.hidden = !expanded; });
        toggle.textContent = expanded ? 'Riduci ↑' : 'Tutti ↓';
        toggle.setAttribute('aria-expanded', String(expanded));
        doors[expanded ? doors.length - 1 : 2].after(toggle);
      }
      toggle.addEventListener('click', function () {
        update(toggle.getAttribute('aria-expanded') !== 'true');
        toggle.focus();
      });
      update(false);
    });
  }

  setupVariablePresentations();
  setupIngredientTerritoryDoors();
  setupReversiblePlaceLists();
  document.querySelectorAll('header.site-header').forEach(setupNavigation);

  // Lo spazio del contenuto segue la barra reale, non un'altezza storica fissa.
  var pageHeader = document.querySelector('body > .page > header.site-header');
  if (pageHeader) {
    var lastHeaderHeight = 0;
    function reserveHeaderHeight() {
      var height = Math.ceil(pageHeader.getBoundingClientRect().height);
      if (height && height !== lastHeaderHeight) {
        lastHeaderHeight = height;
        document.documentElement.style.setProperty('--site-header-height', height + 'px');
      }
    }
    reserveHeaderHeight();
    if ('ResizeObserver' in window) new ResizeObserver(reserveHeaderHeight).observe(pageHeader);
    window.addEventListener('resize', reserveHeaderHeight);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(reserveHeaderHeight);
  }

}());

/* The single photographic viewer is shared by Albums, Recipes and editorial text. */
(function () {
  function viewer() {
    if (document.querySelector('script[data-site-image-viewer]')) return;
    var script = document.createElement('script');
    script.src = '/foto/ui/image-viewer.js?v=photo-info-4';
    script.dataset.siteImageViewer = '';
    document.head.appendChild(script);
  }
  if (window.RicettarioPhotoInformation) { viewer(); return; }
  var helper = document.querySelector('script[data-photo-information]');
  if (!helper) {
    helper = document.createElement('script');
    helper.src = '/foto/ui/photo-viewer-info.js?v=3'; helper.dataset.photoInformation = '';
    document.head.appendChild(helper);
  }
  helper.addEventListener('load', viewer, {once:true});
}());

/* Native production previews follow the same visible-count layout contract. */
(function () {
  function setup() {
    document.querySelectorAll('.relation-navigation [data-excellence-list]').forEach(function (section) {
      if (section.dataset.excellenceLayoutReady) return;
      function update() {
        var shown = Array.from(section.querySelectorAll(':scope > [data-excellence-position]')).filter(function (row) { return !row.hidden; }).length;
        section.dataset.excellenceColumns = shown > 3 ? '2' : '1';
      }
      section.dataset.excellenceLayoutReady = 'true';update();
      new MutationObserver(update).observe(section, {subtree:true, attributes:true, attributeFilter:['hidden']});
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup, {once:true}); else setup();
}());

/* Reveal a named excellence through the existing list controls on deep links. */
(function () {
  function revealExcellenceFragment() {
    var id;try { id=decodeURIComponent(location.hash.slice(1)); } catch (_) { return; }
    if (!id) return;
    var target=document.getElementById(id);
    var row=target && target.closest('[data-excellence-position]');
    if (!row) return;
    var list=row.closest('[data-excellence-list]');
    if (!list) return;
    var remaining=list.querySelectorAll('[data-excellence-position]').length+1;
    while (row.hidden && remaining-- > 0) {
      var more=list.querySelector('[data-excellence-more]');
      if (!more) break;
      var visible=list.querySelectorAll('[data-excellence-position]:not([hidden])').length;
      more.click();
      if (list.querySelectorAll('[data-excellence-position]:not([hidden])').length<=visible) break;
    }
    for (var parent=target.parentElement;parent;parent=parent.parentElement) {
      if (parent.tagName==='DETAILS') parent.open=true;
    }
    if (row.hidden) return;
    var header=document.querySelector('.site-header');
    target.style.scrollMarginTop=((header ? header.getBoundingClientRect().height : 0)+16)+'px';
    requestAnimationFrame(function () {target.scrollIntoView({block:'start',behavior:'instant'});});
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',revealExcellenceFragment,{once:true});
  else revealExcellenceFragment();
  addEventListener('hashchange',revealExcellenceFragment);
}());
