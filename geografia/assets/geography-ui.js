(function () {
  "use strict";

  document.querySelector("[data-prototype-print]")?.addEventListener("click", function (event) {
    event.preventDefault();
    window.print();
  });
  document.querySelector("[data-prototype-copy]")?.addEventListener("click", async function (event) {
    event.preventDefault();
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch (_error) {
      window.prompt("Copia il link della pagina:", window.location.href);
    }
  });

  document.querySelectorAll(".place-classification > span").forEach(function (label) {
    if (label.textContent.trim() === "area_geografica") label.textContent = "Territorio";
  });

  // Album links and photo permalinks share the same canonical album path.
  var place = document.querySelector("main.geography-page");
  if (place) {
    var albumPaths = new Set();
    var cards = Array.from(place.querySelectorAll(".place-content-card[href]"));
    function albumPath(url) {
      return url.origin === location.origin && /^\/fotografia\/[^/]+\/(?:index\.html)?$/.test(url.pathname)
        ? url.pathname.replace(/index\.html$/, "") : null;
    }
    cards.forEach(function (card) {
      var url = new URL(card.href);
      var path = albumPath(url);
      if (path && !url.hash) albumPaths.add(path);
    });
    cards.forEach(function (card) {
      var url = new URL(card.href);
      if (!/^#foto-\d+$/.test(url.hash) || !albumPaths.has(albumPath(url))) return;
      var section = card.closest('section[data-corpus="fotografie"]');
      if (!section) return;
      card.remove();
      if (!section.querySelector(".place-content-card, .place-album-invitation")) section.remove();
    });

    var taxonomy = place.querySelector(".place-taxonomy");
    if (taxonomy) {
      var heading = taxonomy.querySelector("h2");
      if (heading) heading.textContent = "Appartenenza geografica";
      if (taxonomy.hasAttribute("aria-label")) taxonomy.setAttribute("aria-label", "Appartenenza geografica");
      var classification = taxonomy.querySelector(".place-classification > strong");
      if (classification) classification.remove();
      var branchNames = {
        amministrativa: "Percorso amministrativo",
        territoriale: "Percorso territoriale",
        storico_culturale: "Percorso storico-culturale",
        fisico_geografica: "Percorso fisico-geografico"
      };
      taxonomy.querySelectorAll(".semantic-path > .relation-type").forEach(function (label) {
        var key = label.textContent.trim().replace(/:$/, "");
        if (branchNames[key]) label.textContent = branchNames[key] + " — ";
      });
    }

  }

  var navigatorIcons = {
    "Google Maps": "/geografia/assets/nav-google-maps.png",
    "Waze": "/geografia/assets/nav-waze.ico",
    "Apple Maps": "/geografia/assets/nav-apple-maps.ico"
  };
  document.querySelectorAll(".place-navigators a[title]").forEach(function (link) {
    var source = navigatorIcons[link.title];
    if (!source) return;
    var icon = link.querySelector(".place-navigator-icon");
    if (!icon || icon.tagName === "IMG") return;
    var image = document.createElement("img");
    image.className = "place-navigator-icon";
    image.src = source;
    image.alt = "";
    image.setAttribute("aria-hidden", "true");
    icon.replaceWith(image);
  });

  document.querySelectorAll(".geography-footer .site-footer-qr-link").forEach(function (link) {
    link.addEventListener("click", function (event) {
      event.preventDefault();
      var lightbox = document.querySelector(".site-lightbox");
      if (!lightbox) {
        lightbox = document.createElement("div");
        lightbox.className = "site-lightbox";
        lightbox.innerHTML = '<button class="site-lightbox-close" type="button" aria-label="Chiudi">×</button><figure class="site-lightbox-frame"><img class="site-lightbox-image" alt=""><figcaption class="site-lightbox-caption"></figcaption></figure>';
        document.body.appendChild(lightbox);
      }
      var image = lightbox.querySelector(".site-lightbox-image");
      var caption = lightbox.querySelector(".site-lightbox-caption");
      var alt = link.querySelector("img")?.alt || "QR della pagina";
      image.src = link.href;
      image.alt = alt;
      caption.textContent = alt;
      lightbox.classList.add("is-open");
      lightbox.querySelector(".site-lightbox-close").focus();
      function close() {
        lightbox.classList.remove("is-open");
        lightbox.removeEventListener("click", onClick);
        document.removeEventListener("keydown", onKeydown);
        link.focus();
      }
      function onClick(click) {
        if (click.target === lightbox || click.target.classList.contains("site-lightbox-close") ||
            click.target.classList.contains("site-lightbox-image")) close();
      }
      function onKeydown(key) { if (key.key === "Escape") close(); }
      lightbox.addEventListener("click", onClick);
      document.addEventListener("keydown", onKeydown);
    });
  });

  var placeInput = document.querySelector("[data-place-search]");
  if (placeInput) {
    var placeRows = [].slice.call(document.querySelectorAll("[data-place]"));
    var empty = document.querySelector("[data-place-empty]");
    placeInput.addEventListener("input", function () {
      var query = placeInput.value.trim().toLocaleLowerCase("it");
      var shown = 0;
      placeRows.forEach(function (row) {
        row.hidden = Boolean(query) && row.dataset.place.indexOf(query) === -1;
        if (!row.hidden) shown += 1;
      });
      if (empty) empty.hidden = shown !== 0;
    });
  }

  var form = document.querySelector("[data-global-search]");
  if (!form) return;
  var results = document.querySelector("[data-search-results]");
  var status = document.querySelector("[data-search-status]");
  var filters = document.querySelector("[data-search-filters]");
  var items = [];
  var kind = "";

  function norm(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("it");
  }

  function readStateFromUrl() {
    var params = new URLSearchParams(window.location.search);
    form.elements.q.value = params.get("q") || "";
    kind = params.get("corpus") || "";
    filters.querySelectorAll("button").forEach(function (button) {
      button.classList.toggle("active", (button.dataset.kind || "") === kind);
    });
  }

  function writeStateToUrl() {
    var params = new URLSearchParams();
    var query = form.elements.q.value.trim();
    if (query) params.set("q", query);
    if (kind) params.set("corpus", kind);
    var next = window.location.pathname + (params.toString() ? "?" + params.toString() : "");
    window.history.pushState({ q: query, corpus: kind }, "", next);
  }


  function searchWords(value) {
    return norm(value).match(/[\p{L}\p{N}]+/gu) || [];
  }

  function containsSearchWords(value, words) {
    var available = new Set(searchWords(value));
    return words.length > 0 && words.every(function (word) { return available.has(word); });
  }

  function resultLink(item, words) {
    var link = document.createElement("a");
    link.className = "search-result";
    link.href = item.url;
    var title = document.createElement("strong");
    title.textContent = item.title;
    link.appendChild(title);
    if (containsSearchWords(item.title, words)) {
      if (item.summary) {
        var summary = document.createElement("span");
        summary.className = "editorial-summary";
        summary.textContent = item.summary;
        link.appendChild(summary);
      }
      return link;
    }
    var titleWords = new Set(searchWords(item.title));
    var missing = new Set(words.filter(function (word) { return !titleWords.has(word); }));
    var text = String(item.text || "").replace(/\s+/g, " ").trim();
    var tokens = Array.from(text.matchAll(/[\p{L}\p{M}\p{N}]+/gu));
    var anchor = tokens.find(function (token) { return missing.has(norm(token[0])); });
    if (!anchor) return link;
    var start = Math.max(0, anchor.index - 65);
    if (start > 0) start = text.indexOf(" ", start) + 1;
    var end = Math.min(text.length, anchor.index + 130);
    if (end < text.length) end = Math.max(anchor.index + anchor[0].length, text.lastIndexOf(" ", end));
    var excerpt = text.slice(start, end);
    var note = document.createElement("span");
    note.className = "search-result-excerpt";
    note.appendChild(document.createTextNode("Nel testo: " + (start ? "… " : "")));
    var requested = new Set(words);
    var cursor = 0;
    Array.from(excerpt.matchAll(/[\p{L}\p{M}\p{N}]+/gu)).forEach(function (token) {
      if (!requested.has(norm(token[0]))) return;
      note.appendChild(document.createTextNode(excerpt.slice(cursor, token.index)));
      var mark = document.createElement("mark");
      mark.textContent = token[0];
      note.appendChild(mark);
      cursor = token.index + token[0].length;
    });
    note.appendChild(document.createTextNode(excerpt.slice(cursor) + (end < text.length ? " …" : "")));
    link.appendChild(note);
    return link;
  }

  function render() {
    var query = norm(form.elements.q.value).trim();
    var words = searchWords(query);
    var found = items.filter(function (item) {
      return (!kind || item.kind === kind) && containsSearchWords(item.title + " " + item.text, words);
    });
    status.textContent = query ? found.length + (found.length === 1 ? " risultato" : " risultati") : "Inserire una o più parole.";
    results.replaceChildren();
    if (!query) return;
    var groups = { ricette: "Ricette", fotografie: "Fotografie", approfondimenti: "Approfondimenti", geografia: "Geografia", ingredienti: "Ingredienti", eccellenze: "Eccellenze" };
    var groupUrls = { ricette: "/indici/ricette.html", fotografie: "/fotografia/", approfondimenti: "/approfondimenti/", geografia: "/geografia/", ingredienti: "/indici/ingredienti.html", eccellenze: "/indici/eccellenze/" };
    Object.keys(groups).forEach(function (groupKind) {
      var rows = found.filter(function (item) { return item.kind === groupKind; });
      if (!rows.length) return;
      var section = document.createElement("section");
      section.className = "search-group";
      section.dataset.kind = groupKind;
      var heading = document.createElement("h2");
      var headingLink = document.createElement("a");
      headingLink.href = groupUrls[groupKind];
      headingLink.textContent = groups[groupKind];
      heading.appendChild(headingLink);
      heading.appendChild(document.createTextNode(" "));
      var count = document.createElement("span");
      count.className = "count";
      count.textContent = rows.length;
      heading.appendChild(count);
      section.appendChild(heading);
      rows.forEach(function (item) { section.appendChild(resultLink(item, words)); });
      results.appendChild(section);
    });
  }

  fetch("../assets/search-data.json")
    .then(function (response) { return response.json(); })
    .then(function (data) {
      items = data;
      filters.hidden = false;
      readStateFromUrl();
      if (form.elements.q.value) render();
    });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    writeStateToUrl();
    render();
  });
  form.elements.q.addEventListener("input", render);
  filters.addEventListener("click", function (event) {
    var button = event.target.closest("button");
    if (!button) return;
    kind = button.dataset.kind || "";
    filters.querySelectorAll("button").forEach(function (candidate) {
      candidate.classList.toggle("active", candidate === button);
    });
    writeStateToUrl();
    render();
  });
  window.addEventListener("popstate", function () {
    readStateFromUrl();
    render();
  });
}());


