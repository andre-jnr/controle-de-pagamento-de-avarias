/* ==========================================================================
   Tela: Painel — saldo de avaria por fornecedor no mês
   ========================================================================== */
App.views = App.views || {};

App.views.painel = (() => {
  const U = App.utils;
  const S = App.store;
  const UI = App.ui;
  const { esc, money } = U;

  function kpi({ label, valor, dica, classe, icone, op }) {
    return `
      <div class="kpi ${classe}" ${op ? `data-op="${op}"` : ''}>
        <div class="kpi-label"><span class="chip-ico">${UI.icon(icone)}</span>${label}</div>
        <div class="kpi-value num">${money(valor)}</div>
        <div class="kpi-hint">${dica}</div>
      </div>`;
  }

  function percentualAbatido(r) {
    const devido = r.inicial + r.inclusao;
    if (devido <= 0) return r.abatimento > 0 ? 100 : 0;
    return Math.min(100, Math.round((r.abatimento / devido) * 100));
  }

  function cardsFornecedores(ym) {
    return S.fornecedores().map((f) => {
      const r = S.resumoFornecedor(f, ym);
      const pct = percentualAbatido(r);
      return `
        <button type="button" class="card forn-card" data-forn="${esc(f.id)}" title="Ver somente ${esc(f.nome)}">
          <div class="forn-top">
            <span class="avatar">${esc(U.initials(f.nome))}</span>
            <div class="who"><strong>${esc(f.nome)}</strong><small>Saldo de avaria a receber</small></div>
            <span class="forn-saldo num">${money(r.final)}</span>
          </div>
          <dl class="forn-lines">
            <div><dt>Saldo inicial</dt><dd class="num">${money(r.inicial)}</dd></div>
            <div><dt>Inclusões</dt><dd class="num t-avaria">+ ${money(r.inclusao)}</dd></div>
            <div><dt>Abatimentos</dt><dd class="num t-abat">− ${money(r.abatimento)}</dd></div>
          </dl>
          <div class="progress"><span style="width:${pct}%"></span></div>
          <div class="progress-label"><span>Abatido no mês</span><span class="num">${pct}% do devido</span></div>
        </button>`;
    }).join('');
  }

  function tabelaEvolucao(fid, ym) {
    const ano = ym.slice(0, 4);
    const hoje = U.currentMonth();
    const linhas = S.serieAnual(fid, ano).map((r) => {
      const futuro = r.mes > hoje;
      const atual = r.mes === ym;
      const cel = (v, cls = '') => (futuro ? '<td class="r">—</td>' : `<td class="r num ${cls}">${money(v)}</td>`);
      return `
        <tr class="clickable ${atual ? 'is-current' : ''} ${futuro ? 'is-future' : ''}" data-mes="${r.mes}">
          <td><strong>${U.monthName(+r.mes.slice(5, 7))}</strong></td>
          ${cel(r.inicial)}
          ${cel(r.inclusao, r.inclusao ? 't-avaria' : '')}
          ${cel(r.abatimento, r.abatimento ? 't-abat' : '')}
          ${futuro ? '<td class="r">—</td>' : `<td class="r num"><strong>${money(r.final)}</strong></td>`}
        </tr>`;
    }).join('');
    return `
      <div class="card">
        <div class="toolbar">
          <div class="toolbar-left"><h2 class="card-h">Evolução mensal · ${ano}</h2></div>
          <span class="muted" style="font-size:12px">Clique em um mês para abri-lo</span>
        </div>
        <div class="table-wrap">
          <table class="table compact">
            <thead><tr><th>Mês</th><th class="r">Saldo inicial</th><th class="r">Inclusões</th><th class="r">Abatimentos</th><th class="r">Saldo final</th></tr></thead>
            <tbody>${linhas}</tbody>
          </table>
        </div>
      </div>`;
  }

  function rankingAvarias(fid, ym) {
    const itens = S.rankingItens(fid, ym, 'avaria', 6);
    const max = itens[0]?.valor || 1;
    const corpo = itens.length
      ? `<ol class="rank">${itens.map((it, i) => `
          <li>
            <span class="pos">${i + 1}</span>
            <span class="name" title="${esc(it.descricao)}">${esc(it.descricao)} <span class="muted">· ${U.qty(it.quantidade)} ${esc(it.unidade || '')}</span></span>
            <span class="val num t-avaria">${money(it.valor)}</span>
            <span class="bar"><span style="width:${Math.max(4, (it.valor / max) * 100)}%"></span></span>
          </li>`).join('')}</ol>`
      : UI.vazio('avaria', 'Sem avarias no mês', 'Os itens com mais avaria aparecem aqui.');
    return `
      <div class="card">
        <div class="toolbar"><div class="toolbar-left"><h2 class="card-h">Itens com mais avaria</h2></div></div>
        ${corpo}
      </div>`;
  }

  function extrato(fid, ym, inicial) {
    const movs = [...S.lancamentos({ fornecedorId: fid, mes: ym })]
      .filter((l) => l.tipo !== 'compra')
      .sort((a, b) => a.data.localeCompare(b.data) || (a.criadoEm || 0) - (b.criadoEm || 0));
    const todos = fid === 'todos';

    let saldo = inicial;
    const linhas = movs.map((l) => {
      const sinal = l.tipo === 'avaria' ? 1 : -1;
      saldo = U.round2(saldo + sinal * l.valorTotal);
      return `
        <tr>
          <td class="num">${U.fmtDate(l.data)}</td>
          ${todos ? `<td>${esc(S.fornecedor(l.fornecedorId)?.nome || '—')}</td>` : ''}
          <td><span class="badge ${l.tipo}">${l.tipo === 'avaria' ? 'Inclusão' : 'Abatimento'}</span></td>
          <td class="code">${esc(l.codigo)}</td>
          <td class="item">${esc(l.descricao)}</td>
          <td class="r num">${U.qty(l.quantidade)} ${esc(l.unidade || '')}</td>
          <td class="r num">${money(l.valorUnitario)}</td>
          <td class="r num ${sinal > 0 ? 't-avaria' : 't-abat'}">${sinal > 0 ? '+' : '−'} ${money(l.valorTotal)}</td>
          <td class="r num"><strong>${money(saldo)}</strong></td>
        </tr>`;
    }).join('');

    const cols = todos ? 9 : 8;
    const corpo = movs.length
      ? `<div class="table-wrap"><table class="table">
          <thead><tr><th>Data</th>${todos ? '<th>Fornecedor</th>' : ''}<th>Tipo</th><th>Código</th><th>Item</th><th class="r">Qtd</th><th class="r">Vlr unit.</th><th class="r">Valor</th><th class="r">Saldo</th></tr></thead>
          <tbody>
            <tr><td colspan="${cols - 1}" class="muted">Saldo inicial do mês</td><td class="r num"><strong>${money(inicial)}</strong></td></tr>
            ${linhas}
          </tbody>
        </table></div>`
      : UI.vazio('file', 'Nenhum movimento neste mês', 'Lance avarias e abatimentos para montar o extrato.');

    return `
      <div class="card">
        <div class="toolbar">
          <div class="toolbar-left"><h2 class="card-h">Extrato do mês</h2><span class="pill">${movs.length} movimento${movs.length === 1 ? '' : 's'}</span></div>
          <div class="toolbar-right"><button type="button" class="btn btn-ghost btn-sm" data-acao="csv">${UI.icon('download')} Exportar extrato</button></div>
        </div>
        ${corpo}
      </div>`;
  }

  function exportarExtrato(fid, ym) {
    const inicial = S.resumo(fid, ym).inicial;
    const movs = S.lancamentos({ fornecedorId: fid, mes: ym })
      .filter((l) => l.tipo !== 'compra')
      .sort((a, b) => a.data.localeCompare(b.data) || (a.criadoEm || 0) - (b.criadoEm || 0));
    let saldo = inicial;
    const linhas = [['Data', 'Fornecedor', 'Tipo', 'Código', 'Item', 'Unidade', 'Quantidade', 'Valor unitário', 'Valor', 'Saldo'],
      ['', '', 'Saldo inicial', '', '', '', '', '', '', inicial]];
    movs.forEach((l) => {
      const v = l.tipo === 'avaria' ? l.valorTotal : -l.valorTotal;
      saldo = U.round2(saldo + v);
      linhas.push([U.fmtDate(l.data), S.fornecedor(l.fornecedorId)?.nome || '', l.tipo === 'avaria' ? 'Inclusão' : 'Abatimento',
        l.codigo, l.descricao, l.unidade || '', l.quantidade, l.valorUnitario, v, saldo]);
    });
    const nome = fid === 'todos' ? 'todos' : fid;
    U.download(`extrato-avarias-${nome}-${ym}.csv`, U.toCSV(linhas), 'text/csv');
  }

  function mount(el, ctx) {
    const { fornecedorId: fid, mes: ym } = ctx;
    const r = S.resumo(fid, ym);
    const nomeFiltro = fid === 'todos' ? 'Todos os fornecedores' : S.fornecedor(fid)?.nome;
    const mostrarCards = fid === 'todos' && S.fornecedores().length > 1;

    el.innerHTML = `
      <div class="stack">
        <div class="section-head">
          <div>
            <h2 class="section-title">${U.monthLabel(ym)}</h2>
            <p class="muted">${esc(nomeFiltro)} · saldo inicial + inclusões − abatimentos = saldo final</p>
          </div>
          <div class="actions">
            <a class="btn btn-ghost" href="#/avarias">${UI.icon('plus')} Lançar avaria</a>
            <a class="btn btn-ghost" href="#/abatimentos">${UI.icon('plus')} Lançar abatimento</a>
            <button type="button" class="btn btn-ghost" data-acao="imprimir">${UI.icon('print')} Imprimir</button>
          </div>
        </div>

        <div class="kpis">
          ${kpi({ label: 'Saldo inicial', valor: r.inicial, dica: 'Em aberto no fim do mês anterior', classe: 'neutral', icone: 'inicio' })}
          ${kpi({ label: 'Inclusões', valor: r.inclusao, dica: 'Avarias lançadas no mês', classe: 'avaria', icone: 'avaria', op: '+' })}
          ${kpi({ label: 'Abatimentos', valor: r.abatimento, dica: 'Pago pelo fornecedor no mês', classe: 'abat', icone: 'abatimento', op: '−' })}
          ${kpi({ label: 'Saldo final', valor: r.final, dica: r.final < 0 ? 'Fornecedor abateu mais que o devido' : 'A receber do fornecedor', classe: 'final', icone: 'saldo', op: '=' })}
        </div>

        ${mostrarCards ? `<div class="forn-grid">${cardsFornecedores(ym)}</div>` : ''}

        <div class="grid-2">
          ${tabelaEvolucao(fid, ym)}
          ${rankingAvarias(fid, ym)}
        </div>

        ${extrato(fid, ym, r.inicial)}
      </div>`;

    el.querySelectorAll('[data-forn]').forEach((b) =>
      b.addEventListener('click', () => App.setFiltro({ fornecedorId: b.dataset.forn })));
    el.querySelectorAll('tr[data-mes]').forEach((tr) =>
      tr.addEventListener('click', () => App.setFiltro({ mes: tr.dataset.mes })));
    el.querySelector('[data-acao="imprimir"]').addEventListener('click', () => window.print());
    el.querySelector('[data-acao="csv"]').addEventListener('click', () => exportarExtrato(fid, ym));
  }

  return { criar: () => ({ mount, update: (ctx) => mount(document.getElementById('view'), ctx) }) };
})();
