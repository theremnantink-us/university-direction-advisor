const form = document.querySelector('#questionnaire');
const interests = document.querySelector('#interests');
const ranking = document.querySelector('#ranking');
const savedList = document.querySelector('#saved-list');
const filter = document.querySelector('#minimum-match');
const details = document.querySelector('#detail-dialog');
const comparison = document.querySelector('#comparison-dialog');
const savedCount = document.querySelector('#saved-count');
const announcement = document.querySelector('#announcement');
const format = new Intl.NumberFormat('ru', { style: 'percent', maximumFractionDigits: 1 });
const storageKey = 'orientir.saved-programs';
const programsById = new Map(programs.map((program) => [program.id, program]));
const saved = readSavedPrograms();
const selected = new Set();

let ranked = [];
let lastAnswers = [];
let activeView = 'questionnaire-view';

const interestDescriptions = [
  'Писать код и создавать приложения',
  'Находить ответы в числах и наблюдениях',
  'Улучшать работу команды и сервисов',
  'Продумывать интерфейсы и сценарии',
];
const scaleDescriptions = ['совсем не интересно', 'мало интересно', 'умеренно интересно', 'интересно', 'очень интересно'];

function readSavedPrograms() {
  try {
    const ids = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return new Set(Array.isArray(ids) ? ids.filter((id) => programsById.has(id)) : []);
  } catch {
    return new Set();
  }
}

function persistSavedPrograms() {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...saved]));
    return true;
  } catch {
    return false;
  }
}

function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, handler, className = 'button button-quiet') {
  const node = element('button', label, className);
  node.type = 'button';
  node.addEventListener('click', handler);
  return node;
}

function announce(text) {
  announcement.textContent = text;
}

