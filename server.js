const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const categories = ['Личное', 'Учёба', 'Работа'];
const assets = {
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/mountains.svg': ['mountains.svg', 'image/svg+xml']
};

function createServer(file, initial = []) {
  let state = file && fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : { next: initial.length + 1, tasks: initial };
  function save(tasks, next = state.next) {
    const updated = { tasks, next };
    if (file) {
      fs.writeFileSync(file + '.tmp', JSON.stringify(updated));
      fs.renameSync(file + '.tmp', file);
    }
    state = updated;
  }
  return http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'");
    function send(status, data) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    }
    const route = req.url.split('?')[0];
    const method = req.method;
    try {
      if (method === 'GET' && Object.hasOwn(assets, route)) {
        const [name, type] = assets[route];
        const content = fs.readFileSync(path.join(__dirname, name));
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
        return res.end(content);
      }
      if (route === '/health' && method === 'GET') return send(200, { status: 'ok' });
      const match = route.match(/^\/tasks\/(\d+)$/);
      if (!match && route !== '/tasks') return send(404, { error: 'Route not found' });
      if (!match && method === 'GET') return send(200, state.tasks);
      if (!(match ? ['PATCH', 'DELETE'] : ['POST']).includes(method)) {
        res.setHeader('Allow', match ? 'PATCH, DELETE' : 'GET, POST');
        return send(405, { error: 'Method not allowed' });
      }
      if (req.headers?.origin && req.headers.origin !== 'http://' + req.headers.host)
        return send(403, { error: 'Invalid origin' });
      let data;
      if (method !== 'DELETE') {
        let body = '';
        req.setEncoding('utf8');
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 8192) return send(413, { error: 'Body too large' });
        }
        try { data = JSON.parse(body); }
        catch { return send(400, { error: 'Invalid JSON' }); }
      }
      if (match) {
        const task = state.tasks.find(item => item.id === Number(match[1]));
        if (!task) return send(404, { error: 'Task not found' });
        if (method === 'DELETE') {
          save(state.tasks.filter(item => item !== task));
          return send(200, task);
        }
        if (typeof data?.done !== 'boolean') return send(422, { error: 'Expected boolean' });
        const updated = { ...task, done: data.done };
        save(state.tasks.map(item => item === task ? updated : item));
        return send(200, updated);
      }
      if (typeof data?.title !== 'string' || !data.title.trim() || data.title.trim().length > 120 ||
          (data.category !== undefined && !categories.includes(data.category)))
        return send(422, { error: 'Invalid title or category' });
      const task = { id: state.next, title: data.title.trim(), category: data.category || categories[0], done: false };
      save([...state.tasks, task], state.next + 1);
      send(201, task);
    } catch (error) {
      console.error(error);
      send(500, { error: 'Cannot process request' });
    }
  });
}

if (require.main === module) {
  const examples = [
    ['Подготовить презентацию к защите', 'Учёба', false],
    ['Согласовать план на неделю', 'Работа', false],
    ['Сходить на тренировку', 'Личное', false],
    ['Настроить GitHub Actions', 'Учёба', true],
    ['Проверить работу сервера', 'Учёба', true]
  ].map(([title, category, done], i) => ({ id: i + 1, title, category, done }));
  createServer(path.join(__dirname, 'tasks.json'), examples)
    .listen(3000, '127.0.0.1', () => {
      const url = 'http://127.0.0.1:3000/';
      console.log(url, '  |  Ctrl+C to stop');
      if (process.argv.includes('--open') && process.platform === 'win32')
        require('node:child_process').spawn('explorer.exe', [url]);
    });
}
module.exports = { createServer };
