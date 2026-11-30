import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PortalAuthError, PortalConnectionError, PortalWriteError, createPortalSupply, findPortalSlot,
  getPortalShopIds, loginPortal, refreshPortal, type PortalTokens,
} from './portal.js';

const now = Date.parse('2026-11-30T12:00:00Z');
const tokens: PortalTokens = { accessToken: 'test-access', refreshToken: 'test-refresh', expiresAt: '2026-12-01T12:00:00Z' };
const items = [{ uzumSkuId: '123', quantity: 10, purchasePrice: 12000 }];
const slot = { timeFrom: Date.parse('2026-12-04T04:00:00Z'), stockId: 34 };

async function mockFetch(fetcher: typeof fetch, run: () => Promise<void>) {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  globalThis.fetch = fetcher;
  Date.now = () => now;
  try { await run(); } finally { globalThis.fetch = originalFetch; Date.now = originalNow; }
}

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

test('portal login and refresh encode credentials and expiry without reusing a password', async () => {
  let calls = 0;
  await mockFetch(async (url, init) => {
    assert.equal(String(url), 'https://api-seller.uzum.uz/api/oauth/token');
    const headers = new Headers(init?.headers);
    assert.equal(headers.get('authorization'), `Basic ${Buffer.from('b2b-front:clientSecret').toString('base64')}`);
    const body = new URLSearchParams(String(init?.body));
    calls += 1;
    if (calls === 1) {
      assert.equal(body.get('username'), 'seller@example.test');
      assert.equal(body.get('password'), 'p&ss=word +');
      assert.equal(body.get('grant_type'), 'password');
      return json({ access_token: 'new-access', refresh_token: 'new-refresh', expires_in: 3600 });
    }
    assert.equal(body.get('grant_type'), 'refresh_token');
    assert.equal(body.get('refresh_token'), 'new-refresh');
    assert.equal(body.has('password'), false);
    return json({ access_token: 'refreshed-access', expires_in: 1800 });
  }, async () => {
    const logged = await loginPortal('seller@example.test', 'p&ss=word +');
    assert.equal(logged.expiresAt, '2026-11-30T13:00:00.000Z');
    const refreshed = await refreshPortal(logged);
    assert.equal(refreshed.refreshToken, 'new-refresh');
    assert.equal(refreshed.expiresAt, '2026-11-30T12:30:00.000Z');
  });
  assert.equal(calls, 2);
});

test('portal shop ownership uses the authenticated internal shop list', async () => {
  await mockFetch(async (url, init) => {
    assert.equal(String(url), 'https://api-seller.uzum.uz/api/seller/shop/');
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer test-access');
    return json([{ id: 130436 }, { id: '140878' }]);
  }, async () => assert.deepEqual(await getPortalShopIds(tokens), ['130436', '140878']));
});

test('portal login normalizes a formatted phone like the seller website', async () => {
  await mockFetch(async (_url, init) => {
    const body = new URLSearchParams(String(init?.body));
    assert.equal(body.get('username'), '998901234567');
    return json({ access_token: 'new-access', refresh_token: 'new-refresh', expires_in: 3600 });
  }, async () => { await loginPortal('+998 (90) 123-45-67', 'test-password'); });
});

test('portal distinguishes a browser challenge, a permission refusal and sign-in throttling', async () => {
  for (const status of [200, 403, 503]) {
    await mockFetch(async () => new Response('<html>private upstream details</html>', {
      status, headers: { 'content-type': 'text/html', 'cf-mitigated': 'challenge' },
    }), async () => assert.rejects(loginPortal('seller@example.test', 'test-password'), {
      name: 'PortalConnectionError', code: 'portal_browser_verification',
    }));
  }
  await mockFetch(async () => new Response('Forbidden', { status: 403, headers: { 'content-type': 'text/html' } }), async () =>
    assert.rejects(loginPortal('seller@example.test', 'test-password'), { code: 'portal_access_denied' }));
  await mockFetch(async () => json({}, 429), async () =>
    assert.rejects(loginPortal('seller@example.test', 'test-password'), { code: 'portal_rate_limited' }));
});

test('only a rejected password grant gets a credential error', async () => {
  await mockFetch(async () => json({ error: 'invalid_grant' }, 400), async () => {
    await assert.rejects(loginPortal('seller@example.test', 'test-password'), { code: 'portal_credentials_rejected' });
    await assert.rejects(refreshPortal(tokens), { code: 'portal_session_rejected' });
  });
  for (const response of [json({ error: 'invalid_client' }, 401), json({ error: 'invalid_request' }, 400), json({ expires_in: 30 })]) {
    await mockFetch(async () => response, async () => assert.rejects(loginPortal('seller@example.test', 'test-password'),
      (error: unknown) => error instanceof Error && !(error instanceof PortalAuthError) && !(error instanceof PortalConnectionError)));
  }
});

