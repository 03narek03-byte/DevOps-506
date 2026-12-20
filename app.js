const $ = selector => document.querySelector(selector);
const filters = [...document.querySelectorAll('nav button')];
const colors = { Личное: 'pink', Учёба: 'purple', Работа: 'blue' };
let tasks = [], filter = 0, pending = null;
const date = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
$('time').textContent = date.format(new Date());
function theme(light) {
  document.body.classList.toggle('light', light);
  $('#theme').setAttribute('aria-pressed', light);
}
theme(localStorage.theme === 'light');
$('#theme').onclick = () => {
  const light = !document.body.classList.contains('light');
  theme(light);
  localStorage.theme = light ? 'light' : 'dark';
};
$('select').onchange = () => $('label').className = colors[$('select').value];
$('select').onchange();

function render() {
  const done = tasks.filter(task => task.done).length;
  const total = tasks.length;
  const percent = total ? Math.round(100 * done / total) : 0;
  $('#summary').textContent = 'Выполнено ' + done + ' из ' + total;
  $('#percent').textContent = $('#progress').style.width = percent + '%';
  filters.forEach((button, i) => {
    button.setAttribute('aria-pressed', filter === i);
    button.querySelector('small').textContent = [total, total - done, done][i];
  });
  const list = $('ul');
  list.replaceChildren();
  const shown = tasks.filter(t => !filter || t.done === (filter === 2))
    .sort((a,b) => Number(a.done) - Number(b.done));
  for (const task of shown) {
    const row = $('template').content.firstElementChild.cloneNode(true);
    row.classList.toggle('done', task.done);
    row.querySelector('.title').textContent = task.title;
    const tag = row.querySelector('.tag');
    tag.textContent = task.category;
    tag.classList.add(colors[task.category]);
    const check = row.querySelector('.check');
    check.setAttribute('aria-pressed', task.done);
    check.setAttribute('aria-label', (task.done ? 'Вернуть в работу ' : 'Завершить ') + task.title);
    check.onclick = () => request('PATCH', '/' + task.id, { done: !task.done });
    row.querySelector('.title').onclick = check.onclick;
    const remove = row.querySelector('.remove');
    remove.setAttribute('aria-label', 'Удалить ' + task.title);
    remove.onclick = () => {
      pending = task.id;
      $('dialog p').textContent = task.title;
      $('dialog').showModal();
    };
    list.append(row);
  }
  if (!shown.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = ['Добавьте первую задачу выше', 'Активных задач нет', 'Здесь появятся выполненные задачи'][filter];
    list.append(empty);
  }
}
filters.forEach((button, i) => button.onclick = () => { filter = i; render(); });
$('#cancel').onclick = () => $('dialog').close();
$('#confirm').onclick = () => { $('dialog').close(); request('DELETE', '/' + pending); };
$('form').onsubmit = event => {
  event.preventDefault();
  const title = $('input').value.trim();
  if (title) request('POST', '', { title, category: $('select').value });
  else { $('input').value = ''; $('input').reportValidity(); }
};
let busy = false;
async function request(method = 'GET', suffix = '', data) {
  if (busy) return;
  busy = true;
  $('input').disabled = true;
  try {
    const response = await fetch('/tasks' + suffix, {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    });
    if (!response.ok) throw Error();
    const result = await response.json();
    if (method === 'GET') tasks = result;
    if (method === 'POST') {
      tasks.push(result);
      $('input').value = '';
      if (filter === 2) filter = 0;
    }
    if (method === 'PATCH') tasks = tasks.map(t => t.id === result.id ? result : t);
    if (method === 'DELETE') tasks = tasks.filter(t => t.id !== result.id);
    $('#error').hidden = true;
    $('#status').textContent = 'Сервер онлайн';
    $('#status').className = 'online';
    render();
  } catch {
    $('#status').textContent = 'Ошибка';
    $('#status').className = '';
    $('#error').hidden = false;
    $('#error').textContent = 'Запрос не выполнен. Проверьте сервер и обновите страницу.';
  } finally {
    busy = false;
    $('input').disabled = false;
    if (method === 'POST') $('input').focus();
  }
}
request();
