'use strict';
const fs = require('node:fs');
const path = require('node:path');

function createSteamConfig(filename, encryption) {
  function read() {
    try {
      const config = JSON.parse(fs.readFileSync(filename, 'utf8'));
      if (config.version !== 1 || !/^7656119\d{10}$/.test(config.steamId) || typeof config.encryptedApiKey !== 'string') throw new Error();
      return config;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw new Error('Não foi possível ler steam-config.json. Salve novamente sua configuração.');
    }
  }
  function available() {
    return encryption.isEncryptionAvailable() && encryption.getSelectedStorageBackend?.() !== 'basic_text';
  }
  function resolve(input) {
    const steamId = String(input?.steamId || '').trim();
    let apiKey = String(input?.apiKey || '').trim();
    if (!/^7656119\d{10}$/.test(steamId)) throw new Error('Informe seu SteamID64 de 17 dígitos.');
    if (!apiKey) {
      const saved = read();
      if (!saved || saved.steamId !== steamId) throw new Error('Informe a chave de API para esta conta Steam.');
      if (!available()) throw new Error('A proteção da chave não está disponível neste computador.');
      try { apiKey = encryption.decryptString(Buffer.from(saved.encryptedApiKey, 'base64')); }
      catch { throw new Error('Não foi possível desbloquear a chave salva. Informe a chave novamente.'); }
    }
    if (!/^[a-f0-9]{32}$/i.test(apiKey)) throw new Error('Informe uma chave de API Steam válida (32 caracteres).');
    return { steamId, apiKey };
  }
  function save(input) {
    const credentials = resolve(input);
    if (!available()) throw new Error('Não foi possível proteger a chave neste computador. A configuração não foi salva.');
    const config = { version: 1, steamId: credentials.steamId, encryptedApiKey: encryption.encryptString(credentials.apiKey).toString('base64') };
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename + '.tmp', JSON.stringify(config, null, 2), 'utf8');
    fs.renameSync(filename + '.tmp', filename);
    return { steamId: config.steamId, hasApiKey: true };
  }
  function metadata() {
    const config = read();
    return { steamId: config?.steamId || '', hasApiKey: Boolean(config?.encryptedApiKey) };
  }
  return { resolve, save, metadata };
}
module.exports = { createSteamConfig };
