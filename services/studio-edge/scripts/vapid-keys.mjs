// Generates a VAPID key pair for Growth Room push alerts.
// Usage: node services/studio-edge/scripts/vapid-keys.mjs
// Put VAPID_PUBLIC_KEY in wrangler.toml [vars] and VAPID_PRIVATE_JWK with `npx wrangler secret put VAPID_PRIVATE_JWK`.
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const raw = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey));
const jwk = await crypto.subtle.exportKey('jwk', privateKey);
const b64url = (b) => Buffer.from(b).toString('base64url');
console.log('VAPID_PUBLIC_KEY =', b64url(raw));
console.log('VAPID_PRIVATE_JWK =', JSON.stringify({ kty: jwk.kty, crv: jwk.crv, d: jwk.d, x: jwk.x, y: jwk.y }));
