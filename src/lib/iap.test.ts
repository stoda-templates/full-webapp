import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { jwksKeyLookup, verifyIapAssertion, type KeyLookup } from './iap';

const config = {
  audience: '/projects/123/global/backendServices/456',
  issuer: 'https://cloud.google.com/iap',
};
const NOW = 1_800_000_000;

async function keyPair() {
  return crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
}

function segment(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

async function sign(
  privateKey: CryptoKey,
  claims: Record<string, unknown>,
  header: Record<string, unknown> = { alg: 'ES256', kid: 'k1' },
): Promise<string> {
  const input = `${segment(header)}.${segment(claims)}`;
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    new TextEncoder().encode(input),
  );
  return `${input}.${Buffer.from(signature).toString('base64url')}`;
}

const valid = {
  iss: config.issuer,
  aud: config.audience,
  iat: NOW - 10,
  exp: NOW + 590,
  email: 'viewer@example.com',
  sub: 'accounts.google.com:1',
};

describe('verifyIapAssertion', async () => {
  const { privateKey, publicKey } = await keyPair();
  const other = await keyPair();
  const lookup: KeyLookup = async (kid) => (kid === 'k1' ? publicKey : null);

  it('returns the email of a valid assertion', async () => {
    assert.equal(await verifyIapAssertion(await sign(privateKey, valid), config, lookup, NOW), 'viewer@example.com');
  });

  it('accepts exp and iat within 30 seconds of skew', async () => {
    const token = await sign(privateKey, { ...valid, exp: NOW - 29, iat: NOW + 29 });
    assert.equal(await verifyIapAssertion(token, config, lookup, NOW), 'viewer@example.com');
  });

  const rejected: Array<[string, () => Promise<string>]> = [
    ['another backend service', () => sign(privateKey, { ...valid, aud: '/projects/123/global/backendServices/999' })],
    ['another issuer', () => sign(privateKey, { ...valid, iss: 'https://accounts.google.com' })],
    ['an expired assertion', () => sign(privateKey, { ...valid, exp: NOW - 31 })],
    ['an assertion issued in the future', () => sign(privateKey, { ...valid, iat: NOW + 31 })],
    ['no email', () => sign(privateKey, { ...valid, email: undefined })],
    ['an unknown key id', () => sign(privateKey, valid, { alg: 'ES256', kid: 'unknown' })],
    ['a signature from another key', () => sign(other.privateKey, valid)],
    ['alg none', async () => `${segment({ alg: 'none', kid: 'k1' })}.${segment(valid)}.`],
    ['a tampered payload', async () => {
      const [h, , s] = (await sign(privateKey, valid)).split('.');
      return `${h}.${segment({ ...valid, email: 'someone-else@example.com' })}.${s}`;
    }],
    ['a malformed token', async () => 'not-a-jwt'],
    ['a token that is not JSON', async () => 'e30.bm90LWpzb24.c2ln'],
  ];
  for (const [label, token] of rejected) {
    it(`rejects ${label}`, async () => {
      assert.equal(await verifyIapAssertion(await token(), config, lookup, NOW), null);
    });
  }
});

describe('jwksKeyLookup', async () => {
  const { publicKey } = await keyPair();
  const jwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1' };

  it('fetches the key set once and serves known keys from cache', async () => {
    let fetches = 0;
    const lookup = jwksKeyLookup('https://keys', async () => (fetches++, { keys: [jwk] }));
    assert.ok(await lookup('k1'));
    assert.ok(await lookup('k1'));
    assert.equal(fetches, 1);
  });

  it('spaces refetches for unknown kids and after failures', async () => {
    let fetches = 0;
    const lookup = jwksKeyLookup('https://keys', async () => {
      fetches++;
      throw new Error('unreachable');
    });
    assert.equal(await lookup('k1'), null);
    assert.equal(await lookup('k2'), null);
    assert.equal(fetches, 1);
  });

  it('ignores keys that are not P-256', async () => {
    const lookup = jwksKeyLookup('https://keys', async () => ({ keys: [{ ...jwk, crv: 'P-384' }] }));
    assert.equal(await lookup('k1'), null);
  });
});
