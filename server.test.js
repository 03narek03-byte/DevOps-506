const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createServer } = require('./server');

async function start(t, file) {
  const server = createServer(file).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return (path, options) => fetch('http://127.0.0.1:' + server.address().port + path, options);
}

test('Health check', async t => {
  const request = await start(t);
  const res = await request('/health');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('Create and list tasks', async t => {
  const request = await start(t);
  assert.deepEqual(await (await request('/tasks')).json(), []);
  const tasks = [];
  for (const title of ['Сдать работу', 'Проверить CI']) {
    const res = await request('/tasks', { method: 'POST', body: JSON.stringify({ title }) });
    assert.equal(res.status, 201);
    tasks.push({ id: tasks.length + 1, title, category: 'Личное', done: false });
    assert.deepEqual(await res.json(), tasks.at(-1));
  }
  assert.deepEqual(await (await request('/tasks')).json(), tasks);
});

for (const [body, status] of [['{', 400], ['{}', 422], ['{"title":"  "}', 422],
  [JSON.stringify({ title: 'x'.repeat(121) }), 422], ['x'.repeat(8193), 413]]) {
  test('Reject invalid input, length ' + body.length, async t => {
    const request = await start(t);
    const res = await request('/tasks', { method: 'POST', body });
    assert.equal(res.status, status);
    assert.deepEqual(await (await request('/tasks')).json(), []);
  });
}

test('Unknown route and unsupported method', async t => {
  const request = await start(t);
  assert.equal((await request('/missing')).status, 404);
  assert.equal((await request('/tasks', { method: 'DELETE' })).status, 405);
});

test('Serve dashboard and assets', async t => {
  const request = await start(t);
  for (const [url, pattern] of [['/', /Мои задачи/], ['/app.js', /request\(/],
    ['/style.css', /\.hero/], ['/mountains.svg', /<svg/]]) {
    const response = await request(url);
    assert.equal(response.status, 200);
    assert.match(await response.text(), pattern);
  }
  assert.equal((await request('/tasks.json')).status, 404);
});

test('Persist completion and deletion across server instances', async t => {
  const fs = require('node:fs');
  const file = 'test-' + require('node:crypto').randomUUID() + '.json';
  t.after(() => fs.rmSync(file, { force: true }));
  const request = await start(t, file);
  const options = { method: 'POST', body: JSON.stringify({ title: 'Отчёт', category: 'Учёба' }) };
  await request('/tasks', options);
  const patch = await request('/tasks/1', { method: 'PATCH', body: '{"done":true}' });
  assert.equal(patch.status, 200);
  const restored = await start(t, file);
  assert.deepEqual(await (await restored('/tasks')).json(),
    [{ title: 'Отчёт', category: 'Учёба', done: true, id: 1 }]);
  assert.equal((await restored('/tasks/1', { method: 'DELETE' })).status, 200);
  const final = await start(t, file);
  assert.deepEqual(await (await final('/tasks')).json(), []);
  assert.equal((await (await final('/tasks', options)).json()).id, 2);
});
