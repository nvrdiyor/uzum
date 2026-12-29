import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelReport, pilotAccess } from './local-ai.js';

test('Ollama pilot is opt-in, checks the active owner, and rejects generated content outside the allowlist', async t => {
  const old = process.env.SAVDOIQ_LOCAL_AI;
  t.after(() => {
    if (old === undefined) delete process.env.SAVDOIQ_LOCAL_AI;
    else process.env.SAVDOIQ_LOCAL_AI = old;
  });
  delete process.env.SAVDOIQ_LOCAL_AI;
  assert.equal(pilotAccess('admin', 'owner', 'vip'), false);
  process.env.SAVDOIQ_LOCAL_AI = 'pilot';
  assert.equal(pilotAccess('admin', 'manager', 'vip'), false);
  assert.equal(pilotAccess('user', 'owner', 'vip'), false);
  assert.equal(pilotAccess('admin', 'owner', 'expired'), false);
  assert.equal(pilotAccess('admin', 'owner', 'vip'), true);
  let seen = '';
  const handler = t.mock.method(globalThis, 'fetch', async (url: string) => {
    seen = url;
    return Response.json({ message: { content: '"unexpected"' } });
  });
  assert.equal(await modelReport({ question: 'Summarize my sales' }), null);
  assert.equal(seen, 'http://127.0.0.1:11434/api/chat');
  assert.equal(await modelReport({ question: 'Try again' }), null);
  assert.equal(handler.mock.callCount(), 1);
});