(function () {
  var form = document.querySelector('[data-photo-controls]');
  var list = document.querySelector('[data-photo-list]');
  if (!form || !list) return;
  var cards = Array.from(list.querySelectorAll('.content-card'));
  var count = form.querySelector('[data-photo-count]');
  function render(writeUrl) {
    var country = form.elements.country.value;
    var order = form.elements.order.value;
    var visible = cards.filter(function (card) {
      var countries = (card.dataset.countries || '').split(/\s+/).filter(Boolean);
      return !country || (country === '__unknown__' ? countries.length === 0 : countries.includes(country));
    });
    cards.forEach(function (card) { card.hidden = !visible.includes(card); });
    visible.sort(function (a, b) {
      if (order === 'title') return a.dataset.title.localeCompare(b.dataset.title, 'it');
      var delta = Number(a.dataset.year || 0) - Number(b.dataset.year || 0);
      return order === 'old' ? delta : -delta;
    }).forEach(function (card) { list.appendChild(card); });
    count.textContent = visible.length + (visible.length === 1 ? ' album' : ' album');
    if (writeUrl) {
      var params = new URLSearchParams();
      if (country) params.set('paese', country);
      if (order !== 'recent') params.set('ordine', order);
      history.pushState({}, '', location.pathname + (params.toString() ? '?' + params : ''));
    }
  }
  function readUrl() {
    var params = new URLSearchParams(location.search);
    form.elements.country.value = params.get('paese') || '';
    form.elements.order.value = params.get('ordine') || 'recent';
    render(false);
  }
  form.addEventListener('change', function () { render(true); });
  addEventListener('popstate', readUrl);
  readUrl();
}());


(function () {
  var list = document.querySelector('[data-random-recipes]');
  var data = document.getElementById('home-recipe-data');
  if (!list || !data) return;
  var rows = JSON.parse(data.textContent).slice();
  for (var i = rows.length - 1; i > 0; i -= 1) {
    var j = Math.floor(Math.random() * (i + 1));
    var swap = rows[i]; rows[i] = rows[j]; rows[j] = swap;
  }
  rows.slice(0, 4).forEach(function (row) {
    var link = document.createElement('a');
    link.className = 'content-card';
    link.href = row.url;
    if (row.cover) {
      var image = document.createElement('img');
      image.src = row.cover;
      image.alt = '';
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';
      link.appendChild(image);
    }
    var title = document.createElement('strong');
    title.textContent = row.title;
    link.appendChild(title);
    list.appendChild(link);
  });
}());
