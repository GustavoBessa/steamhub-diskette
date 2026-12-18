// Edite este arquivo para cadastrar seus jogos e coleções.
// appId é o identificador numérico do jogo na Steam.
window.HUB_DATA = {
  games: [
    { appId: "730", name: "Counter-Strike 2", description: "FPS competitivo da Valve.", image: "https://cdn.cloudflare.steamstatic.com/steam/apps/730/header.jpg" },
    { appId: "570", name: "Dota 2", description: "Batalhas estratégicas em equipe.", image: "https://cdn.cloudflare.steamstatic.com/steam/apps/570/header.jpg" },
    { appId: "440", name: "Team Fortress 2", description: "Jogo de tiro em equipes.", image: "https://cdn.cloudflare.steamstatic.com/steam/apps/440/header.jpg" },
    { appId: "292030", name: "The Witcher 3: Wild Hunt", description: "Uma aventura de mundo aberto.", image: "https://cdn.cloudflare.steamstatic.com/steam/apps/292030/header.jpg" },
    { appId: "1172470", name: "Apex Legends", description: "Combate em esquadrões.", image: "https://cdn.cloudflare.steamstatic.com/steam/apps/1172470/header.jpg" },
    { appId: "1091500", name: "Cyberpunk 2077", description: "RPG de mundo aberto futurista.", image: "https://cdn.cloudflare.steamstatic.com/steam/apps/1091500/header.jpg" }
  ],
  collections: [
    { slug: "todos", name: "Todos os jogos ativos", description: "Sua biblioteca em um só lugar.", gameIds: ["730", "570", "440", "292030", "1172470", "1091500"] },
    { slug: "multiplayer", name: "Multiplayer", description: "Jogos para jogar com outras pessoas.", gameIds: ["730", "570", "440", "1172470"] },
    { slug: "rpg", name: "RPG & Aventura", description: "Mundos para explorar.", gameIds: ["292030", "1091500"] }
  ]
};
