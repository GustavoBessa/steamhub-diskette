'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fetchFamilyLibrary, createSharingLookup } = require('./steam-family');
const { createLibraryStore } = require('./library-store');
const { createFamilyMembers, validateMembers } = require('./family-members');
const steamId = '76561198000000000';
const credentials = { steamId, apiKey: 'a'.repeat(32) };
const members = [{ steamId: '76561198000000001', name: 'Ana' }, { steamId: '76561198000000002', name: 'Pedro' }];
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-family-test-'));
  t.after(() => {
    assert.equal(path.dirname(dir), path.resolve(os.tmpdir()));
    assert.ok(path.basename(dir).startsWith('hub-family-test-'));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}
test('merges copies once, gives own games priority and keeps all member names', async () => {
  const calls = [];
  const result = await fetchFamilyLibrary({ credentials, members }, {
    owned: async input => {
      assert.equal(input.apiKey, credentials.apiKey);
      return input.steamId === steamId ? [{ appId: '730', name: 'Own' }] : [
        { appId: '730', name: 'Own' }, { appId: '570', name: 'Shared' },
        { appId: '440', name: 'Unsupported' }, { appId: '999', name: 'Unknown' }
      ];
    },
    lookup: async id => { calls.push(id); return id === '570' ? 'supported' : id === '440' ? 'unsupported' : 'unknown'; }
  });
  assert.equal(result.games.length, 4);
  assert.equal(result.games[0].familyShared, false);
  assert.equal(result.games[1].familyOwners.length, 2);
  assert.deepEqual(calls, ['570', '440', '999']);
  assert.equal(result.unsupported, 1);
  assert.equal(result.unknown, 1);
});
test('private or unavailable member libraries stop the import without exposing the key', async () => {
  await assert.rejects(fetchFamilyLibrary({ credentials, members }, {
    owned: async input => { if (input.steamId === steamId) return []; throw new Error(credentials.apiKey); },
    lookup: async () => assert.fail('Must not check incomplete libraries')
  }), error => error.message.includes('Ana') && !error.message.includes(credentials.apiKey));
});
test('cancellation stops before more requests', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(fetchFamilyLibrary({ credentials, members }, {
    signal: controller.signal, owned: async () => assert.fail('Canceled'), lookup: async () => 'supported'
  }), { name: 'AbortError' });
});
test('store categories distinguish support, exclusion and unavailable data and reuse cache', async t => {
  const filename = path.join(folder(t), 'cache.json');
  let requests = 0;
  const lookup = createSharingLookup(filename, {
    wait: async () => {}, request: async url => {
      requests++;
      const id = url.searchParams.get('appids');
      return { ok: true, status: 200, json: async () => ({ [id]: id === '3' ? { success: false } : { success: true, data: { categories: id === '1' ? [{ id: 62 }] : [{ id: 2 }] } } }) };
    }
  });
  assert.equal(await lookup.lookup('1'), 'supported');
  assert.equal(await lookup.lookup('2'), 'unsupported');
  assert.equal(await lookup.lookup('3'), 'unknown');
  assert.equal(await lookup.lookup('1'), 'supported');
  assert.equal(requests, 3);
  lookup.save();
  const restored = createSharingLookup(filename, { request: async () => assert.fail('Should use saved cache') });
  assert.equal(await restored.lookup('1'), 'supported');
});
test('rate limiting marks subsequent unchecked games unknown without hammering Steam', async t => {
  let requests = 0;
  const sharing = createSharingLookup(path.join(folder(t), 'cache.json'), { request: async () => { requests++; return { ok: false, status: 429 }; } });
  assert.equal(await sharing.lookup('1'), 'unknown');
  assert.equal(await sharing.lookup('2'), 'unknown');
  assert.equal(requests, 1);
});
test('members persist separately per account and reject duplicates and invalid IDs', t => {
  const filename = path.join(folder(t), 'members.json');
  const store = createFamilyMembers(filename);
  store.save(steamId, members);
  assert.deepEqual(createFamilyMembers(filename).get(steamId), members);
  assert.deepEqual(store.get('76561198000000003'), []);
  assert.throws(() => validateMembers([members[0], members[0]], steamId), /repita/);
  assert.throws(() => validateMembers([{ name: 'Me', steamId }], steamId), /própria conta/);
  assert.throws(() => validateMembers([{ name: 'Invalid', steamId: '123' }], steamId), /17 dígitos/);
});
test('sharing metadata survives saves, updates without duplicates and clears on ownership', t => {
  const filename = path.join(folder(t), 'library.json');
  const defaults = path.join(__dirname, 'data.js');
  const store = createLibraryStore(filename, defaults);
  const original = store.read().games.find(g => g.appId === '730');
  store.add([{ appId: '730', name: 'Remote', familyShared: true, familyOwners: members, familySharing: 'supported' }]);
  let game = createLibraryStore(filename, defaults).read().games.find(g => g.appId === '730');
  assert.equal(game.name, original.name);
  assert.equal(game.familyOwners.length, 2);
  store.saveCollection({ name: 'Family', gameIds: ['730'] });
  store.add([{ appId: '730', name: 'Remote', familyShared: true, familySharing: 'unsupported' }]);
  assert.equal(store.read().games.find(g => g.appId === '730').familySharing, 'unsupported');
  store.add([{ appId: '730', name: 'Own', familyShared: false }]);
  game = store.read().games.find(g => g.appId === '730');
  assert.equal(game.familyShared, false);
  assert.equal(game.familyOwners, undefined);
  assert.equal(game.familySharing, undefined);
  assert.equal(store.read().games.filter(g => g.appId === '730').length, 1);
});
