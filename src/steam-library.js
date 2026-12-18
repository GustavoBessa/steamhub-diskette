'use strict';
async function fetchSteamLibrary(credentials, request = fetch) {
  const steamId = String(credentials?.steamId || '').trim();
  const apiKey = String(credentials?.apiKey || '').trim();
  if (!/^7656119\d{10}$/.test(steamId)) throw new Error('Informe seu SteamID64 de 17 dígitos.');
  if (!/^[a-f0-9]{32}$/i.test(apiKey)) throw new Error('Informe uma chave de API Steam válida (32 caracteres).');
  const url = new URL('https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/');
  url.search = new URLSearchParams({ key: apiKey, steamid: steamId, include_appinfo: '1', include_played_free_games: '1', format: 'json' }).toString();
  let response;
  try { response = await request(url, { signal: AbortSignal.timeout(20000), redirect: 'error' }); }
  catch { throw new Error('Não foi possível acessar a Steam. Verifique a conexão e tente novamente.'); }
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'A Steam recusou a chave de API. Verifique a chave informada.' : 'A Steam está indisponível ou limitou as consultas. Tente novamente mais tarde.');
  let body;
  try { body = (await response.json()).response; }
  catch { throw new Error('A Steam retornou uma resposta inválida. Tente novamente.'); }
  if (!body || !Number.isInteger(body.game_count)) throw new Error('Biblioteca indisponível. Verifique o SteamID64 e a privacidade dos detalhes dos jogos na Steam.');
  if (body.game_count === 0) return [];
  if (!Array.isArray(body.games) || body.games.length !== body.game_count) throw new Error('A Steam retornou uma biblioteca incompleta. Tente novamente.');
  return body.games.map(game => ({
    appId: String(game.appid), name: game.name || `AppID ${game.appid}`,
    ...(/^[a-f0-9]{40}$/i.test(game.img_icon_url || '') ? {
      icon: `https://media.steampowered.com/steamcommunity/public/images/apps/${game.appid}/${game.img_icon_url}.jpg`
    } : {})
  }));
}
module.exports = { fetchSteamLibrary };
