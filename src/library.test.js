'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createLibraryStore, normalizeGame } = require('./library-store');
const { fetchSteamLibrary } = require('./steam-library');
const credentials = { steamId: '76561198000000000', apiKey: 'a'.repeat(32) };

test('persists additions, preserves collections, and imports without duplicates', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-library-test-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const filename = path.join(folder, 'library.json');
  const defaults = path.join(__dirname, 'data.js');
  const store = createLibraryStore(filename, defaults);
  const initial = store.read();
  const result = store.add([{ appId: '9999999', name: 'Teste' }, { appId: initial.games[0].appId, name: 'Do not overwrite' }]);
  assert.equal(result.added, 1);
  assert.equal(result.skipped, 1);
  const reloaded = createLibraryStore(filename, defaults).read();
  assert.equal(reloaded.games.length, initial.games.length + 1);
  assert.equal(reloaded.games[0].name, initial.games[0].name);
  assert.ok(reloaded.collections.find(c => c.slug === 'todos').gameIds.includes('9999999'));
  assert.deepEqual(reloaded.collections.filter(c => c.slug !== 'todos'), initial.collections.filter(c => c.slug !== 'todos'));
  assert.equal(store.add([{ appId: '9999999', name: 'Teste' }]).added, 0);
  fs.writeFileSync(filename, '{broken');
  assert.throws(() => store.add([{ appId: '123', name: 'Test' }]), /Nenhum dado/);
  assert.equal(fs.readFileSync(filename, 'utf8'), '{broken');
});

test('validates manual entries and safe image URLs', () => {
  assert.throws(() => normalizeGame({ appId: '../1', name: 'Test' }));
  assert.throws(() => normalizeGame({ appId: '730', name: ' ' }));
  assert.throws(() => normalizeGame({ appId: '730', name: 'Test', image: 'file:///secret' }));
  assert.match(normalizeGame({ appId: '730', name: 'Test' }).image, /730\/header.jpg$/);
  assert.throws(() => normalizeGame({ appId: '730', name: 'Test', icon: 'file:///secret' }));
});

test('sync retrieves Steam icons and enriches existing games without replacing custom art', async t => {
  const hash = 'a'.repeat(40);
  const games = await fetchSteamLibrary(credentials, async () => ({ ok: true, json: async () => ({ response: {
    game_count: 1, games: [{ appid: 730, name: 'Steam name', img_icon_url: hash }]
  } }) }));
  assert.equal(games[0].icon, `https://media.steampowered.com/steamcommunity/public/images/apps/730/${hash}.jpg`);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-icons-test-'));
  t.after(() => {
    assert.equal(path.dirname(folder), path.resolve(os.tmpdir()));
    assert.ok(path.basename(folder).startsWith('hub-icons-test-'));
    fs.rmSync(folder, { recursive: true, force: true });
  });
  const filename = path.join(folder, 'library.json');
  fs.writeFileSync(filename, JSON.stringify({ games: [{ appId: '730', name: 'Custom name', image: 'https://example.com/art.jpg' }] }));
  const store = createLibraryStore(filename, path.join(__dirname, 'data.js'));
  const result = store.add(games);
  assert.equal(result.added, 0);
  assert.equal(result.updated, 1);
  const saved = store.read().games.find(game => game.appId === '730');
  assert.equal(saved.name, 'Custom name');
  assert.equal(saved.image, 'https://example.com/art.jpg');
  assert.equal(saved.icon, games[0].icon);
  assert.equal(store.add(games).updated, 0);
});

test('requests the account library including played free games', async () => {
  const games = await fetchSteamLibrary(credentials, async (url, options) => {
    assert.equal(url.hostname, 'api.steampowered.com');
    assert.equal(url.searchParams.get('include_played_free_games'), '1');
    assert.equal(url.searchParams.get('steamid'), credentials.steamId);
    assert.ok(options.signal);
    return { ok: true, json: async () => ({ response: { game_count: 1, games: [{ appid: 730, name: 'CS2' }] } }) };
  });
  assert.deepEqual(games, [{ appId: '730', name: 'CS2' }]);
});

test('distinguishes unavailable libraries from empty accounts', async () => {
  await assert.rejects(fetchSteamLibrary(credentials, async () => ({ ok: true, json: async () => ({ response: {} }) })), /privacidade/);
  assert.deepEqual(await fetchSteamLibrary(credentials, async () => ({ ok: true, json: async () => ({ response: { game_count: 0 } }) })), []);
  await assert.rejects(fetchSteamLibrary(credentials, async () => ({ ok: false, status: 403 })), /chave/);
  await assert.rejects(fetchSteamLibrary(credentials, async () => { throw new Error('secret request URL'); }), error => !error.message.includes('secret'));
  await assert.rejects(fetchSteamLibrary(credentials, async () => ({ ok: true, json: async () => ({ response: { game_count: 2, games: [] } }) })), /incompleta/);
});
