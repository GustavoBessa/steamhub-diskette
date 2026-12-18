'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createLibraryStore } = require('./library-store');

function fixture(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-collections-test-'));
  t.after(() => {
    assert.equal(path.dirname(folder), path.resolve(os.tmpdir()));
    assert.ok(path.basename(folder).startsWith('hub-collections-test-'));
    fs.rmSync(folder, { recursive: true, force: true });
  });
  const filename = path.join(folder, 'library.json');
  const defaults = path.join(__dirname, 'data.js');
  return { filename, store: createLibraryStore(filename, defaults), reload: () => createLibraryStore(filename, defaults) };
}

test('creates collections, edits membership, and preserves links when renaming', t => {
  const { store, reload } = fixture(t);
  const result = store.saveCollection({ name: 'Ação & Aventura', gameIds: ['730', '570', '730'] });
  assert.equal(result.slug, 'acao-aventura');
  assert.deepEqual(result.catalog.collections.find(c => c.slug === result.slug).gameIds, ['730', '570']);
  store.saveCollection({ slug: result.slug, name: 'Favoritos', gameIds: ['570'] });
  const persisted = reload().read().collections.find(c => c.slug === result.slug);
  assert.equal(persisted.name, 'Favoritos');
  assert.deepEqual(persisted.gameIds, ['570']);
  const collision = store.saveCollection({ name: 'Ação & Aventura', gameIds: [] });
  assert.equal(collision.slug, 'acao-aventura-2');
});

test('deletes default collections permanently without removing games, including after sync', t => {
  const { store, reload } = fixture(t);
  const before = store.read();
  store.deleteCollection('multiplayer');
  store.add([{ appId: '9999999', name: 'Novo jogo' }]);
  const after = reload().read();
  assert.ok(!after.collections.some(c => c.slug === 'multiplayer'));
  assert.equal(after.games.length, before.games.length + 1);
  assert.ok(after.collections.find(c => c.slug === 'todos').gameIds.includes('9999999'));
  assert.deepEqual(after.collections.find(c => c.slug === 'rpg'), before.collections.find(c => c.slug === 'rpg'));
});

test('migrates existing game-only saves and protects automatic collections and invalid writes', t => {
  const { store, filename } = fixture(t);
  fs.writeFileSync(filename, JSON.stringify({ games: [{ appId: '9999999', name: 'Existing' }] }));
  assert.ok(store.read().collections.some(c => c.slug === 'multiplayer'));
  store.saveCollection({ slug: 'rpg', name: 'RPG editado', gameIds: ['9999999'] });
  const before = fs.readFileSync(filename, 'utf8');
  assert.throws(() => store.deleteCollection('todos'), /automática/);
  assert.throws(() => store.saveCollection({ slug: 'todos', name: 'Todos', gameIds: [] }), /automática/);
  assert.throws(() => store.saveCollection({ name: 'Teste', gameIds: ['9999998'] }), /não está cadastrado/);
  assert.throws(() => store.saveCollection({ name: 'RPG editado', gameIds: [] }), /Já existe/);
  assert.throws(() => store.saveCollection({ name: '   ', gameIds: [] }), /nome/);
  assert.throws(() => store.saveCollection({ slug: 'missing', name: 'Teste', gameIds: [] }), /não encontrada/);
  assert.equal(fs.readFileSync(filename, 'utf8'), before);
  store.add([{ appId: '9999997', name: 'New' }]);
  assert.deepEqual(store.read().collections.find(c => c.slug === 'rpg').gameIds, ['9999999']);
});
