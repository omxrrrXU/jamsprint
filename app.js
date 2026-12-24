const STORAGE_KEY = 'jamsprint.board.v1';
const STATUS = [
  { id: 'todo', label: 'Next up', empty: 'A small next step goes here.' },
  { id: 'doing', label: 'In progress', empty: 'Keep work in progress focused.' },
  { id: 'done', label: 'Shipped', empty: 'Tiny wins count. Move finished tasks here.' },
];

const board = document.querySelector('#board');
const form = document.querySelector('#task-form');
const titleInput = document.querySelector('#task-title');
const kindInput = document.querySelector('#task-kind');
const ownerInput = document.querySelector('#task-owner');
const searchInput = document.querySelector('#search-input');
const message = document.querySelector('#status-message');
const deadlineInput = document.querySelector('#deadline-input');
const countdown = document.querySelector('#countdown');
let messageTimer;
let state = loadState();

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    const tasks = Array.isArray(saved.tasks) ? saved.tasks.filter(isTask) : [];
    return { tasks, deadline: typeof saved.deadline === 'string' ? saved.deadline : '' };
  } catch {
    return { tasks: [], deadline: '' };
  }
}

function isTask(task) {
  return task && typeof task.id === 'string' && typeof task.title === 'string'
    && typeof task.owner === 'string' && typeof task.kind === 'string'
    && STATUS.some(status => status.id === task.status);
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function announce(text) {
  message.textContent = text;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { message.textContent = ''; }, 3500);
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function render() {
  const query = searchInput.value.trim().toLocaleLowerCase();
  board.replaceChildren();

  for (const columnInfo of STATUS) {
    const column = makeElement('section', 'column');
    column.dataset.status = columnInfo.id;
    column.setAttribute('aria-label', columnInfo.label);

    const tasks = state.tasks.filter(task => task.status === columnInfo.id && matchesQuery(task, query));
    const heading = makeElement('h3', 'column-heading');
    const title = makeElement('span', 'column-title');
    title.append(makeElement('span', 'column-dot'), document.createTextNode(columnInfo.label));
    heading.append(title, makeElement('span', 'count-badge', String(tasks.length)));

    const list = makeElement('div', 'task-list');
    if (tasks.length === 0) {
      list.append(makeElement('p', 'empty-state', query ? 'No matching tasks in this column.' : columnInfo.empty));
    } else {
      for (const task of tasks) list.append(renderTask(task));
    }
    column.append(heading, list);
    board.append(column);
  }
}

function matchesQuery(task, query) {
  return !query || [task.title, task.owner, task.kind].some(value => value.toLocaleLowerCase().includes(query));
}

function renderTask(task) {
  const card = makeElement('article', 'task-card');
  const title = makeElement('h4', 'task-card-title', task.title);
  const meta = makeElement('div', 'task-meta');
  meta.append(makeElement('span', 'task-kind', task.kind));
  if (task.owner) meta.append(makeElement('span', 'task-owner', task.owner));

  const controls = makeElement('div', 'task-controls');
  const select = document.createElement('select');
  select.setAttribute('aria-label', `Move ${task.title}`);
  for (const status of STATUS) {
    const option = document.createElement('option');
    option.value = status.id;
    option.textContent = status.id === task.status ? `Move: ${status.label}` : status.label;
    option.selected = status.id === task.status;
    select.append(option);
  }
  select.addEventListener('change', () => {
    task.status = select.value;
    saveState();
    render();
  });

  const remove = makeElement('button', 'delete-task', '×');
  remove.type = 'button';
  remove.setAttribute('aria-label', `Delete ${task.title}`);
  remove.title = 'Delete task';
  remove.addEventListener('click', () => {
    state.tasks = state.tasks.filter(item => item.id !== task.id);
    saveState();
    render();
    announce('Task deleted.');
  });

  controls.append(select, remove);
  card.append(title, meta, controls);
  return card;
}

function createId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function updateCountdown() {
  if (!state.deadline) {
    countdown.textContent = 'Choose a deadline to start the countdown.';
    return;
  }

  const difference = new Date(state.deadline).getTime() - Date.now();
  if (Number.isNaN(difference)) {
    countdown.textContent = 'That deadline could not be read.';
    return;
  }
  if (difference <= 0) {
    countdown.textContent = 'Time is up. Ship what you have!';
    return;
  }

  const minutes = Math.floor(difference / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remainingMinutes = minutes % 60;
  countdown.textContent = `${days}d ${hours}h ${remainingMinutes}m remaining`;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const title = titleInput.value.trim();
  if (!title) return;
  state.tasks.unshift({
    id: createId(),
    title,
    owner: ownerInput.value.trim(),
    kind: kindInput.value,
    status: 'todo',
  });
  saveState();
  form.reset();
  render();
  titleInput.focus();
  announce('Task added to Next up.');
});

searchInput.addEventListener('input', render);
deadlineInput.value = state.deadline ? toLocalInputValue(state.deadline) : '';
deadlineInput.addEventListener('change', () => {
  state.deadline = deadlineInput.value ? new Date(deadlineInput.value).toISOString() : '';
  saveState();
  updateCountdown();
});

document.querySelector('#clear-deadline').addEventListener('click', () => {
  state.deadline = '';
  deadlineInput.value = '';
  saveState();
  updateCountdown();
});

document.querySelector('#export-button').addEventListener('click', () => {
  const data = JSON.stringify({ format: 'jamsprint', version: 1, exportedAt: new Date().toISOString(), ...state }, null, 2);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `jamsprint-board-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  announce('Board exported as JSON.');
});

document.querySelector('#import-button').addEventListener('click', () => document.querySelector('#import-file').click());
document.querySelector('#import-file').addEventListener('change', async event => {
  const [file] = event.target.files || [];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (imported.format !== 'jamsprint' || imported.version !== 1 || !Array.isArray(imported.tasks)) {
      throw new Error('Choose a JamSprint JSON export.');
    }
    const tasks = imported.tasks.filter(isTask);
    if (tasks.length !== imported.tasks.length) throw new Error('The file has invalid task data.');
    state = { tasks, deadline: typeof imported.deadline === 'string' ? imported.deadline : '' };
    deadlineInput.value = state.deadline ? toLocalInputValue(state.deadline) : '';
    saveState();
    render();
    updateCountdown();
    announce(`Imported ${tasks.length} task${tasks.length === 1 ? '' : 's'}.`);
  } catch (error) {
    announce(error instanceof SyntaxError ? 'That file is not valid JSON.' : error.message);
  } finally {
    event.target.value = '';
  }
});

function toLocalInputValue(isoDate) {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

render();
updateCountdown();
setInterval(updateCountdown, 60000);