test('new supply availability chooses the earliest slot inside inclusive Tashkent dates', async () => {
  let calls = 0;
  const first = Date.parse('2026-12-03T19:00:00Z');
  const last = Date.parse('2026-12-20T18:59:59Z');
  await mockFetch(async (url, init) => {
    calls += 1;
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    if (calls === 1) {
      assert.ok(String(url).endsWith('/v2/invoice/sku/stocks'));
      assert.deepEqual(body, { skuList: [{ skuId: 123 }] });
      return json({ payload: { stocks: [{ id: 34, poolSource: 'FULLFILMENT' }, { id: 99, poolSource: 'OTHER' }] } });
    }
    assert.ok(String(url).endsWith('/v2/invoice/time-slot'));
    assert.equal(body.poolSource, 'FULLFILMENT');
    assert.equal(body.timeFrom, first);
    assert.equal(body.timeTo, Date.parse('2026-12-20T19:00:00Z') - 1);
    assert.deepEqual(body.skuList, [{ skuId: 123, quantityToStock: 10, purchasePrice: 12000 }]);
    return json({ payload: { timeSlots: [
      { timeFrom: last }, { timeFrom: first - 1 }, { timeFrom: first },
      { timeFrom: Date.parse('2026-12-20T19:00:00Z') },
    ] } });
  }, async () => assert.deepEqual(await findPortalSlot(tokens, '130436', items, '2026-12-04', '2026-12-20'), { timeFrom: first, stockId: 34 }));
  assert.equal(calls, 2);
});

test('past slots and a closed calendar produce no booking', async () => {
  let calls = 0;
  await mockFetch(async () => {
    calls += 1;
    return calls === 1
      ? json({ payload: { stocks: [{ id: 34, poolSource: 'FULLFILMENT' }] } })
      : json({ payload: { timeSlots: [{ timeFrom: now }, { timeFrom: now - 1 }] } });
  }, async () => assert.equal(await findPortalSlot(tokens, '130436', items, '2026-11-30', '2026-12-20'), null));
  assert.equal(calls, 2);
});

test('ambiguous warehouses and invalid dates cannot silently create a supply', async () => {
  let calls = 0;
  await mockFetch(async () => {
    calls += 1;
    return json({ payload: { stocks: [{ id: 34, poolSource: 'FULLFILMENT' }, { id: 35, poolSource: 'FULLFILMENT' }] } });
  }, async () => {
    await assert.rejects(findPortalSlot(tokens, '130436', items, '2026-12-04', '2026-12-20'), /omborini aniq tanlash/);
    await assert.rejects(findPortalSlot(tokens, '130436', items, '2026-02-30', '2026-12-20'), /sanasi noto‘g‘ri/);
    await assert.rejects(createPortalSupply(tokens, '130436', [{ ...items[0], uzumSkuId: '9007199254740993' }], slot), (error: unknown) => error instanceof PortalWriteError && !error.uncertain);
  });
  assert.equal(calls, 1);
});

test('creating a supply sends one request and normalizes its invoice barcode', async () => {
  let calls = 0;
  await mockFetch(async (url, init) => {
    calls += 1;
    assert.ok(String(url).endsWith('/seller/shop/130436/v2/invoice/create'));
    assert.deepEqual(JSON.parse(String(init?.body)), {
      skuList: [{ skuId: 123, quantityToStock: 10, purchasePrice: 12000 }], ...slot,
    });
    return json({ id: 4237689, invoiceNumber: 1100042376893 });
  }, async () => assert.deepEqual(await createPortalSupply(tokens, '130436', items, slot), { invoiceId: '4237689', invoiceCode: '110004237689' }));
  assert.equal(calls, 1);
});

test('create failures distinguish uncertain writes and definitive rejection without retries', async () => {
  for (const status of [400, 429, 500, 503]) {
    let calls = 0;
    await mockFetch(async () => {
      calls += 1;
      return json({ message: 'private-response-data' }, status);
    }, async () => assert.rejects(createPortalSupply(tokens, '130436', items, slot), (error: unknown) =>
      error instanceof PortalWriteError && error.uncertain === (status >= 500) && !error.message.includes('private-response-data'),
    ));
    assert.equal(calls, 1);
  }
  await mockFetch(async () => { throw new Error('private-token'); }, async () =>
    assert.rejects(createPortalSupply(tokens, '130436', items, slot), (error: unknown) =>
      error instanceof PortalWriteError && error.uncertain && !error.message.includes('private-token'),
    ));
  await mockFetch(async () => json({ success: true }), async () =>
    assert.rejects(createPortalSupply(tokens, '130436', items, slot), (error: unknown) => error instanceof PortalWriteError && error.uncertain));
});

test('expired authentication is explicit and never marked as an uncertain booking', async () => {
  await mockFetch(async () => json({}, 401), async () =>
    assert.rejects(createPortalSupply(tokens, '130436', items, slot), (error: unknown) => error instanceof PortalAuthError && !error.uncertain));
});
