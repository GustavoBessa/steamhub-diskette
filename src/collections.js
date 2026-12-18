'use strict';
(() => {
  const el = id => document.getElementById(id);
  let catalog = { games: [], collections: [] };
  let selected = new Set();
  let busy = false;
  function message(text, error = false) {
    el('collection-status').textContent = text;
    el('collection-status').classList.toggle('error', error);
  }
  function controls() {
    const slug = el('collection-select').value;
    el('collection-select').disabled = busy;
    el('collection-fields').disabled = busy || slug === 'todos';
    el('collection-delete').disabled = busy || !slug || slug === 'todos';
    el('collection-open').disabled = busy || !slug;
  }
  function renderGames() {
    const query = el('collection-search').value.trim().toLocaleLowerCase('pt-BR');
    const games = catalog.games.filter(g => window.isGameVisible(g) && `${g.name} ${g.appId}`.toLocaleLowerCase('pt-BR').includes(query))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const rows = games.map(game => {
      const row = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = selected.has(String(game.appId));
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) selected.add(String(game.appId));
        else selected.delete(String(game.appId));
        el('collection-count').textContent = `${selected.size} selecionados`;
      });
      const name = document.createElement('span');
      name.textContent = game.name;
      row.append(checkbox, name);
      return row;
    });
    el('collection-games').replaceChildren(...rows);
    if (!rows.length) el('collection-games').textContent = 'Nenhum jogo encontrado.';
    el('collection-count').textContent = `${selected.size} selecionados`;
  }
  function loadSelection() {
    const slug = el('collection-select').value;
    const collection = catalog.collections.find(c => c.slug === slug);
    selected = new Set((collection?.gameIds || []).map(String));
    el('collection-name').value = collection?.name || '';
    el('collection-search').value = '';
    el('collection-link').textContent = slug ? `meuhub://colecao/${slug}` : '';
    message(slug === 'todos' ? 'Esta coleção reúne todos os jogos automaticamente.' : '');
    renderGames();
    controls();
  }
  function update(data) {
    catalog = data;
    const current = el('collection-select').value;
    const options = [new Option('Nova coleção', ''), ...catalog.collections.map(c => new Option(`${c.name} (${c.gameIds.length})`, c.slug))];
    el('collection-select').replaceChildren(...options);
    el('collection-select').value = catalog.collections.some(c => c.slug === current) ? current : '';
    if (current && !el('collection-select').value) loadSelection();
    else {
      if (current === 'todos') selected = new Set(catalog.games.map(g => String(g.appId)));
      renderGames();
      controls();
    }
  }
  el('collection-select').addEventListener('change', loadSelection);
  el('collection-search').addEventListener('input', renderGames);
  el('collection-open').addEventListener('click', () => window.hub.openCollection(el('collection-select').value));
  el('collection-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    controls();
    try {
      const result = await window.hub.saveCollection({ slug: el('collection-select').value || undefined, name: el('collection-name').value, gameIds: [...selected] });
      if (!result.ok) throw new Error(result.error);
      update(result.catalog);
      el('collection-select').value = result.slug;
      loadSelection();
      message('Coleção salva.');
    } catch (error) { message(error.message || 'Não foi possível salvar a coleção.', true); }
    finally { busy = false; controls(); }
  });
  el('collection-delete').addEventListener('click', async () => {
    const slug = el('collection-select').value;
    if (busy || !slug || slug === 'todos') return;
    const collection = catalog.collections.find(c => c.slug === slug);
    if (!window.confirm(`Excluir a coleção “${collection.name}”? Os jogos continuarão na biblioteca.`)) return;
    busy = true;
    controls();
    try {
      const result = await window.hub.deleteCollection(slug);
      if (!result.ok) throw new Error(result.error);
      update(result.catalog);
      el('collection-select').value = '';
      loadSelection();
      message('Coleção excluída. Seus jogos foram mantidos.');
    } catch (error) { message(error.message || 'Não foi possível excluir a coleção.', true); }
    finally { busy = false; controls(); }
  });
  window.collectionEditor = { update };
})();