function selectView(id) {
  activeView = id;
  for (const section of document.querySelectorAll('main > .view')) {
    section.hidden = section.id !== id;
  }
  for (const item of document.querySelectorAll('.navigation [data-view]')) {
    if (item.dataset.view === id) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  if (id === 'saved-view') renderSavedPrograms();
  const heading = document.querySelector('#' + id + ' h1');
  window.scrollTo(0, 0);
  heading.focus({ preventScroll: true });
}

function renderInterest(name, index) {
  const fieldset = element('fieldset', '', 'interest');
  const legend = element('legend', name, 'visually-hidden');
  const content = element('div', '', 'interest-content');
  const copy = element('div');
  const title = element('span', name, 'interest-name');
  title.setAttribute('aria-hidden', 'true');
  const hint = element('span', interestDescriptions[index], 'interest-hint');
  hint.id = 'interest-help-' + index;
  fieldset.setAttribute('aria-describedby', 'rating-scale ' + hint.id);
  copy.append(title, hint);
  const scale = element('div', '', 'scale');

  for (const [value, description] of scaleDescriptions.entries()) {
    const choice = element('div', '', 'choice');
    const radio = element('input');
    const label = element('label', String(value));
    radio.id = 'interest-' + index + '-' + value;
    radio.type = 'radio';
    radio.name = 'interest-' + index;
    radio.value = String(value);
    radio.checked = value === 0;
    radio.setAttribute('aria-label', value + ' — ' + description);
    label.htmlFor = radio.id;
    choice.append(radio, label);
    scale.append(choice);
  }

  content.append(copy, scale);
  fieldset.append(legend, content);
  return fieldset;
}

function renderCatalog() {
  const catalog = document.querySelector('#catalog-list');
  for (const program of programs) {
    const item = element('li');
    item.append(element('strong', program.name), element('span', program.summary));
    catalog.append(item);
  }
}

function resultFor(id) {
  return ranked.find((entry) => entry.program.id === id);
}

function showRating(entry) {
  return format.format(entry.match);
}

function factors(entry) {
  const list = element('ul', '', 'factors-list');
  const total = entry.contributions.reduce((sum, contribution) => sum + contribution, 0);
  for (const [index, label] of interestLabels.entries()) {
    const row = element('li');
    const share = entry.contributions[index] / total;
    const title = element('div', '', 'factor-label');
    title.append(element('span', label), element('span', format.format(share)));
    const track = element('div', '', 'track');
    track.setAttribute('aria-hidden', 'true');
    const fill = element('span');
    fill.style.width = share * 100 + '%';
    track.append(fill);
    row.append(title, track);
    list.append(row);
  }
  return list;
}

function renderFeatured(entry) {
  const copy = element('div');
  const heading = element('h2', entry.name);
  const score = element('strong', showRating(entry), 'featured-score');
  copy.append(
    element('p', 'Наибольшее совпадение', 'lead'),
    heading,
    score,
    element('p', entry.program.summary, 'description'),
    button('Посмотреть карточку', () => openDetails(entry.program)),
  );

  const explanation = element('section', '', 'factors');
  explanation.append(element('h3', 'Вклад интересов'), factors(entry));
  document.querySelector('#featured').replaceChildren(copy, explanation);
}

function renderProgramCard(program, entry, mode) {
  const item = element('li', '', 'surface rank-card');
  const copy = element('div', '', 'rank-copy');
  copy.append(element('h3', program.name), element('p', program.summary));
  if (entry) copy.append(element('strong', showRating(entry) + ' совпадения', 'rank-score'));

  const actions = element('div', '', 'actions');
  const open = button('Карточка', () => openDetails(program));
  open.setAttribute('aria-label', 'Открыть карточку «' + program.name + '»');
  actions.append(open);

  if (mode === 'ranking') {
    const choose = button('К сравнению', () => toggleComparison(program.id, choose));
    choose.dataset.compare = program.id;
    choose.setAttribute('aria-label', 'Выбрать для сравнения «' + program.name + '»');
    choose.setAttribute('aria-pressed', String(selected.has(program.id)));
    actions.append(choose);
  } else {
    const remove = button('Удалить', () => removeSavedProgram(program.id));
    remove.setAttribute('aria-label', 'Удалить из сохранённых «' + program.name + '»');
    actions.append(remove);
  }

  item.append(copy, actions);
  return item;
}

function renderRanking() {
  const threshold = Number(filter.value);
  const visible = ranked.filter((entry) => Math.round(entry.match * 1000) / 10 >= threshold);
  ranking.replaceChildren(...visible.map((entry) => renderProgramCard(entry.program, entry, 'ranking')));
  document.querySelector('#no-results').hidden = visible.length > 0;
  renderComparisonBar();
  return visible.length;
}

function renderComparisonBar() {
  const bar = document.querySelector('#comparison-bar');
  bar.hidden = selected.size === 0;
  document.querySelector('#start-comparison').disabled = selected.size !== 2;
  const names = [...selected].map((id) => programsById.get(id).name);
  document.querySelector('#selection-summary').textContent = names.join(' и ');
  for (const control of ranking.querySelectorAll('[data-compare]')) {
    const chosen = selected.has(control.dataset.compare);
    control.setAttribute('aria-pressed', String(chosen));
    control.textContent = chosen ? 'Выбрано' : 'К сравнению';
  }
}

function toggleComparison(id, control) {
  if (selected.has(id)) {
    selected.delete(id);
    announce('Направление снято со сравнения.');
  } else if (selected.size < 2) {
    selected.add(id);
    announce(selected.size === 2 ? 'Выбрано два направления.' : 'Выберите ещё одно направление.');
  } else {
    document.querySelector('#selection-summary').textContent = 'Для сравнения можно выбрать два направления. Снимите одно из выделений.';
    announce('Для сравнения уже выбраны два направления.');
    return;
  }
  renderComparisonBar();
  control.focus({ preventScroll: true });
}

function renderSavedPrograms() {
  savedList.replaceChildren(...[...saved].map((id) => renderProgramCard(programsById.get(id), resultFor(id), 'saved')));
  document.querySelector('#no-saved').hidden = saved.size > 0;
  savedCount.textContent = String(saved.size);
  savedCount.hidden = saved.size === 0;
  document.querySelector('#return-to-results').textContent = ranked.length ? 'К результатам' : 'Перейти к подбору';
}

function removeSavedProgram(id) {
  saved.delete(id);
  persistSavedPrograms();
  renderSavedPrograms();
  document.querySelector('#saved-heading').focus({ preventScroll: true });
  announce('Направление удалено из сохранённых.');
}

function showDialog(dialog) {
  const previous = document.activeElement;
  dialog.addEventListener('close', () => {
    if (activeView === 'saved-view') renderSavedPrograms();
    if (previous?.isConnected) previous.focus({ preventScroll: true });
    else document.querySelector('#' + activeView + ' h1').focus({ preventScroll: true });
  }, { once: true });
  dialog.showModal();
  dialog.querySelector('.dialog-close').focus({ preventScroll: true });
}

function openDetails(program) {
  const container = document.querySelector('#detail-content');
  const heading = element('h2', program.name);
  heading.id = 'detail-heading';
  const content = [heading, element('p', program.description, 'muted')];
  const entry = resultFor(program.id);

  if (entry) {
    const block = element('section', '', 'block');
    const scores = lastAnswers.join(', ');
    block.append(
      element('p', showRating(entry) + ' совпадения', 'detail-score'),
      element('h3', 'Что повлияло на оценку'),
      factors(entry),
      element('p', 'Оценки по четырём интересам — ' + scores + '. Доли показывают вклад каждого интереса в расчёт.', 'detail-note'),
    );
    content.push(block);
  }

  const study = element('section', '', 'block');
  const subjects = element('ul');
  subjects.append(...program.subjects.map((subject) => element('li', subject)));
  study.append(element('h3', 'Что обычно изучают'), subjects);

  const example = element('section', '', 'block');
  example.append(element('h3', 'Пример задачи'), element('p', program.example));

  const save = button(saveLabel(program.id), () => {
    if (saved.has(program.id)) saved.delete(program.id);
    else saved.add(program.id);
    const persisted = persistSavedPrograms();
    savedCount.textContent = String(saved.size);
    savedCount.hidden = saved.size === 0;
    save.textContent = saveLabel(program.id);
    save.setAttribute('aria-pressed', String(saved.has(program.id)));
    status.textContent = saved.has(program.id)
      ? (persisted ? 'Направление добавлено в сохранённое.' : 'Направление сохранено в этой вкладке.')
      : 'Направление удалено из сохранённого.';
  }, 'button button-main');
  save.setAttribute('aria-pressed', String(saved.has(program.id)));
  const status = element('p', '', 'detail-note');
  status.setAttribute('role', 'status');
  example.append(save, status);
  container.replaceChildren(...content, study, example);
  showDialog(details);
}

function saveLabel(id) {
  return saved.has(id) ? 'Убрать из сохранённых' : 'Сохранить направление';
}

function openComparison() {
  if (selected.size !== 2) return;
  const cards = ranked.filter((entry) => selected.has(entry.program.id)).map((entry) => {
    const { program } = entry;
    const card = element('section', '', 'compare-option');
    const subjects = element('ul');
    subjects.append(...program.subjects.map((subject) => element('li', subject)));
    const difference = element('div', '', 'block');
    difference.append(element('h3', 'Вклад интересов'), factors(entry));
    const tasks = element('div', '', 'block');
    tasks.append(element('h3', 'Пример задачи'), element('p', program.example));
    const study = element('div', '', 'block');
    study.append(element('h3', 'Что изучают'), subjects);
    card.append(element('h3', program.name), element('strong', showRating(entry), 'match'), difference, study, tasks);
    return card;
  });
  document.querySelector('#comparison-content').replaceChildren(...cards);
  showDialog(comparison);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const answers = Array.from(new FormData(form).values(), Number);
  const results = rankPrograms(answers);
  const error = document.querySelector('#questionnaire-error');

  if (!results.length) {
    error.hidden = false;
    error.focus();
    return;
  }

  error.hidden = true;
  ranked = results;
  lastAnswers = answers;
  selected.clear();
  filter.value = '0';
  renderFeatured(ranked[0]);
  renderRanking();
  document.querySelector('#results-navigation').hidden = false;
  selectView('results-view');
  announce('Подобрано ' + ranked.length + ' направления.');
});

