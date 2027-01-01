(() => {
  'use strict';
  const sections = ['work', 'research', 'side-quests', 'life'];
  const label = id => id === 'side-quests' ? 'side quests' : id;
  const years = value => [...new Set(String(value || '').match(/\b(?:19|20)\d{2}\b/g) || [])].join('–');
  const page = id => id === 'portfolio' ? 'portfolio.html' : `portfolio-${id}.html`;
  const entryPage = id => `portfolio-entry.html?entry=${encodeURIComponent(id)}`;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function link(text, href, className) {
    const node = el('a', className, text);
    node.href = href;
    return node;
  }

  function safeLink(url) {
    try {
      const parsed = new URL(url);
      return ['https:', 'http:', 'mailto:'].includes(parsed.protocol) ? parsed.href : null;
    } catch { return null; }
  }

  function media(block, data, assetUrl) {
    const asset = data.assets?.[block.asset];
    if (!asset) return el('p', 'archive-muted', 'Attachment unavailable.');
    const figure = el('figure', 'archive-figure');
    const url = assetUrl(block.asset);
    if (asset.type.startsWith('image/')) {
      const image = el('img');
      image.src = url;
      image.alt = block.alt || block.caption || asset.name;
      image.loading = 'lazy';
      image.decoding = 'async';
      figure.append(image);
    } else if (asset.type.startsWith('video/') || asset.type.startsWith('audio/')) {
      const player = el(asset.type.startsWith('video/') ? 'video' : 'audio');
      player.src = url;
      player.controls = true;
      player.preload = 'metadata';
      figure.append(player);
    } else if (asset.type === 'application/pdf') {
      const preview = el('object', 'archive-pdf');
      preview.type = 'application/pdf';
      preview.data = url;
      preview.setAttribute('aria-label', block.caption || asset.name);
      preview.append(el('p', '', 'Use the download link below to read this document.'));
      figure.append(preview);
    }
    if (!asset.type.startsWith('image/') || block.download) {
      const download = link(block.label || `download ${asset.name}`, url, 'archive-download');
      download.download = asset.name;
      figure.append(download);
    }
    if (block.caption) figure.append(el('figcaption', '', block.caption));
    return figure;
  }

  function renderBlocks(article, blocks, data, assetUrl) {
    for (const block of blocks) {
      if (block.type === 'paragraph') article.append(el('p', '', block.text));
      if (block.type === 'note' || block.type === 'media-slot') {
        const note = el(block.collapsed ? 'details' : 'aside', block.collapsed ? 'archive-disclosure' : block.type === 'media-slot' ? 'archive-media-slot' : 'archive-note');
        if (block.label) note.append(el(block.collapsed ? 'summary' : 'p', 'archive-note-label', block.label));
        note.append(el('p', '', block.text));
        article.append(note);
      }
      if (block.type === 'heading') article.append(el('h2', '', block.text));
      if (block.type === 'list') {
        const list = el('ul');
        block.items.forEach(item => list.append(el('li', '', item)));
        article.append(list);
      }
      if (block.type === 'quote') {
        const quote = el('blockquote', '', block.text);
        if (block.attribution) quote.append(el('cite', '', block.attribution));
        article.append(quote);
      }
      if (block.type === 'media') article.append(media(block, data, assetUrl));
      if (block.type === 'gallery') {
        const gallery = el('div', 'archive-gallery');
        block.items.forEach(item => gallery.append(media(item, data, assetUrl)));
        article.append(gallery);
      }
      if (block.type === 'link') {
        const href = safeLink(block.url);
        if (href) {
          const row = el('p');
          const external = link(block.label + ' ↗', href, 'archive-external');
          external.target = '_blank';
          external.rel = 'noreferrer noopener';
          row.append(external);
          article.append(row);
        }
      }
      if (block.type === 'timeline') {
        const timeline = el('ol', 'archive-timeline');
        timeline.setAttribute('aria-label', 'Life timeline');
        block.items.forEach(item => {
          const moment = el('li');
          const date = el('time', '', years(item.date));
          const year = years(item.datetime);
          if (/^\d{4}$/.test(year)) date.dateTime = year;
          const story = el('div');
          story.append(el('p', '', item.text));
          if (item.note) story.append(el('p', 'archive-muted', item.note));
          moment.append(date, story);
          timeline.append(moment);
        });
        article.append(timeline);
      }
    }
  }

  function header(parent, eyebrow, title, description) {
    const heading = el('header', 'archive-heading');
    if (eyebrow) heading.append(el('p', 'archive-eyebrow', eyebrow));
    heading.append(el('h1', '', title));
    if (description) {
      const introduction = el('div', 'archive-introduction');
      description.split(/\n\s*\n/).forEach(text => introduction.append(el('p', '', text)));
      heading.append(introduction);
    }
    parent.append(heading);
  }

  const tag = entry => [entry.kind, years(entry.date)].filter(Boolean).join(' · ');

  // A list of names. The active name decides which object and caption are shown.
  function collection(parent, groups, data, assetUrl) {
    const list = el('div', 'portfolio-index');
    const records = [];
    for (const group of groups) {
      if (group.title) list.append(el('h2', 'portfolio-group', ':: ' + group.title));
      const names = el('ul', 'portfolio-names');
      for (const entry of group.entries) {
        const row = el('li');
        const anchor = link('', entryPage(entry.id), 'archive-entry-link');
        anchor.append(el(group.title ? 'h3' : 'h2', 'archive-entry-title', entry.title), el('p', 'portfolio-label', tag(entry)), el('p', 'portfolio-line', entry.summary));
        row.append(anchor);
        names.append(row);
        records.push({ entry, row, anchor });
      }
      list.append(names);
    }
    const caption = el('div', 'portfolio-caption');
    caption.setAttribute('aria-hidden', 'true');
    parent.append(list, caption);
    if (!records.length) return () => {};
    let active = null, pointing = false;
    const show = record => {
      if (active === record) return;
      if (active) delete active.row.dataset.active;
      active = record;
      record.row.dataset.active = 'true';
      caption.replaceChildren(el('p', '', record.entry.summary), el('p', 'portfolio-caption-meta', record.entry.signal || ''));
      const position = records.indexOf(record);
      present(record.entry, assetUrl, [1, 2, -1, 3].map(step => records[position + step]?.entry.object));
    };
    for (const record of records) {
      record.anchor.addEventListener('pointerenter', event => { if (event.pointerType === 'touch') return; pointing = true; show(record); });
      record.anchor.addEventListener('focus', () => show(record));
    }
    list.addEventListener('pointerleave', () => { pointing = false; });
    // Without a pointer on the list, the name nearest the reading line leads.
    const main = document.querySelector('.portfolio-main');
    const follow = () => {
      if (pointing || !main.scrollHeight) return;
      const range = main.scrollHeight - main.clientHeight, box = main.getBoundingClientRect();
      const line = box.top + box.height * (range > 0 ? .12 + .8 * main.scrollTop / range : 0);
      let nearest = records[0], distance = Infinity;
      for (const record of records) {
        const area = record.row.getBoundingClientRect(), gap = Math.abs(area.top + area.height / 2 - line);
        if (gap < distance) { distance = gap; nearest = record; }
      }
      show(nearest);
    };
    main?.addEventListener('scroll', follow, { passive: true });
    show(records[0]);
    return () => main?.removeEventListener('scroll', follow);
  }

  function present(entry, assetUrl, warm = []) {
    window.MWPortfolioObject?.show(entry.object, { url: entry.objectAsset ? assetUrl(entry.objectAsset) : undefined, warm });
  }

  function render(container, data, { section = 'portfolio', entryId, assetUrl, lockButton }) {
    const previousNavScroll = container.querySelector?.('.archive-nav')?.scrollLeft || 0;
    container.replaceChildren();
    const entry = section === 'entry' ? data.entries.find(item => item.id === entryId) : null;
    const activeSection = entry?.section || section;
    container.dataset.view = section;
    document.body.dataset.portfolioView = section;
    let release = () => {};
    const top = el('div', 'archive-view-top');
    top.id = 'portfolio-view-top';
    container.append(top);
    const toolbar = el('div', 'archive-toolbar');
    const nav = el('nav', 'archive-nav');
    nav.setAttribute('aria-label', 'Portfolio sections');
    for (const id of ['portfolio', ...sections]) {
      const anchor = link(id === 'portfolio' ? 'index' : label(id), page(id));
      if (activeSection === id) anchor.setAttribute('aria-current', 'page');
      nav.append(anchor);
    }
    lockButton.hidden = false;
    lockButton.setAttribute('aria-label', 'Lock portfolio');
    lockButton.title = 'Lock portfolio';
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('class', 'archive-lock-icon');
    icon.setAttribute('viewBox', '0 0 16 16');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '1.2');
    icon.setAttribute('aria-hidden', 'true');
    const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    outline.setAttribute('d', 'M5 7V5a3 3 0 0 1 6 0v2M4 7h8a1 1 0 0 1 1 1v5H3V8a1 1 0 0 1 1-1Z');
    icon.append(outline);
    lockButton.replaceChildren(icon, el('span', 'archive-lock-label', 'lock'));
    toolbar.append(nav, lockButton);
    container.append(toolbar);
    // Names pass under the section links, so the links gain a backing once the page moves.
    const main = document.querySelector('.portfolio-main');
    const shade = () => { toolbar.dataset.scrolled = String(main.scrollTop > 12); };
    main?.addEventListener('scroll', shade, { passive: true });

    if (section === 'portfolio' || sections.includes(section)) {
      const index = section === 'portfolio';
      header(container, '', label(section), index ? data.introduction : data.sections[section].description);
      const find = ids => ids.map(id => data.entries.find(item => item.id === id)).filter(Boolean);
      const entries = data.entries.filter(item => item.section === section);
      const groups = index ? [{ entries: find(data.featured || []) }]
        : data.sections[section].groups?.length ? data.sections[section].groups.map(group => ({ title: group.title, entries: find(group.entries) }))
          : [{ entries }];
      release = collection(container, groups.filter(group => group.entries.length), data, assetUrl);
    } else if (entry) {
      present(entry, assetUrl);
      const reading = el('div', 'archive-reading-copy');
      reading.append(link('← ' + label(entry.section), page(entry.section), 'archive-back'));
      header(reading, entry.kind, entry.title, entry.summary);
      const facts = [...entry.metadata || []];
      if (entry.date) facts.push({ label: 'year', value: years(entry.date) });
      if (entry.status && !facts.some(item => item.label === 'status')) facts.push({ label: 'status', value: entry.status.toLowerCase() });
      if (facts.length) {
        const metadata = el('dl', 'archive-metadata');
        facts.forEach(item => {
          const pair = el('div');
          pair.append(el('dt', '', item.label), el('dd', '', item.value));
          metadata.append(pair);
        });
        reading.append(metadata);
      }
      const article = el('article', 'archive-article');
      renderBlocks(article, entry.blocks, data, assetUrl);
      reading.append(article);
      const order = (data.sections[entry.section].groups || []).flatMap(group => group.entries);
      const siblings = order.length ? order.map(id => data.entries.find(item => item.id === id)).filter(Boolean) : data.entries.filter(item => item.section === entry.section);
      const position = siblings.findIndex(item => item.id === entry.id);
      const next = el('nav', 'archive-adjacent');
      next.setAttribute('aria-label', 'Other entries');
      if (position > 0) {
        const previous = link('', entryPage(siblings[position - 1].id));
        previous.append(el('span', '', 'previous'), el('strong', '', siblings[position - 1].title));
        next.append(previous);
      }
      if (position >= 0 && position < siblings.length - 1) {
        const following = link('', entryPage(siblings[position + 1].id));
        following.append(el('span', '', 'next'), el('strong', '', siblings[position + 1].title));
        next.append(following);
      }
      reading.append(next);
      container.append(reading);
    } else {
      header(container, 'portfolio', 'entry unavailable', 'This entry is not in this collection.');
      container.append(link('← return to the collection', page('portfolio'), 'archive-back'));
    }
    if (typeof nav.clientWidth === 'number') {
      nav.scrollLeft = previousNavScroll;
      const active = Array.from(nav.children).find(node => node.getAttribute('aria-current') === 'page');
      if (active && active.offsetLeft < nav.scrollLeft) nav.scrollLeft = active.offsetLeft;
      if (active && active.offsetLeft + active.offsetWidth > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = active.offsetLeft + active.offsetWidth - nav.clientWidth;
    }
    return () => {
      release();
      main?.removeEventListener('scroll', shade);
      container.querySelectorAll('audio, video').forEach(player => { player.pause(); player.removeAttribute('src'); player.load(); });
      container.replaceChildren();
    };
  }

  window.MWPortfolioRenderer = Object.freeze({ render });
})();
