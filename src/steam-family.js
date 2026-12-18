'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { fetchSteamLibrary } = require('./steam-library');
const { validateMembers } = require('./family-members');

function createSharingLookup(filename, { request = fetch, wait = delay, signal } = {}) {
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(filename, 'utf8')); if (!cache || typeof cache !== 'object' || Array.isArray(cache)) cache = {}; } catch { /* Cache can be rebuilt. */ }
  let lastRequest = 0;
  let unavailable = false;
  async function lookup(appId) {
    signal?.throwIfAborted();
    const saved = cache[appId];
    if (saved && ['supported', 'unsupported'].includes(saved.status) && Date.now() - saved.checkedAt >= 0 && Date.now() - saved.checkedAt < 7 * 86400000) return saved.status;
    if (unavailable) return 'unknown';
    const pause = Math.max(0, 1600 - (Date.now() - lastRequest));
    if (pause) await wait(pause, undefined, { signal });
    lastRequest = Date.now();
    let status = 'unknown';
    try {
      const url = new URL('https://store.steampowered.com/api/appdetails');
      url.search = new URLSearchParams({ appids: appId, filters: 'categories', l: 'english' }).toString();
      const timeout = AbortSignal.timeout(12000);
      const response = await request(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, redirect: 'error' });
      if (!response.ok) unavailable = true;
      if (response.ok) {
        const entry = (await response.json())[appId];
        if (entry?.success === true && Array.isArray(entry.data?.categories)) {
          status = entry.data.categories.some(category => Number(category.id) === 62) ? 'supported' : 'unsupported';
        }
      }
    } catch { signal?.throwIfAborted(); unavailable = true; }
    if (status !== 'unknown') cache[appId] = { status, checkedAt: Date.now() };
    return status;
  }
  function save() {
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename + '.tmp', JSON.stringify(cache), 'utf8');
    fs.renameSync(filename + '.tmp', filename);
  }
  return { lookup, save };
}

async function fetchFamilyLibrary({ credentials, members }, options = {}) {
  const { signal, progress = () => {}, lookup, owned = fetchSteamLibrary } = options;
  const normalized = validateMembers(members, credentials.steamId);
  if (!normalized.length) throw new Error('Cadastre pelo menos um membro antes de sincronizar.');
  signal?.throwIfAborted();
  progress('Consultando os jogos da sua conta…');
  const ownGames = await owned(credentials);
  const games = new Map(ownGames.map(game => [game.appId, { ...game, familyShared: false, familyOwners: [], familySharing: 'unknown' }]));
  for (const member of normalized) {
    signal?.throwIfAborted();
    progress(`Consultando a biblioteca de ${member.name}…`);
    let library;
    try { library = await owned({ steamId: member.steamId, apiKey: credentials.apiKey }); }
    catch { throw new Error(`Não foi possível ler os jogos de ${member.name}. Verifique o SteamID64, os detalhes dos jogos públicos e a conexão. Nenhum jogo foi alterado.`); }
    for (const game of library) {
      if (!games.has(game.appId)) games.set(game.appId, { ...game, familyShared: true, familyOwners: [], familySourceAccount: credentials.steamId });
      const entry = games.get(game.appId);
      if (entry.familyShared) entry.familyOwners.push(member);
    }
  }
  const shared = [...games.values()].filter(game => game.familyShared);
  let checked = 0;
  for (const game of shared) {
    signal?.throwIfAborted();
    progress(`Verificando compartilhamento: ${++checked}/${shared.length} — ${game.name}`);
    game.familySharing = await lookup(game.appId);
  }
  signal?.throwIfAborted();
  return {
    games: [...games.values()], shared: shared.length,
    unsupported: shared.filter(g => g.familySharing === 'unsupported').length,
    unknown: shared.filter(g => g.familySharing === 'unknown').length
  };
}
module.exports = { fetchFamilyLibrary, createSharingLookup };
