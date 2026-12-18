// Sincroniza a imagem de cada jogo do data.js / game-images.js dentro de cada fatia do acordeão
(function () {
  function extrairAppId(el) {
    if (!el) return null;
    const candidatos = [
      el.dataset.appid,
      el.dataset.appId,
      el.dataset.id,
      el.dataset.gameId,
      el.getAttribute("data-appid"),
      el.getAttribute("data-id")
    ];
    for (const val of candidatos) {
      if (val && /^\d+$/.test(String(val).trim())) return String(val).trim();
    }

    // Tenta extrair o appid pela URL do ícone <img> que o renderer.js já renderizou no item
    const img = el.querySelector("img");
    if (img && img.src) {
      const match = img.src.match(/\/apps\/(\d+)\//);
      if (match) return match[1];
    }
    return null;
  }

  function resolverUrlCapa(appid, el) {
    if (!appid) return null;

    // 1. Verifica objetos globais comuns definidos em game-images.js ou data.js
    if (typeof window.getGameImage === "function") {
      const res = window.getGameImage(appid);
      if (res) return res;
    }
    if (window.GAME_IMAGES && window.GAME_IMAGES[appid]) {
      return window.GAME_IMAGES[appid];
    }
    if (window.gameImages && window.gameImages[appid]) {
      return window.gameImages[appid];
    }

    // 2. Se este item estiver ativo no momento, aproveita o src já carregado em #game-image
    const mainImg = document.getElementById("game-image");
    const isAtivo =
      el.classList.contains("selected") ||
      el.classList.contains("active") ||
      el.getAttribute("aria-selected") === "true";

    if (isAtivo && mainImg && mainImg.src && !mainImg.hidden) {
      return mainImg.src;
    }

    // 3. Fallback padrão da CDN oficial da Steam (library_hero.jpg)
    return `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${appid}/library_hero.jpg`;
  }

  function atualizarFundoDosPaineis() {
    const lista = document.getElementById("game-list");
    if (!lista) return;

    Array.from(lista.children).forEach((painel) => {
      const appid = extrairAppId(painel);
      const url = resolverUrlCapa(appid, painel);
      if (url) {
        painel.style.setProperty("--panel-bg", `url("${url}")`);
      }
    });
  }

  window.addEventListener("DOMContentLoaded", () => {
    atualizarFundoDosPaineis();

    const lista = document.getElementById("game-list");
    const mainImg = document.getElementById("game-image");

    if (lista) {
      const obsLista = new MutationObserver(atualizarFundoDosPaineis);
      obsLista.observe(lista, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "aria-selected"]
      });
    }

    if (mainImg) {
      const obsImg = new MutationObserver(atualizarFundoDosPaineis);
      obsImg.observe(mainImg, {
        attributes: true,
        attributeFilter: ["src", "hidden"]
      });
    }
  });
})();
