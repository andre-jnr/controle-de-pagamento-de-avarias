/* ==========================================================================
   Tela: Histórico de compras — itens das notas de entrada do fornecedor
   no SISMOURA (somente leitura).
   ========================================================================== */
App.views = App.views || {};

App.views.compras = (() => {
  const U = App.utils;
  const S = App.store;
  const SM = App.sismoura;
  const P = App.periodo;
  const UI = App.ui;
  const { esc, money } = U;

  /** Faixa de situação do SISMOURA (carregando, erro, sem código, atualizado às…). */
  function faixaSituacao(fid) {
    const sit = SM.situacao(fid);
    const semCodigo = sit.semCodigo?.length
      ? `<div class="note warn">${UI.icon('alert')}<div>Sem código SISMOURA: <strong>${esc(sit.semCodigo.join(', '))}</strong>. Configure em <a href="#/config"><u>Fornecedores e dados</u></a>.</div></div>`
      : '';
    if (sit.estado === 'erro') {
      return `${semCodigo}<div class="note warn">${UI.icon('alert')}<div>${esc(sit.erro)}
        <button type="button" class="btn btn-ghost btn-sm" data-acao="atualizar" style="margin-left:8px">${UI.icon('refresh')} Tentar de novo</button></div></div>`;
    }
    return semCodigo;
  }

  function rotuloFonte(fid) {
    const sit = SM.situacao(fid);
    const loja = SM.info().loja || 'SISMOURA';
    if (sit.estado === 'carregando') return `<span class="fonte carregando">${UI.icon('refresh')} Buscando no SISMOURA…</span>`;
    if (sit.estado === 'ok') {
      const hora = new Date(sit.atualizadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      return `<span class="fonte">${UI.icon('database')} SISMOURA · ${esc(loja)} · atualizado às ${hora}</span>`;
    }
    return '';
  }

  function criar() {
    let el;
    let ctx;
    let periodo = 'periodo'; // 'periodo' (o do topo) ou 'tudo'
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
                <h2 class="card-h">Compras do fornecedor</h2>
                <span class="pill" data-ref="contagem"></span>
                <span data-ref="fonte"></span>
              </div>
              <div class="toolbar-right">
                <div class="search">${UI.icon('search')}<input type="search" data-ref="busca" placeholder="Filtrar por item, código ou nota"></div>
                <div class="segmented sm" data-ref="periodo">
                  <button type="button" data-v="periodo" data-ref="rotulo-periodo">Período selecionado</button>
                  <button type="button" data-v="tudo">Todo o histórico</button>
                </div>
                <button type="button" class="btn btn-ghost btn-sm" data-acao="atualizar" title="Buscar de novo no SISMOURA">${UI.icon('refresh')} Atualizar</button>
                <button type="button" class="btn btn-ghost btn-sm" data-ref="csv">${UI.icon('download')} Exportar</button>
              </div>
            </div>
            <div data-ref="tabela"></div>
          </div>
        </div>`;

      const ref = (n) => el.querySelector(`[data-ref="${n}"]`);
      ref('busca').addEventListener('input', U.debounce((e) => { busca = e.target.value; desenhar(); }));
      ref('periodo').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-v]');
        if (!b) return;
        periodo = b.dataset.v;
        desenhar();
      });
      ref('csv').addEventListener('click', exportar);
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

    function itensFiltrados() {
      const t = U.norm(busca);
      return SM.compras(ctx.fornecedorId).filter((c) =>
        (periodo === 'tudo' || P.contem(c.fornecedorId, c.data, ctx)) &&
        (!t || U.norm(`${c.codigo} ${c.descricao} ${c.nota}`).includes(t)));
    }

    function desenhar() {
      const ref = (n) => el.querySelector(`[data-ref="${n}"]`);
      ref('periodo').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.v === periodo));
      ref('rotulo-periodo').textContent = ctx.modo === 'mes' ? 'Mês selecionado' : 'Período selecionado';
      ref('situacao').innerHTML = faixaSituacao(ctx.fornecedorId);
      ref('fonte').innerHTML = rotuloFonte(ctx.fornecedorId);

      const sit = SM.situacao(ctx.fornecedorId);
      const itens = itensFiltrados();
      const todos = ctx.fornecedorId === 'todos';
      const notas = new Set(itens.map((c) => `${c.fornecedorId}|${c.nota}|${c.data}`)).size;
      ref('contagem').textContent = `${notas} nota${notas === 1 ? '' : 's'} · ${itens.length} ite${itens.length === 1 ? 'm' : 'ns'}`;

      if (!itens.length) {
        let vazio;
        if (sit.estado === 'carregando') vazio = UI.vazio('refresh', 'Buscando compras no SISMOURA…', 'Só um instante.');
        else if (busca) vazio = UI.vazio('search', 'Nada encontrado', 'Tente outro termo de busca.');
        else vazio = UI.vazio('compra', 'Nenhuma compra neste período', periodo === 'periodo' ? 'Veja outro período ou o histórico completo.' : 'O fornecedor ainda não tem notas de entrada.');
        ref('tabela').innerHTML = vazio;
        return;
      }

      const total = itens.reduce((s, c) => s + c.valorTotal, 0);
      // separa visualmente as notas: a primeira linha de cada nota leva data e número
      let anterior = '';
      const linhas = itens.map((c) => {
        const chave = `${c.fornecedorId}|${c.nota}|${c.data}`;
        const nova = chave !== anterior;
        anterior = chave;
        return `
          <tr class="${nova ? 'nota-inicio' : 'nota-cont'}">
            <td class="num">${nova ? U.fmtDate(c.data) : ''}</td>
            ${todos ? `<td>${nova ? esc(S.fornecedor(c.fornecedorId)?.nome || '—') : ''}</td>` : ''}
            <td class="num">${nova ? esc(c.nota) : ''}</td>
            <td class="code">${esc(c.codigo)}</td>
            <td class="item">${esc(c.descricao)}</td>
            <td class="r num">${U.qty(c.quantidade)} <span class="muted">${esc(c.unidade)}</span></td>
            <td class="r num">${money(c.valorUnitario)}</td>
            <td class="r num"><strong>${money(c.valorTotal)}</strong></td>
          </tr>`;
      }).join('');

      ref('tabela').innerHTML = `
        <div class="table-wrap">
          <table class="table">
            <thead><tr>
              <th>Data da compra</th>${todos ? '<th>Fornecedor</th>' : ''}<th>Nota</th><th>Código</th><th>Item</th>
              <th class="r">Quantidade</th><th class="r">Valor unitário</th><th class="r">Valor final</th>
            </tr></thead>
            <tbody>${linhas}</tbody>
            <tfoot><tr>
              <td colspan="${todos ? 7 : 6}">Total ${periodo === 'periodo' ? P.rotuloTotal(ctx) : 'do histórico'}</td>
              <td class="r num">${money(total)}</td>
            </tr></tfoot>
          </table>
        </div>`;
    }

    function exportar() {
      const itens = itensFiltrados();
      if (!itens.length) { UI.toast('Não há compras para exportar.', 'error'); return; }
      const linhas = [['Data', 'Fornecedor', 'Nota', 'Código', 'Item', 'Unidade', 'Quantidade', 'Valor unitário', 'Valor final']];
      itens.forEach((c) => linhas.push([U.fmtDate(c.data), S.fornecedor(c.fornecedorId)?.nome || '', c.nota, c.codigo,
        c.descricao, c.unidade, c.quantidade, c.valorUnitario, c.valorTotal]));
      const forn = ctx.fornecedorId === 'todos' ? 'todos' : ctx.fornecedorId;
      U.download(`compras-${forn}-${periodo === 'periodo' ? P.sufixoArquivo(ctx) : 'historico'}.csv`, U.toCSV(linhas), 'text/csv');
    }

    return { mount, update };
  }

  return { criar, faixaSituacao, rotuloFonte };
})();
