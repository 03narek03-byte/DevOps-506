const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createServer } = require('./server');

async function start(t) {
  const server = createServer().listen(0, '127.0.0.1');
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
    tasks.push({ id: tasks.length + 1, title });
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
