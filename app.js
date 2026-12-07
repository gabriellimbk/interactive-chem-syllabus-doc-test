(() => {
  'use strict';
  const data = window.CHEMISTRY_SYLLABUS_DATA || {
    topics: [window.ATOMIC_STRUCTURE_DATA?.topic].filter(Boolean),
    materials: window.ATOMIC_STRUCTURE_DATA?.materials || [],
    legacy_material_ids: window.ATOMIC_STRUCTURE_DATA?.legacy_material_ids || {}
  };
  const { topics, materials } = data;
  if (!topics?.length) return;
  const allOutcomes = [...new Map([...(data.canonical_topics || []).flatMap(item => item.outcomes),...topics.flatMap(item => [...item.outcomes,...(item.hidden_outcomes || [])])].map(outcome=>[outcome.id,outcome])).values()];
  const visibleOutcomeIds = [...new Set(topics.flatMap(item => item.outcomes.map(outcome => outcome.id)))];
  const topicByRef = new Map(topics.map(item => [item.reference, item]));
  const outcomeTopics = new Map();
  for (const item of topics) for (const outcome of item.outcomes) {
    if (!outcomeTopics.has(outcome.reference)) outcomeTopics.set(outcome.reference, []);
    outcomeTopics.get(outcome.reference).push(item);
    if (outcome.canonical_reference && !outcomeTopics.has(outcome.canonical_reference)) outcomeTopics.set(outcome.canonical_reference,[item]);
  }
  const topicLabel = item => item.reference + ' ' + item.title;
  const outcomeLabel = outcome => outcome.kind === 'other_concepts' ? 'other concepts' : outcome.display_accessible_label || outcome.display_label || outcome.reference;
  const outcomeParent = outcome => outcome.display_parent_reference || outcome.parent_reference;
  const displayedOutcome = outcome => ({text:outcome.display_text ?? outcome.text,emphasis:outcome.display_emphasis ?? outcome.emphasis});
  let topic = topics[0];
  const list = document.querySelector('.outcome-list');
  const materialById = new Map(materials.map(material => [material.id, material]));
  const rows = new Map();
  const topicEntries = new Map();
  const storageKey = 'chemistry-syllabus:9476:2026:highlights';
  const masteryStorageKey = 'chemistry-syllabus:9476:2026:mastery';
  const colourNames = { none: 'no colour', yellow: 'yellow', green: 'green' };
  const colours = ['none', 'yellow', 'green'];
  const live = document.getElementById('interaction-status');
  let highlights = Object.create(null);
  let mastered = Object.create(null);

  function readHighlights(value) {
    const parsed = value ? JSON.parse(value) : null;
    const next = Object.create(null);
    if (parsed?.schemaVersion === 1 && parsed.highlights && typeof parsed.highlights === 'object') {
      for (const outcome of allOutcomes) {
        const colour = parsed.highlights[outcome.id];
        if (colours.includes(colour)) next[outcome.id] = colour;
        else if (outcome.progress_parent_id && colours.includes(parsed.highlights[outcome.progress_parent_id])) next[outcome.id] = parsed.highlights[outcome.progress_parent_id];
      }
    }
    return next;
  }
  try { highlights = readHighlights(localStorage.getItem(storageKey)); }
  catch { /* Keep the default highlights if saved data is unavailable. */ }

  function readMastery(value) {
    const parsed = value ? JSON.parse(value) : null;
    const next = Object.create(null);
    if (parsed?.schemaVersion === 1 && parsed.completed && typeof parsed.completed === 'object') {
      for (const outcome of allOutcomes) {
        if (typeof parsed.completed[outcome.id] === 'boolean') next[outcome.id] = parsed.completed[outcome.id];
        else if (outcome.progress_parent_id && parsed.completed[outcome.progress_parent_id] === true) next[outcome.id] = true;
      }
    }
    return next;
  }
  try { mastered = readMastery(localStorage.getItem(masteryStorageKey)); }
  catch { /* Keep the default checkboxes if saved data is unavailable. */ }

  function updateMastery() {
    let checked = 0;
    for (const row of rows.values()) {
      row.checkbox.checked = mastered[row.outcome.id] === true;
      if (row.checkbox.checked) checked++;
    }
    const total = rows.size;
    const percent = total ? checked / total * 100 : 0;
    document.getElementById('mastery').dataset.level = total && checked === total ? 'green' : percent >= 50 ? 'yellow' : 'orange';
    document.getElementById('mastery-count').textContent = `${checked} / ${total}`;
    document.getElementById('mastery-percent').textContent = `${Math.round(percent)}%`;
    document.getElementById('mastery-fill').style.width = `${percent}%`;
    const progress = document.getElementById('mastery-progress');
    progress.setAttribute('aria-valuemax', String(total));
    progress.setAttribute('aria-valuenow', String(checked));
    progress.setAttribute('aria-valuetext', `${checked} of ${total} outcomes mastered (${Math.round(percent)}%)`);
    updateTopicProgress();
  }

  function announce(message) { live.textContent = message; }
  function saveHighlights() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ schemaVersion: 1, highlights }));
    } catch { /* Keep highlights available for this visit. */ }
  }
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function appendOutcomeText(node, outcome) {
    const characters = Array.from(outcome.text);
    const spans = [...(outcome.emphasis || [])].sort((a, b) => a.start - b.start);
    let cursor = 0;
    for (let index = 0; index < spans.length; index++) {
      const emphasis = spans[index];
      node.append(document.createTextNode(characters.slice(cursor, emphasis.start).join('')));
      const next = spans[index + 1];
      if (emphasis.style === 'sub' && next?.style === 'sup' && emphasis.end === next.start) {
        const pair = element('span', 'script-pair');
        pair.append(element('sub', '', characters.slice(emphasis.start, emphasis.end).join('')), element('sup', '', characters.slice(next.start, next.end).join('')));
        node.append(pair);
        cursor = next.end;
        index++;
      } else {
        node.append(element(({bold:'strong', italic:'em', sup:'sup', sub:'sub'})[emphasis.style] || 'span', '', characters.slice(emphasis.start, emphasis.end).join('')));
        cursor = emphasis.end;
      }
    }
    node.append(document.createTextNode(characters.slice(cursor).join('')));
  }

  function imageNode(src, material, face) {
    const image = element('img');
    image.src = src;
    image.alt = `${material.title}${face ? `: ${face} image` : ''}`;
    image.width = material.width;
    image.height = material.height;
    image.loading = 'lazy';
    image.decoding = 'async';
    return image;
  }
  function materialSection(material, ref, displayRef = ref) {
    const section = element('section', `material-section${material.height > material.width ? ' portrait' : ''}`);
    section.id = materialDomId(ref, material.id);
    section.dataset.materialId = material.id;
    section.style.setProperty('--card-width', `${material.display_width_rem}rem`);
    const title = element('h3', 'sr-only', material.title);
    title.id = `${section.id}-title`;
    section.setAttribute('aria-labelledby', title.id);
    section.append(title);
    const surface = element('div', `image-surface${material.height > material.width ? ' portrait' : ''}`);
    surface.id = `${section.id}-image`;
    const imageButton = element('button', 'image-trigger');
    imageButton.type = 'button';
    let answerVisible = false;
    let enlarged = false;
    function setImageLabel() {
      imageButton.setAttribute('aria-label', material.kind === 'flipcard'
        ? `${material.title} for ${displayRef}. ${answerVisible ? 'Answer shown; activate to flip to question.' : 'Question shown; activate to flip to answer.'}`
        : `${enlarged ? 'Restore original size of' : 'Enlarge'} ${material.title} for ${displayRef}`);
    }
    setImageLabel();
    imageButton.setAttribute('aria-controls', surface.id);
    imageButton.setAttribute('aria-pressed', 'false');
    const actions = element('div', 'card-actions');
    if (material.kind === 'flipcard') {
      const stage = element('div', 'flip-stage');
      stage.style.aspectRatio = `${material.width} / ${material.height}`;
      const inner = element('div', 'flip-inner');
      inner.id = `${section.id}-faces`;
      const question = element('div', 'flip-face question');
      const answer = element('div', 'flip-face answer');
      question.append(imageNode(material.question, material, 'question'));
      answer.append(imageNode(material.answer, material, 'answer'));
      answer.setAttribute('aria-hidden', 'true');
      inner.append(question, answer);
      stage.append(inner);
      imageButton.append(stage);
      imageButton.dataset.action = 'flip';
      imageButton.setAttribute('aria-controls', inner.id);
      imageButton.addEventListener('click', () => {
        answerVisible = !answerVisible;
        inner.classList.toggle('is-flipped', answerVisible);
        question.setAttribute('aria-hidden', String(answerVisible));
        answer.setAttribute('aria-hidden', String(!answerVisible));
        imageButton.setAttribute('aria-pressed', String(answerVisible));
        setImageLabel();
        announce(`${material.title}: ${answerVisible ? 'answer' : 'question'} shown.`);
      });
    } else {
      imageButton.append(imageNode(material.image, material));
      imageButton.addEventListener('click', toggleImageSize);
    }
    surface.append(imageButton);
    section.append(surface);
    if (material.content_note) {
      const note = element('p', 'material-note', material.content_note);
      note.id = `${section.id}-note`;
      imageButton.setAttribute('aria-describedby', note.id);
      section.append(note);
    }
    const enlarge = element('button', 'card-button', 'Enlarge image');
    enlarge.type = 'button';
    enlarge.dataset.action = 'enlarge';
    enlarge.setAttribute('aria-controls', surface.id);
    enlarge.setAttribute('aria-pressed', 'false');
    function toggleImageSize() {
      enlarged = !enlarged;
      section.classList.toggle('is-enlarged', enlarged);
      enlarge.textContent = enlarged ? 'Original size' : 'Enlarge image';
      enlarge.setAttribute('aria-pressed', String(enlarged));
      if (material.kind !== 'flipcard') imageButton.setAttribute('aria-pressed', String(enlarged));
      setImageLabel();
      surface.scrollLeft = 0;
      announce(`${material.title}: ${enlarged ? 'enlarged in the page' : 'original size restored'}.`);
    }
    enlarge.addEventListener('click', toggleImageSize);
    actions.append(enlarge);
    section.insertBefore(actions, surface);
    let errorShown = false;
    section.querySelectorAll('img').forEach(image => image.addEventListener('error', () => {
      if (errorShown) return;
      errorShown = true;
      const error = element('p', 'image-error', 'This image could not be loaded. Please try reopening the page.');
      error.setAttribute('role', 'alert');
      surface.after(error);
    }));
    return section;
  }

  function updateColour(outcome) {
    const row = rows.get(outcome.reference);
    const colour = highlights[outcome.id] || 'none';
    row.main.dataset.colour = colour;
    row.highlight.setAttribute('aria-label', `${outcomeLabel(outcome)}: ${displayedOutcome(outcome).text}. Current highlight: ${colourNames[colour]}. Click to change colour.`);
    row.reference.setAttribute('aria-label', `Highlight ${outcomeLabel(outcome)}. Current highlight: ${colourNames[colour]}. Click to change colour.`);
  }
  function setExpanded(ref, expanded) {
    const row = rows.get(ref);
    if (!row || !row.toggle) return;
    row.toggle.setAttribute('aria-expanded', String(expanded));
    row.expansion.hidden = !expanded;
    row.controls.hidden = !expanded;
    row.toggle.setAttribute('aria-label', `${expanded ? 'Hide' : 'Show'} worked examples for ${outcomeLabel(row.outcome)}`);
  }
  function materialDomId(ref, id) {
    return `example-${ref.replace(/[^a-z0-9]+/gi, '-').replace(/-$/, '')}-${id}`;
  }
  function applyRoute() {
    if (location.hash === '#learning-outcomes' && rows.size) return;
    const params = new URLSearchParams(location.hash.slice(1));
    const ref = params.get('outcome');
    const requested = params.get(data.view === 'lectures' ? 'lecture' : 'topic');
    const oldTopic = params.get('topic');
    const legacy = data.view === 'lectures' ? data.legacy_topic_routes?.[oldTopic] : oldTopic;
    let selected = topicByRef.get(requested) || topicByRef.get(legacy) || outcomeTopics.get(ref)?.[0] || topics[0];
    if (ref && !selected.outcomes.some(outcome => outcome.reference === ref || outcome.canonical_reference === ref)) selected = outcomeTopics.get(ref)?.[0] || selected;
    if (selected !== topic || rows.size === 0) renderTopic(selected);
    const row = rows.get(ref) || [...rows.values()].find(row=>row.outcome.canonical_reference===ref);
    if (!row) return;
    setExpanded(row.outcome.reference, true);
    const requestedMaterial = params.get('material');
    const materialId = data.legacy_material_ids?.[requestedMaterial] || requestedMaterial;
    const target = (row.outcome.material_ids || []).includes(materialId) ? document.getElementById(materialDomId(row.outcome.reference, materialId)) : row.panel?.querySelector('.material-section') || row.group;
    requestAnimationFrame(() => target?.scrollIntoView({ block: 'start', behavior: 'instant' }));
  }

  function contextParagraph(text, emphasis = [], marker) {
    const paragraph = element('p', 'outcome-context');
    if (marker) {
      paragraph.classList.add('has-marker');
      paragraph.append(element('span', 'context-reference', marker));
      const content = element('span', 'outcome-context-text');
      appendOutcomeText(content, {text, emphasis});
      paragraph.append(content);
    } else appendOutcomeText(paragraph, {text, emphasis});
    return paragraph;
  }

  function appendSourceImages(container, images) {
    for (const source of images || []) {
      const figure = element('figure', 'syllabus-figure');
      const image = element('img');
      image.src = source.src;
      image.alt = source.alt || 'Original syllabus notation';
      if (source.width) image.width = source.width;
      if (source.height) image.height = source.height;
      image.loading = 'lazy';
      figure.append(image);
      if (source.caption) figure.append(element('figcaption', '', source.caption));
      container.append(figure);
    }
  }

  function renderTopic(selected) {
    topic = selected;
    rows.clear();
    list.replaceChildren();
    document.getElementById('topic-title').textContent = topicLabel(topic);
    document.title = topic.title + ' — Chemistry learning outcomes';
    const contentList = document.getElementById('content-list');
    contentList.replaceChildren();
    for (const [index, text] of (topic.content || []).entries()) {
      const item = element('li');
      appendOutcomeText(item, {text, emphasis:topic.content_emphasis?.[index] || []});
      contentList.append(item);
    }
    document.querySelector('.topic-content').hidden = !contentList.children.length;
    const context = document.getElementById('topic-context');
    context.replaceChildren();
    if (topic.preamble) {
      const preamble = element('p');
      appendOutcomeText(preamble, {text:topic.preamble, emphasis:topic.preamble_emphasis || []});
      context.append(preamble);
    }
    appendSourceImages(context, topic.context_images);
    context.hidden = !context.children.length;
    const note = document.getElementById('outcomes-note');
    note.replaceChildren();
    note.hidden = !topic.learning_outcomes_note;
    if (topic.learning_outcomes_note) appendOutcomeText(note, {text:topic.learning_outcomes_note, emphasis:topic.learning_outcomes_note_emphasis || []});
    const stem = document.querySelector('.stem');
    document.getElementById('outcomes-heading').textContent = topic.learning_outcomes_heading || 'Learning Outcomes';
    stem.textContent = topic.learning_outcomes_stem ?? 'Candidates should be able to:';
    stem.hidden = !stem.textContent;
    document.querySelector('.page').classList.toggle('long-references', topic.outcomes.some(outcome => outcome.kind !== 'other_concepts' && (outcome.display_marker || outcomeLabel(outcome)).length > 8));
    for (const [outcomeIndex, outcome] of topic.outcomes.entries()) {
      const label = outcomeLabel(outcome);
      if (outcome.context_before) list.append(contextParagraph(outcome.context_before, outcome.context_before_emphasis));
      const previous = topic.outcomes[outcomeIndex - 1];
      if (outcome.shared_stem && (!previous || outcomeParent(previous) !== outcomeParent(outcome) || previous.shared_stem !== outcome.shared_stem)) list.append(contextParagraph(outcome.shared_stem, outcome.shared_stem_emphasis, outcome.display_parent_marker));
      const group = element('div', 'outcome-group');
      group.setAttribute('role', 'listitem');
      group.dataset.outcome = outcome.reference;
      const main = element('div', 'outcome-row');
      const checkLabel = element('label', 'outcome-check');
      const checkbox = element('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'mastery-checkbox';
      checkbox.setAttribute('aria-label', `Mark ${label} as mastered`);
      checkLabel.append(checkbox);
      const reference = element('button', 'outcome-reference', outcome.kind === 'other_concepts' ? '' : outcome.display_marker || label);
      reference.type = 'button';
      reference.dataset.action = 'highlight-reference';
      if (outcome.kind === 'other_concepts') {
        reference.style.visibility = 'hidden';
        reference.tabIndex = -1;
        reference.setAttribute('aria-hidden', 'true');
      }
      const cell = element('div', 'outcome-content');
      const highlight = element('button', 'outcome-text');
      highlight.type = 'button';
      highlight.dataset.action = 'highlight';
      appendOutcomeText(highlight, displayedOutcome(outcome));
      cell.append(highlight);
      appendSourceImages(cell, outcome.images);
      main.append(checkLabel, reference, cell);
      group.append(main);
      let toggle = null;
      let panel = null;
      let controls = null;
      if (outcome.material_ids?.length) {
        const actions = element('div', 'row-actions');
        toggle = element('button', 'material-toggle');
        toggle.type = 'button';
        toggle.append(element('span', 'chevron'));
        toggle.lastElementChild.setAttribute('aria-hidden', 'true');
        const panelId = `worked-${outcome.reference.replace(/[^a-z0-9]/gi, '-')}`;
        toggle.setAttribute('aria-controls', panelId);
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-label', `Show worked examples for ${label}`);
        actions.append(toggle);
        cell.append(actions);
        panel = element('div', 'material-panel');
        panel.id = panelId;
        panel.hidden = true;
        panel.setAttribute('role', 'region');
        panel.setAttribute('aria-label', `Worked examples for ${label}`);
        for (const [index, id] of outcome.material_ids.entries()) {
          const section = materialSection(materialById.get(id), outcome.reference, label);
          if (index === 0) {
            controls = section.querySelector('.card-actions');
            controls.hidden = true;
            actions.append(controls);
          }
          panel.append(section);
        }
        group.append(panel);
        toggle.addEventListener('click', () => setExpanded(outcome.reference, toggle.getAttribute('aria-expanded') !== 'true'));
      }
      list.append(group);
      rows.set(outcome.reference, { main, checkbox, reference, highlight, toggle, controls, expansion: panel, panel, group, outcome });
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) mastered[outcome.id] = true;
        else if (outcome.progress_parent_id) mastered[outcome.id] = false;
        else delete mastered[outcome.id];
        updateMastery();
        try { localStorage.setItem(masteryStorageKey, JSON.stringify({ schemaVersion: 1, completed: mastered })); }
        catch { /* Keep checkboxes available for this visit. */ }
        announce(document.getElementById('mastery-progress').getAttribute('aria-valuetext'));
      });
      const cycleHighlight = () => {
        const current = highlights[outcome.id] || 'none';
        const colour = colours[(colours.indexOf(current) + 1) % colours.length];
        if (colour === 'none') delete highlights[outcome.id];
        else highlights[outcome.id] = colour;
        updateColour(outcome);
        saveHighlights();
        announce(`${label}: ${colourNames[colour]}.`);
      };
      highlight.addEventListener('click', cycleHighlight);
      reference.addEventListener('click', cycleHighlight);
      updateColour(outcome);
      const following = topic.outcomes[outcomeIndex + 1];
      if (outcome.shared_note && (!following || outcomeParent(following) !== outcomeParent(outcome) || following.shared_note !== outcome.shared_note)) list.append(contextParagraph(outcome.shared_note, outcome.shared_note_emphasis));
    }
    updateMastery();
  }

  function updateTopicProgress() {
    // Shared outcomes count once; hidden and supplementary outcomes do not count.
    const checkedOverall = visibleOutcomeIds.reduce((count, id) => count + Number(mastered[id] === true), 0);
    const totalOverall = visibleOutcomeIds.length;
    const percentOverall = totalOverall ? checkedOverall / totalOverall * 100 : 0;
    document.getElementById('overall-mastery').dataset.level = totalOverall && checkedOverall === totalOverall ? 'green' : percentOverall >= 50 ? 'yellow' : 'orange';
    document.getElementById('overall-mastery-percent').textContent = Math.round(percentOverall) + '%';
    document.getElementById('overall-mastery-fill').style.width = percentOverall + '%';
    const overallProgress = document.getElementById('overall-mastery-progress');
    overallProgress.setAttribute('aria-valuemax', String(totalOverall));
    overallProgress.setAttribute('aria-valuenow', String(checkedOverall));
    overallProgress.setAttribute('aria-valuetext', `${checkedOverall} of ${totalOverall} outcomes mastered overall (${Math.round(percentOverall)}%)`);
    for (const item of topics) {
      const entry = topicEntries.get(item.reference);
      if (!entry) continue;
      const checked = item.outcomes.reduce((count, outcome) => count + Number(mastered[outcome.id] === true), 0);
      const total = item.outcomes.length;
      const percent = total ? checked / total * 100 : 0;
      entry.button.dataset.level = checked === total && total > 0 ? 'green' : percent >= 50 ? 'yellow' : 'orange';
      entry.count.textContent = checked + ' / ' + total;
      entry.percent.textContent = Math.round(percent) + '%';
      entry.fill.style.width = percent + '%';
      entry.button.setAttribute('aria-label', topicLabel(item) + '. ' + checked + ' of ' + total + ' outcomes mastered, ' + Math.round(percent) + '%.');
      if (item === topic) entry.button.setAttribute('aria-current', 'page');
      else entry.button.removeAttribute('aria-current');
    }
  }

  const drawer = document.getElementById('topic-drawer');
  const selectTopic = document.getElementById('select-topic');
  const topicList = document.getElementById('topic-list');
  selectTopic.addEventListener('click', () => {
    updateTopicProgress();
    drawer.showModal();
    selectTopic.setAttribute('aria-expanded', 'true');
    document.body.classList.add('topic-panel-open');
    const current = topicEntries.get(topic.reference)?.button;
    if (current) { current.focus({preventScroll:true}); current.scrollIntoView({block:'nearest'}); }
  });
  document.getElementById('close-topics').addEventListener('click', () => drawer.close());
  drawer.addEventListener('close', () => {
    selectTopic.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('topic-panel-open');
    selectTopic.focus({preventScroll:true});
  });
  drawer.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const buttons = [...drawer.querySelectorAll('button:not([disabled])')];
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  });
  drawer.addEventListener('click', event => {
    if (event.target !== drawer) return;
    const bounds = drawer.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX >= bounds.right || event.clientY < bounds.top || event.clientY >= bounds.bottom) drawer.close();
  });
  for (const item of topics) {
    const button = element('button', 'topic-option');
    button.type = 'button';
    button.dataset.topic = item.reference;
    const title = element('span', 'topic-option-title', topicLabel(item));
    const summary = element('span', 'topic-option-summary');
    const count = element('span', 'topic-option-count');
    const percent = element('span', 'topic-option-percent');
    summary.append(count, percent);
    const track = element('span', 'topic-option-track');
    track.setAttribute('aria-hidden', 'true');
    const fill = element('span', 'topic-option-fill');
    track.append(fill);
    button.append(title, summary, track);
    topicEntries.set(item.reference, {button, count, percent, fill});
    topicList.append(button);
    button.addEventListener('click', () => {
      location.hash = new URLSearchParams({[data.view === 'lectures' ? 'lecture' : 'topic']:item.reference}).toString();
      if (topic !== item) renderTopic(item);
      drawer.close();
      window.scrollTo(0, 0);
    });
  }
  window.addEventListener('storage', event => {
    try {
      if (event.key === storageKey || event.key === null) {
        highlights = readHighlights(event.newValue);
        topic.outcomes.forEach(updateColour);
      }
      if (event.key === masteryStorageKey || event.key === null) {
        mastered = readMastery(event.newValue);
        updateMastery();
      }
    } catch { /* Ignore malformed state from another tab. */ }
  });
  window.addEventListener('hashchange', applyRoute);
  applyRoute();
  const welcome = document.getElementById('welcome-dialog');
  welcome.addEventListener('close', () => {
    document.body.classList.remove('welcome-open');
    selectTopic.focus({preventScroll:true});
  });
  welcome.showModal();
  document.body.classList.add('welcome-open');
})();
