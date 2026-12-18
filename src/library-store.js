'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function normalizeGame(input) {
  const appId = String(input?.appId || '').trim();
  const name = String(input?.name || '').trim();
  if (!/^[1-9]\d{0,9}$/.test(appId) || Number(appId) > 4294967295) throw new Error('Informe um AppID válido.');
  if (!name || name.length > 200) throw new Error('Informe um nome com até 200 caracteres.');
  const image = String(input?.image || '').trim() || `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`;
  try { if (new URL(image).protocol !== 'https:') throw new Error(); }
  catch { throw new Error('A imagem deve usar uma URL HTTPS válida.'); }
  const icon = String(input?.icon || '').trim();
  if (icon) {
    try { if (new URL(icon).protocol !== 'https:') throw new Error(); }
    catch { throw new Error('O ícone deve usar uma URL HTTPS válida.'); }
  }
  const family = {};
  if (typeof input?.familyShared === 'boolean') family.familyShared = input.familyShared;
  if (['supported', 'unsupported', 'unknown'].includes(input?.familySharing)) family.familySharing = input.familySharing;
  if (Array.isArray(input?.familyOwners)) family.familyOwners = input.familyOwners.filter(owner => /^7656119\d{10}$/.test(owner?.steamId) && typeof owner?.name === 'string').map(owner => ({ steamId: owner.steamId, name: owner.name.slice(0, 80) }));
  if (/^7656119\d{10}$/.test(input?.familySourceAccount)) family.familySourceAccount = input.familySourceAccount;
  return { appId, name, image, ...(icon ? { icon } : {}), ...family };
}

function createLibraryStore(filename, defaultsFile) {
  function read() {
    const context = { window: {} };
    vm.runInNewContext(fs.readFileSync(defaultsFile, 'utf8'), context, { timeout: 1000 });
    const defaults = JSON.parse(JSON.stringify(context.window.HUB_DATA));
    let saved = { games: [] };
    try {
      saved = JSON.parse(fs.readFileSync(filename, 'utf8'));
      if (!Array.isArray(saved.games)) throw new Error('Invalid catalog');
      saved.games = saved.games.map(normalizeGame);
      if (saved.collections !== undefined && (!Array.isArray(saved.collections) || saved.collections.some(c =>
        !c || typeof c.slug !== 'string' || !/^[a-z0-9-]+$/.test(c.slug) || typeof c.name !== 'string' || !c.name.trim() || !Array.isArray(c.gameIds)
      ))) throw new Error('Invalid collections');
    } catch (error) {
      if (error.code !== 'ENOENT') throw new Error('Não foi possível ler o catálogo salvo. Nenhum dado foi substituído.');
    }
    const games = new Map(defaults.games.map(game => [String(game.appId), game]));
    saved.games.forEach(game => games.set(game.appId, game));
    defaults.games = [...games.values()];
    if (saved.collections) defaults.collections = saved.collections;
    let all = defaults.collections.find(collection => collection.slug === 'todos');
    if (!all) defaults.collections.unshift(all = { slug: 'todos', name: 'Todos os jogos', gameIds: [] });
    all.gameIds = [...games.keys()];
    return defaults;
  }
  function add(inputs) {
    const incoming = inputs.map(normalizeGame);
    const catalog = read();
    const games = new Map(catalog.games.map(game => [String(game.appId), game]));
    let added = 0;
    let updated = 0;
    for (const game of incoming) {
      if (games.has(game.appId)) {
        const existing = games.get(game.appId);
        const merged = { ...existing };
        if (typeof game.familyShared === 'boolean') merged.familyShared = game.familyShared;
        for (const field of ['familySharing', 'familyOwners', 'familySourceAccount']) {
          if (game[field] !== undefined) merged[field] = game[field];
        }
        if (game.familyShared === false) {
          delete merged.familySharing;
          delete merged.familyOwners;
          delete merged.familySourceAccount;
        }
        if (game.icon && game.icon !== existing.icon) {
          merged.icon = game.icon;
        }
        if (JSON.stringify(merged) !== JSON.stringify(existing)) {
          games.set(game.appId, merged);
          updated++;
        }
        continue;
      }
      games.set(game.appId, game);
      added++;
    }
    write({ ...catalog, games: [...games.values()] });
    return { added, updated, skipped: incoming.length - added, catalog: read() };
  }
  function write(catalog) {
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    const temporary = filename + '.tmp';
    fs.writeFileSync(temporary, JSON.stringify({ games: catalog.games, collections: catalog.collections }, null, 2), 'utf8');
    fs.renameSync(temporary, filename);
  }
  function saveCollection(input) {
    const catalog = read();
    const name = typeof input?.name === 'string' ? input.name.trim() : '';
    if (!name || name.length > 100) throw new Error('Informe um nome com até 100 caracteres.');
    let slug = input?.slug;
    if (slug === 'todos') throw new Error('A coleção de todos os jogos é automática.');
    const existing = slug && catalog.collections.find(c => c.slug === slug);
    if (slug && !existing) throw new Error('Coleção não encontrada.');
    if (catalog.collections.some(c => c.slug !== slug && c.name.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'))) throw new Error('Já existe uma coleção com este nome.');
    if (!Array.isArray(input?.gameIds)) throw new Error('Selecione os jogos da coleção.');
    const gameIds = [...new Set(input.gameIds.map(String))];
    const validIds = new Set(catalog.games.map(g => String(g.appId)));
    if (gameIds.some(id => !validIds.has(id))) throw new Error('A coleção contém um jogo que não está cadastrado.');
    if (!slug) {
      const base = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'colecao';
      slug = base;
      let suffix = 2;
      while (catalog.collections.some(c => c.slug === slug)) slug = `${base}-${suffix++}`;
    }
    const collection = { ...existing, slug, name, gameIds };
    if (existing) catalog.collections[catalog.collections.indexOf(existing)] = collection;
    else catalog.collections.push(collection);
    write(catalog);
    return { slug, catalog: read() };
  }
  function deleteCollection(slug) {
    if (slug === 'todos') throw new Error('A coleção de todos os jogos é automática.');
    const catalog = read();
    if (!catalog.collections.some(c => c.slug === slug)) throw new Error('Coleção não encontrada.');
    catalog.collections = catalog.collections.filter(c => c.slug !== slug);
    write(catalog);
    return { catalog: read() };
  }
  return { read, add, saveCollection, deleteCollection };
}
module.exports = { createLibraryStore, normalizeGame };