interests.addEventListener('change', () => {
  document.querySelector('#questionnaire-error').hidden = true;
});

document.querySelector('#fill-example').addEventListener('click', () => {
  const values = [4, 2, 1, 1];
  for (const [index, value] of values.entries()) {
    document.querySelector('#interest-' + index + '-' + value).checked = true;
  }
  document.querySelector('#questionnaire-error').hidden = true;
  announce('Пример заполнен. Можно выполнить подбор.');
});

filter.addEventListener('change', () => {
  const count = renderRanking();
  announce(count ? 'Найдено направлений — ' + count + '.' : 'Совпадений нет.');
});

document.querySelector('#reset-filter').addEventListener('click', () => {
  filter.value = '0';
  renderRanking();
  filter.focus();
});

document.querySelector('#clear-comparison').addEventListener('click', () => {
  selected.clear();
  renderComparisonBar();
  filter.focus({ preventScroll: true });
  announce('Выбор для сравнения снят.');
});

document.querySelector('#start-comparison').addEventListener('click', openComparison);
document.querySelector('#return-to-results').addEventListener('click', () => {
  selectView(ranked.length ? 'results-view' : 'questionnaire-view');
});

for (const item of document.querySelectorAll('[data-view]')) {
  item.addEventListener('click', (event) => {
    event.preventDefault();
    selectView(item.dataset.view);
  });
}

for (const dialog of [details, comparison]) {
  dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
}

interests.append(...interestLabels.map(renderInterest));
renderCatalog();
renderSavedPrograms();
