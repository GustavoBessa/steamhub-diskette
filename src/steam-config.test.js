'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSteamConfig } = require('./steam-config');

test('saves protected credentials, reloads them and exposes only metadata', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-config-test-'));
  t.after(() => {
    assert.equal(path.dirname(folder), path.resolve(os.tmpdir()));
    assert.ok(path.basename(folder).startsWith('hub-config-test-'));
    fs.rmSync(folder, { recursive: true, force: true });
  });
  const filename = path.join(folder, 'steam-config.json');
  // Test double: verifies use of the encryption API, not Windows encryption itself.
  const encryption = {
    isEncryptionAvailable: () => true,
    encryptString: value => Buffer.from('protected:' + value),
    decryptString: value => value.toString().slice('protected:'.length)
  };
  const input = { steamId: '76561198000000000', apiKey: 'abcdef0123456789'.repeat(2) };
  const store = createSteamConfig(filename, encryption);
  assert.deepEqual(store.metadata(), { steamId: '', hasApiKey: false });
  store.save(input);
  assert.ok(!fs.readFileSync(filename, 'utf8').includes(input.apiKey));
  assert.deepEqual(store.metadata(), { steamId: input.steamId, hasApiKey: true });
  assert.deepEqual(createSteamConfig(filename, encryption).resolve({ steamId: input.steamId }), input);
  assert.throws(() => store.resolve({ steamId: '76561198000000001' }), /esta conta/);
  const before = fs.readFileSync(filename, 'utf8');
  assert.throws(() => store.save({ ...input, apiKey: 'invalid' }), /válida/);
  assert.equal(fs.readFileSync(filename, 'utf8'), before);
  const unavailable = createSteamConfig(filename, { ...encryption, isEncryptionAvailable: () => false });
  assert.throws(() => unavailable.save(input), /não foi salva/);
  assert.equal(fs.readFileSync(filename, 'utf8'), before);
  const plaintextBackend = createSteamConfig(filename, { ...encryption, getSelectedStorageBackend: () => 'basic_text' });
  assert.throws(() => plaintextBackend.save(input), /não foi salva/);
  fs.writeFileSync(filename, '{broken');
  assert.throws(() => store.metadata(), /ler steam-config/);
  store.save(input);
  assert.deepEqual(store.resolve({ steamId: input.steamId }), input);
});
