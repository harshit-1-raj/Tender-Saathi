import assert from 'node:assert/strict';
import test from 'node:test';
import supertest from 'supertest';
import { createApp } from '../src/app.js';

test('allows configured and matching loopback frontend origins only', async () => {
  const previousClientUrl = process.env.CLIENT_URL;
  process.env.CLIENT_URL = 'http://localhost:5173';

  try {
    const request = supertest(createApp());
    const localOrigin = await request
      .options('/api/auth/login')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST');
    const loopbackOrigin = await request
      .options('/api/auth/login')
      .set('Origin', 'http://127.0.0.1:5173')
      .set('Access-Control-Request-Method', 'POST');
    const untrustedOrigin = await request
      .options('/api/auth/login')
      .set('Origin', 'https://example.invalid')
      .set('Access-Control-Request-Method', 'POST');

    assert.equal(localOrigin.headers['access-control-allow-origin'], 'http://localhost:5173');
    assert.equal(loopbackOrigin.headers['access-control-allow-origin'], 'http://127.0.0.1:5173');
    assert.equal(loopbackOrigin.headers['access-control-allow-credentials'], 'true');
    assert.equal(untrustedOrigin.headers['access-control-allow-origin'], undefined);
  } finally {
    if (previousClientUrl === undefined) {
      delete process.env.CLIENT_URL;
    } else {
      process.env.CLIENT_URL = previousClientUrl;
    }
  }
});
