const http = require('node:http');

function createServer() {
  const tasks = [];
  return http.createServer(async (req, res) => {
    function send(status, data) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    }

    const path = req.url.split('?')[0];
    if (path === '/' && req.method === 'GET') {
      return send(200, { service: 'Task API', routes: ['GET /health', 'GET /tasks', 'POST /tasks'] });
    }
    if (path === '/health' && req.method === 'GET') return send(200, { status: 'ok' });
    if (path !== '/tasks') return send(404, { error: 'Route not found' });
    if (req.method === 'GET') return send(200, tasks);
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return send(405, { error: 'Method not allowed' });
    }

    let body = '';
    req.setEncoding('utf8');
    try {
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 8192) return send(413, { error: 'Body too large' });
      }
      const title = JSON.parse(body)?.title;
      if (typeof title !== 'string' || !title.trim() || title.trim().length > 120) {
        return send(422, { error: 'Expected title of 1 to 120 characters' });
      }
      const task = { id: tasks.length + 1, title: title.trim() };
      tasks.push(task);
      send(201, task);
    } catch {
      send(400, { error: 'Invalid JSON' });
    }
  });
}

if (require.main === module) {
  createServer().listen(3000, '127.0.0.1', () => console.log('http://127.0.0.1:3000/'));
}
module.exports = { createServer };
