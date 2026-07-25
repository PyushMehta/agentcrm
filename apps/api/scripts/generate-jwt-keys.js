#!/usr/bin/env node
// Generates a fresh RS256 key pair for JWT signing and prints them in the
// single-line, \n-escaped format apps/api/.env expects — see
// docs/AUTHENTICATION.md §4 for why RS256 was chosen over HS256.
//
// Usage: node scripts/generate-jwt-keys.js
// Paste the two printed lines into apps/api/.env (never commit real keys).

const { generateKeyPairSync } = require('crypto');

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const toEnvLine = (name, pem) =>
  `${name}="${pem.trim().split('\n').join('\\n')}"`;

console.log(toEnvLine('JWT_PRIVATE_KEY', privateKey));
console.log(toEnvLine('JWT_PUBLIC_KEY', publicKey));
