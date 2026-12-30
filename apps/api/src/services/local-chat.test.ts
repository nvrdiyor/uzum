import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adviceMessages, chatReply, chatRequest } from './local-ai.js';

const input = {
  language: 'uz' as const, question: 'Bu ko‘p emasmi?', facts: '30 kunda 4 dona sotilgan',
  history: [{ question: '25 dona olsamchi?', answer: 'Barchasi sotilsa, foyda bo‘ladi.' }],
};

test('Follow-ups use natural language generation, handle split UTF-8 and ignore invented amounts', async t => {
  const encoder = new TextEncoder();
  const content = ['Sotuv sur’ati past.', ' Avval kichik partiya oling.', ' 999999 so‘m foyda.'];
  const data = encoder.encode(content.map(text => JSON.stringify({ message: { content: text } })).join('\n') + '\n{"done":true}');
  let request: any;
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, 'http://127.0.0.1:11434/api/chat');
    request = JSON.parse(String(options.body));
    return new Response(new ReadableStream({
      start(c) { for (const byte of data) c.enqueue(new Uint8Array([byte])); c.close(); },
    }));
  });
  const result: string[] = [];
  const signal = new AbortController().signal;
  assert.equal(await chatReply(input, s => result.push(s), signal), true);
  assert.equal(request.format, undefined);
  assert.equal(request.stream, true);
  assert.deepEqual(request.messages.map((m: {role: string}) => m.role), ['system', 'user', 'assistant', 'user']);
  assert.equal(request.messages[2].content, input.history[0].answer);
  assert.equal(request.messages[3].content, input.facts + '\n\n' + input.question);
  assert.deepEqual(result, content.slice(0, 2));
  assert.equal(await chatReply({ ...input, facts: 'token abc' }, () => {}, signal), false);
  assert.equal(mock.mock.callCount(), 1);
});

test('The translator gets English output instructions without an Uzbek assistant example', () => {
  const followUp = { ...input, question: 'Reklamasiz tezroq sotish uchun nima qilay?', facts: '' };
  const messages = adviceMessages(followUp);
  assert.deepEqual(messages.map(m => m.role), ['system', 'user']);
  assert.match(messages[0].content, /English/);
  assert.equal(messages[1].content, 'Previous: 25 dona olsamchi?\nBarchasi sotilsa, foyda bo‘ladi.\nQuestion: ' +
    followUp.question + '\nAnswer in English.');
  const projected = adviceMessages({ ...input, projection: true })[1].content;
  assert.ok(projected.includes(input.facts) && projected.includes(input.question));
  assert.match(projected, /risk of unsold goods/);
  assert.doesNotMatch(projected, /Previous:/);
});

test('Projected stock advice cannot restate a made-up or guaranteed profit', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({
    message: { content: 'This gives an exact profit. Bu aniq foyda keltiradi. Avval talabni tekshiring.' }, done: true,
  }));
  const result: string[] = [];
  const signal = new AbortController().signal;
  const request = { ...input, projection: true };
  assert.equal(await chatReply(request, text => result.push(text), signal), true);
  assert.deepEqual(result, ['Avval talabni tekshiring.']);
  mock.mock.mockImplementation(async () => Response.json({ message: { content: 'Sotilishi kafolatlangan.' }, done: true }));
  assert.equal(await chatReply(request, text => result.push(text), signal), false);
  assert.equal(result.length, 1);
});

test('Disconnected, broken and unsupported numeric replies never become a successful answer', async t => {
  assert.equal(chatRequest.safeParse({ ...input, companyId: 'other' }).success, false);
  assert.equal(chatRequest.safeParse({ ...input, history: Array(3).fill(input.history[0]) }).success, false);
  const mock = t.mock.method(globalThis, 'fetch', async (_url: string, _init: RequestInit) => new Response('{"message":{"content":"999 999 so‘m."},"done":true}\n'));
  const signal = new AbortController().signal;
  const output: string[] = [];
  assert.equal(await chatReply(input, v => output.push(v), signal), false);
  mock.mock.mockImplementation(async () => new Response('invalid'));
  assert.equal(await chatReply(input, v => output.push(v), signal), false);
  mock.mock.mockImplementation(async (_url: string, init: RequestInit) => new Promise<Response>((_, reject) => {
    init.signal!.addEventListener('abort', () => reject(new Error('cancelled')));
  }));
  const abort = new AbortController();
  const active = chatReply(input, v => output.push(v), abort.signal);
  assert.equal(await chatReply(input, () => {}, signal), false);
  abort.abort();
  assert.equal(await active, false);
  mock.mock.mockImplementation(async () => new Response('{"message":{"content":"Yana so‘rang."},"done":true}'));
  assert.equal(await chatReply(input, v => output.push(v), signal), true);
  assert.deepEqual(output, ['Yana so‘rang.']);
});
