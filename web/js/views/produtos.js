/* ==========================================================================
   Tela: Produtos — tudo o que o fornecedor já entregou (notas de entrada
   no SISMOURA), com o último preço de compra. Somente leitura.
   ========================================================================== */
App.views = App.views || {};

App.views.produtos = (() => {
  const U = App.utils;
  const S = App.store;
  const SM = App.sismoura;
  const UI = App.ui;
  const { esc, money } = U;

  function criar() {
    let el;
    let ctx;
    let busca = '';

    function mount(container, c) {
      el = container;
      ctx = c;
      el.innerHTML = `
        <div class="stack">
          <div data-ref="situacao"></div>
          <div class="card">
            <div class="toolbar">
              <div class="toolbar-left">
                <h2 class="card-h">Produtos entregues pelo fornecedor</h2>
                <span class="pill" data-ref="contagem"></span>
                <span data-ref="fonte"></span>
              </div>
              <div class="toolbar-right">
                <div class="search">${UI.icon('search')}<input type="search" data-ref="busca" placeholder="Buscar por código ou nome"></div>
                <button type="button" class="btn btn-ghost btn-sm" data-acao="atualizar" title="Buscar de novo no SISMOURA">${UI.icon('refresh')} Atualizar</button>
                <button type="button" class="btn btn-ghost btn-sm" data-ref="exportar">${UI.icon('download')} Exportar</button>
              </div>
            </div>
            <div data-ref="tabela"></div>
          </div>
        </div>`;
      const ref = (n) => el.querySelector(`[data-ref="${n}"]`);
      ref('busca').addEventListener('input', U.debounce((e) => { busca = e.target.value; desenhar(); }));
      ref('exportar').addEventListener('click', () => {
        const linhas = [['Código', 'Descrição', 'Unidade', 'Fornecedor(es)', 'Última compra', 'Último valor unitário', 'Compras']];
        lista().forEach((p) => linhas.push([p.codigo, p.descricao, p.unidade, nomes(p), U.fmtDate(p.ultimaData), p.ultimoValor, p.compras]));
        U.download('produtos-fornecedor.csv', U.toCSV(linhas), 'text/csv');
      });
      el.firstElementChild.addEventListener('click', (e) => {
        if (e.target.closest('[data-acao="atualizar"]')) SM.garantir(ctx.fornecedorId, true);
      });
      SM.garantir(ctx.fornecedorId);
      desenhar();
    }

    function update(c) {
      ctx = c;
      SM.garantir(ctx.fornecedorId);
      desenhar();
    }

    const nomes = (p) => [...p.fornecedores].map((id) => S.fornecedor(id)?.nome || id).join(', ');

    function lista() {
      const t = U.norm(busca);
      return SM.produtos(ctx.fornecedorId).filter((p) => !t || U.norm(`${p.codigo} ${p.descricao}`).includes(t));
    }

    function desenhar() {
      const ref = (n) => el.querySelector(`[data-ref="${n}"]`);
      ref('situacao').innerHTML = App.views.compras.faixaSituacao(ctx.fornecedorId);
      ref('fonte').innerHTML = App.views.compras.rotuloFonte(ctx.fornecedorId);

      const sit = SM.situacao(ctx.fornecedorId);
      const itens = lista();
      const todos = ctx.fornecedorId === 'todos';
      ref('contagem').textContent = `${itens.length} produto${itens.length === 1 ? '' : 's'}`;

      if (!itens.length) {
        ref('tabela').innerHTML = sit.estado === 'carregando'
          ? UI.vazio('refresh', 'Buscando produtos no SISMOURA…', 'Só um instante.')
          : busca ? UI.vazio('search', 'Nada encontrado', 'Tente outro código ou nome.')
            : UI.vazio('produto', 'Nenhum produto', 'O fornecedor ainda não entregou produtos nesta unidade.');
        return;
      }

      const avariaPorCodigo = new Map();
      S.lancamentos({ tipo: 'avaria', fornecedorId: ctx.fornecedorId })
        .forEach((l) => avariaPorCodigo.set(l.codigo, (avariaPorCodigo.get(l.codigo) || 0) + l.valorTotal));

      ref('tabela').innerHTML = `
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Código</th><th>Descrição</th><th>Unidade</th>${todos ? '<th>Fornecedor</th>' : ''}
            <th class="r">Última compra</th><th class="r">Valor unitário</th><th class="r">Compras</th><th class="r">Avarias lançadas</th></tr></thead>
          <tbody>${itens.map((p) => {
            const av = avariaPorCodigo.get(p.codigo) || 0;
            return `<tr>
              <td class="code">${esc(p.codigo)}</td>
              <td class="item">${esc(p.descricao)}</td>
              <td>${p.unidade ? `<span class="badge neutral">${esc(p.unidade)}</span>` : '<span class="muted">—</span>'}</td>
              ${todos ? `<td>${esc(nomes(p))}</td>` : ''}
              <td class="r num">${U.fmtDate(p.ultimaData)}</td>
              <td class="r num"><strong>${money(p.ultimoValor)}</strong></td>
              <td class="r num">${p.compras}</td>
              <td class="r num">${av ? `<span class="t-avaria">${money(av)}</span>` : '<span class="muted">—</span>'}</td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>`;
    }

    return { mount, update };
  }

  return { criar };
})();
