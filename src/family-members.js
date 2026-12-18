'use strict';
const fs = require('node:fs');
const path = require('node:path');
function validateMembers(members, owner) {
  if (!/^7656119\d{10}$/.test(owner)) throw new Error('Salve seu SteamID64 na configuração Steam.');
  if (!Array.isArray(members) || members.length > 5) throw new Error('Cadastre até cinco membros.');
  const seen = new Set([owner]);
  return members.map(member => {
    const steamId = String(member?.steamId || '').trim();
    const name = String(member?.name || '').trim();
    if (!/^7656119\d{10}$/.test(steamId)) throw new Error('Cada membro precisa de um SteamID64 de 17 dígitos.');
    if (!name || name.length > 80) throw new Error('Informe um nome de até 80 caracteres para cada membro.');
    if (seen.has(steamId)) throw new Error('Não repita membros nem inclua sua própria conta.');
    seen.add(steamId);
    return { steamId, name };
  });
}
function createFamilyMembers(filename) {
  function read() {
    try {
      const value = JSON.parse(fs.readFileSync(filename, 'utf8'));
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
      return value;
    } catch (error) {
      if (error.code === 'ENOENT') return {};
      throw new Error('Não foi possível ler os membros salvos.');
    }
  }
  function get(owner) { return validateMembers(read()[owner] || [], owner); }
  function save(owner, members) {
    const normalized = validateMembers(members, owner);
    const data = read();
    data[owner] = normalized;
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename + '.tmp', JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(filename + '.tmp', filename);
    return normalized;
  }
  return { get, save };
}
module.exports = { createFamilyMembers, validateMembers };
