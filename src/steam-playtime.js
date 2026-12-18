'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Parses text KeyValues/VDF without depending on a fixed field order.
function parseVdf(source) {
  const tokens = [];
  const lex = /\s+|\/\/[^\r\n]*|"(?:\\[\s\S]|[^"\\])*"|[{}]|[^\s{}"]+/gy;
  let position = 0;
  while (position < source.length) {
    lex.lastIndex = position;
    const match = lex.exec(source);
    if (!match) throw new Error('Invalid VDF token');
    position = lex.lastIndex;
    if (/^\s|^\/\//.test(match[0])) continue;
    const raw = match[0];
    tokens.push(raw.startsWith('"')
      ? { value: raw.slice(1, -1).replace(/\\(["\\])/g, '$1') }
      : { value: raw, brace: raw === '{' || raw === '}' });
  }
  let index = 0;
  function readObject(nested, depth = 0) {
    if (depth > 100) throw new Error('VDF too deeply nested');
    const result = Object.create(null);
    while (index < tokens.length) {
      const key = tokens[index++];
      if (key.brace) {
        if (key.value === '}' && nested) return result;
        throw new Error('Invalid VDF key');
      }
      const value = tokens[index++];
      if (!value || (value.brace && value.value !== '{')) throw new Error('Missing VDF value');
      result[key.value.toLowerCase()] = value.brace ? readObject(true, depth + 1) : value.value;
    }
    if (nested) throw new Error('Incomplete VDF');
    return result;
  }
  return readObject(false);
}

function readVdf(filename) {
  return parseVdf(fs.readFileSync(filename, 'utf8').replace(/^\uFEFF/, ''));
}

function accountIdFromSteamId(steamId) {
  if (!/^\d{17}$/.test(steamId)) return null;
  const id = BigInt(steamId) - 76561197960265728n;
  return id > 0n && id <= 4294967295n ? String(id) : null;
}

function selectAccount(steamRoot, activeAccountId) {
  if (/^[1-9]\d{0,9}$/.test(String(activeAccountId)) && Number(activeAccountId) <= 4294967295) {
    return String(activeAccountId);
  }
  try {
    const users = readVdf(path.join(steamRoot, 'config', 'loginusers.vdf')).users || {};
    const recent = Object.entries(users).filter(([, user]) => user?.mostrecent === '1');
    if (recent.length === 1) return accountIdFromSteamId(recent[0][0]);
    const ids = Object.keys(users).map(accountIdFromSteamId).filter(Boolean);
    if (ids.length === 1) return ids[0];
  } catch { /* no reliable recent-account data */ }
  // Do not guess a user if several accounts exist.
  return null;
}

function readPlaytime(steamRoot, activeAccountId) {
  const minutes = Object.create(null);
  if (!steamRoot) return minutes;
  const account = selectAccount(steamRoot, activeAccountId);
  if (!account) return minutes;
  try {
    const vdf = readVdf(path.join(steamRoot, 'userdata', account, 'config', 'localconfig.vdf'));
    const apps = vdf.userlocalconfigstore?.software?.valve?.steam?.apps || {};
    for (const [appid, game] of Object.entries(apps)) {
      if (!/^\d+$/.test(appid) || typeof game?.playtime !== 'string' || !/^\d+$/.test(game.playtime)) continue;
      const value = Number(game.playtime);
      if (Number.isSafeInteger(value)) minutes[appid] = value;
    }
  } catch { /* unavailable or being rewritten by Steam: omit times */ }
  return minutes;
}
module.exports = { parseVdf, selectAccount, readPlaytime };
