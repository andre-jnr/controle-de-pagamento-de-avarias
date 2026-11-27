/* ==========================================================================
   Tela: Painel — saldo de avaria por fornecedor no período selecionado
   (fechamento em aberto, um fechamento já enviado, ou um mês)
   ========================================================================== */
App.views = App.views || {};

App.views.painel = (() => {
  const U = App.utils;
  const S = App.store;
  const P = App.periodo;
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

  /** Textos que mudam conforme o modo (fechamento / mês). */
  function textos(ctx, r) {
    const fech = P.fechamentoEscolhido(ctx);
    if (ctx.modo === 'mes') {
      return {
        inicial: ['Saldo inicial', 'Em aberto no fim do mês anterior'],
        inclusao: 'Avarias lançadas no mês',
        abatimento: 'Pago pelo fornecedor no mês',
        final: ['Saldo final', r.final < 0 ? 'Fornecedor abateu mais que o devido' : 'A receber do fornecedor'],
        noPeriodo: 'no mês',
      };
    }
    if (fech) {
      return {
        inicial: ['Saldo do fechamento anterior', fech.de ? `Até ${U.fmtDate(U.addDays(fech.de, -1))}` : 'Saldo de implantação'],
        inclusao: 'Avarias do período',
        abatimento: 'Pago pelo fornecedor no período',
        final: ['Saldo enviado', `Fechado em ${U.fmtDate(fech.ate)}`],
        noPeriodo: 'no período',
      };
    }
    const ult = ctx.fornecedorId !== 'todos' && S.ultimoFechamento(ctx.fornecedorId);
    return {
      inicial: ['Saldo do último fechamento', ctx.fornecedorId === 'todos' ? 'Último envio de cada fornecedor'
        : ult ? `Enviado até ${U.fmtDate(ult.ate)}` : 'Ainda sem fechamento (implantação)'],
      inclusao: 'Avarias desde o último fechamento',
      abatimento: 'Pago desde o último fechamento',
      final: ['Saldo atual', r.final < 0 ? 'Fornecedor abateu mais que o devido' : 'A receber, ainda não enviado'],
      noPeriodo: 'no período',
    };
  }

  function cardsFornecedores(ctx) {
    return S.fornecedores().map((f) => {
      const r = P.resumoFornecedor(f.id, ctx);
      const pct = percentualAbatido(r);
      const ult = S.ultimoFechamento(f.id);
      const sub = ctx.modo === 'mes' ? 'Saldo no fim do mês'
        : ult ? `Último fechamento: ${U.fmtDate(ult.ate)}` : 'Ainda sem fechamento';
      return `
        <button type="button" class="card forn-card" data-forn="${esc(f.id)}" title="Ver somente ${esc(f.nome)}">
          <div class="forn-top">
            <span class="avatar">${esc(U.initials(f.nome))}</span>
            <div class="who"><strong>${esc(f.nome)}</strong><small>${sub}</small></div>
            <span class="forn-saldo num">${money(r.final)}</span>
          </div>
          <dl class="forn-lines">
            <div><dt>${ctx.modo === 'mes' ? 'Saldo inicial' : 'Últ. fechamento'}</dt><dd class="num">${money(r.inicial)}</dd></div>
            <div><dt>Inclusões</dt><dd class="num t-avaria">+ ${money(r.inclusao)}</dd></div>
            <div><dt>Abatimentos</dt><dd class="num t-abat">− ${money(r.abatimento)}</dd></div>
          </dl>
          <div class="progress"><span style="width:${pct}%"></span></div>
          <div class="progress-label"><span>Abatido</span><span class="num">${pct}% do devido</span></div>
        </button>`;
    }).join('');
  }

  /* ---------- Quadro da esquerda: evolução mensal ou histórico de fechamentos ---------- */
  function tabelaEvolucao(ctx) {
    const fid = ctx.fornecedorId;
    const ym = ctx.mes;
    const ano = ym.slice(0, 4);
    const hoje = U.currentMonth();
    const linhas = S.serieAnual(fid, ano).map((r) => {
      const futuro = r.mes > hoje;
      const cel = (v, cls = '') => (futuro ? '<td class="r">—</td>' : `<td class="r num ${cls}">${money(v)}</td>`);
      return `
        <tr class="clickable ${r.mes === ym ? 'is-current' : ''} ${futuro ? 'is-future' : ''}" data-mes="${r.mes}">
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

  function tabelaFechamentos(ctx) {
    const fid = ctx.fornecedorId;
    const todos = fid === 'todos';
    const escolhido = P.fechamentoEscolhido(ctx)?.id || 'aberto';
    const linhaAberto = todos ? '' : (() => {
      const r = P.resumoFornecedor(fid, { ...ctx, fechamento: 'aberto' });
      return `
        <tr class="clickable ${escolhido === 'aberto' ? 'is-current' : ''}" data-fech="aberto" data-forn-fech="${esc(fid)}">
          <td><span class="badge neutral">Em aberto</span></td>
          <td class="num">${r.de ? U.fmtDate(r.de) : 'início'} → hoje</td>
          <td class="r num t-avaria">${money(r.inclusao)}</td>
          <td class="r num t-abat">${money(r.abatimento)}</td>
          <td class="r num"><strong>${money(r.final)}</strong></td>
        </tr>`;
    })();
    const fechs = S.fechamentos(fid).slice(0, 12);
    const linhas = fechs.map((x) => `
      <tr class="clickable ${x.id === escolhido ? 'is-current' : ''}" data-fech="${esc(x.id)}" data-forn-fech="${esc(x.fornecedorId)}">
        <td>${todos ? `<strong>${esc(S.fornecedor(x.fornecedorId)?.nome || '—')}</strong>` : '<span class="badge abatimento">Enviado</span>'}</td>
        <td class="num">${x.de ? U.fmtDate(x.de) : 'início'} → ${U.fmtDate(x.ate)}</td>
        <td class="r num t-avaria">${money(x.inclusao)}</td>
        <td class="r num t-abat">${money(x.abatimento)}</td>
        <td class="r num"><strong>${money(x.saldoFinal)}</strong>${x.saldoFinal !== x.saldoCalculado ? ' <span class="muted" title="Saldo informado diferente do calculado">*</span>' : ''}</td>
      </tr>`).join('');
    const vazio = !fechs.length && todos;
    return `
      <div class="card">
        <div class="toolbar">
          <div class="toolbar-left"><h2 class="card-h">Fechamentos</h2></div>
          <a class="btn btn-ghost btn-sm" href="#/fechamentos">${UI.icon('fechamento')} Gerenciar</a>
        </div>
        ${vazio ? UI.vazio('fechamento', 'Nenhum fechamento registrado', 'Quando enviar o saldo ao fornecedor, registre o fechamento.<br>O saldo enviado vira o saldo inicial do próximo.') : `
        <div class="table-wrap">
          <table class="table compact">
            <thead><tr><th>${todos ? 'Fornecedor' : 'Situação'}</th><th>Período</th><th class="r">Inclusões</th><th class="r">Abatimentos</th><th class="r">Saldo</th></tr></thead>
            <tbody>${linhaAberto}${linhas}</tbody>
          </table>
        </div>`}
      </div>`;
  }

  function rankingAvarias(ctx) {
    const lista = S.lancamentos({ tipo: 'avaria', fornecedorId: ctx.fornecedorId })
      .filter((l) => P.contem(l.fornecedorId, l.data, ctx));
    const itens = S.rankingItens(lista, 6);
    const max = itens[0]?.valor || 1;
    const corpo = itens.length
      ? `<ol class="rank">${itens.map((it, i) => `
          <li>
            <span class="pos">${i + 1}</span>
            <span class="name" title="${esc(it.descricao)}">${esc(it.descricao)} <span class="muted">· ${U.qty(it.quantidade)} ${esc(it.unidade || '')}</span></span>
            <span class="val num t-avaria">${money(it.valor)}</span>
            <span class="bar"><span style="width:${Math.max(4, (it.valor / max) * 100)}%"></span></span>
          </li>`).join('')}</ol>`
      : UI.vazio('avaria', 'Sem avarias no período', 'Os itens com mais avaria aparecem aqui.');
    return `
      <div class="card">
        <div class="toolbar"><div class="toolbar-left"><h2 class="card-h">Itens com mais avaria</h2></div></div>
        ${corpo}
      </div>`;
  }

  /* ---------- Extrato do período ---------- */
  function movimentos(ctx) {
    return S.lancamentos({ fornecedorId: ctx.fornecedorId })
      .filter((l) => P.contem(l.fornecedorId, l.data, ctx))
      .sort((a, b) => a.data.localeCompare(b.data) || (a.criadoEm || 0) - (b.criadoEm || 0));
  }

  function extrato(ctx, r) {
    const movs = movimentos(ctx);
    const todos = ctx.fornecedorId === 'todos';
    let saldo = r.inicial;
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
    const rotuloInicial = ctx.modo === 'mes' ? 'Saldo inicial do mês' : 'Saldo do último fechamento';
    const ajuste = r.ajuste ? `<tr><td colspan="${cols - 1}" class="muted">Ajuste no fechamento (saldo informado ao fornecedor diferente do calculado)</td>
      <td class="r num"><strong>${money(r.final)}</strong> <span class="muted">(${r.ajuste > 0 ? '+' : '−'} ${money(Math.abs(r.ajuste))})</span></td></tr>` : '';
    const corpo = movs.length || r.inicial || r.ajuste
      ? `<div class="table-wrap"><table class="table">
          <thead><tr><th>Data</th>${todos ? '<th>Fornecedor</th>' : ''}<th>Tipo</th><th>Código</th><th>Item</th><th class="r">Qtd</th><th class="r">Vlr unit.</th><th class="r">Valor</th><th class="r">Saldo</th></tr></thead>
          <tbody>
            <tr><td colspan="${cols - 1}" class="muted">${rotuloInicial}</td><td class="r num"><strong>${money(r.inicial)}</strong></td></tr>
            ${linhas}
            ${ajuste}
          </tbody>
        </table></div>`
      : UI.vazio('file', 'Nenhum movimento no período', 'Lance avarias e abatimentos para montar o extrato.');

    return `
      <div class="card">
        <div class="toolbar">
          <div class="toolbar-left"><h2 class="card-h">Extrato</h2><span class="pill">${movs.length} movimento${movs.length === 1 ? '' : 's'}</span></div>
          <div class="toolbar-right"><button type="button" class="btn btn-ghost btn-sm" data-acao="csv">${UI.icon('download')} Exportar extrato</button></div>
        </div>
        ${corpo}
      </div>`;
  }

  function exportarExtrato(ctx) {
    const r = P.resumo(ctx);
    let saldo = r.inicial;
    const linhas = [['Data', 'Fornecedor', 'Tipo', 'Código', 'Item', 'Unidade', 'Quantidade', 'Valor unitário', 'Valor', 'Saldo'],
      ['', '', ctx.modo === 'mes' ? 'Saldo inicial do mês' : 'Saldo do último fechamento', '', '', '', '', '', '', r.inicial]];
    movimentos(ctx).forEach((l) => {
      const v = l.tipo === 'avaria' ? l.valorTotal : -l.valorTotal;
      saldo = U.round2(saldo + v);
      linhas.push([U.fmtDate(l.data), S.fornecedor(l.fornecedorId)?.nome || '', l.tipo === 'avaria' ? 'Inclusão' : 'Abatimento',
        l.codigo, l.descricao, l.unidade || '', l.quantidade, l.valorUnitario, v, saldo]);
    });
    if (r.ajuste) linhas.push(['', '', 'Ajuste no fechamento', '', '', '', '', '', r.ajuste, r.final]);
    const nome = ctx.fornecedorId === 'todos' ? 'todos' : ctx.fornecedorId;
    U.download(`extrato-avarias-${nome}-${P.sufixoArquivo(ctx)}.csv`, U.toCSV(linhas), 'text/csv');
  }

  /* ---------- Montagem ---------- */
  function mount(el, ctx) {
    const fid = ctx.fornecedorId;
    const r = P.resumo(ctx);
    const t = textos(ctx, r);
    const fech = P.fechamentoEscolhido(ctx);
    const nomeFiltro = fid === 'todos' ? 'Todos os fornecedores' : S.fornecedor(fid)?.nome;
    const mostrarCards = fid === 'todos' && S.fornecedores().length > 1;
    const podeFechar = ctx.modo === 'fechamento' && !fech && fid !== 'todos';
    const sub = fech
      ? `${esc(nomeFiltro)} · registrado em ${new Date(fech.criadoEm).toLocaleDateString('pt-BR')}${fech.obs ? ` · ${esc(fech.obs)}` : ''}`
      : `${esc(nomeFiltro)} · ${ctx.modo === 'mes' ? 'saldo inicial' : 'saldo do último fechamento'} + inclusões − abatimentos = saldo`;

    el.innerHTML = `
      <div class="stack">
        <div class="section-head">
          <div>
            <h2 class="section-title">${esc(P.rotulo(ctx))}</h2>
            <p class="muted">${sub}</p>
          </div>
          <div class="actions">
            ${podeFechar ? `<button type="button" class="btn btn-primary" data-acao="fechar">${UI.icon('enviar')} Registrar fechamento</button>` : ''}
            <a class="btn btn-ghost" href="#/avarias">${UI.icon('plus')} Avaria</a>
            <a class="btn btn-ghost" href="#/abatimentos">${UI.icon('plus')} Abatimento</a>
            <button type="button" class="btn btn-ghost" data-acao="imprimir">${UI.icon('print')} Imprimir</button>
          </div>
        </div>

        ${ctx.modo === 'fechamento' && fid === 'todos' ? `<div class="note">${UI.icon('info')}<div>Cada fornecedor está no próprio período em aberto (desde o último fechamento dele). Escolha um fornecedor no topo para registrar um fechamento ou ver fechamentos anteriores.</div></div>` : ''}

        <div class="kpis">
          ${kpi({ label: t.inicial[0], valor: r.inicial, dica: t.inicial[1], classe: 'neutral', icone: 'inicio' })}
          ${kpi({ label: 'Inclusões', valor: r.inclusao, dica: t.inclusao, classe: 'avaria', icone: 'avaria', op: '+' })}
          ${kpi({ label: 'Abatimentos', valor: r.abatimento, dica: t.abatimento, classe: 'abat', icone: 'abatimento', op: '−' })}
          ${kpi({ label: t.final[0], valor: r.final, dica: r.ajuste ? `Inclui ajuste de ${money(r.ajuste)}` : t.final[1], classe: 'final', icone: 'saldo', op: '=' })}
        </div>

        ${mostrarCards ? `<div class="forn-grid">${cardsFornecedores(ctx)}</div>` : ''}

        <div class="grid-2">
          ${ctx.modo === 'mes' ? tabelaEvolucao(ctx) : tabelaFechamentos(ctx)}
          ${rankingAvarias(ctx)}
        </div>

        ${extrato(ctx, r)}
      </div>`;

    el.querySelectorAll('[data-forn]').forEach((b) =>
      b.addEventListener('click', () => App.setFiltro({ fornecedorId: b.dataset.forn })));
    el.querySelectorAll('tr[data-mes]').forEach((tr) =>
      tr.addEventListener('click', () => App.setFiltro({ mes: tr.dataset.mes })));
    el.querySelectorAll('tr[data-fech]').forEach((tr) =>
      tr.addEventListener('click', () => App.setFiltro({ fornecedorId: tr.dataset.fornFech, fechamento: tr.dataset.fech })));
    el.querySelector('[data-acao="fechar"]')?.addEventListener('click', () => App.views.fechamentos.abrirFechar(fid));
    el.querySelector('[data-acao="imprimir"]').addEventListener('click', () => window.print());
    el.querySelector('[data-acao="csv"]').addEventListener('click', () => exportarExtrato(ctx));
  }

  return { criar: () => ({ mount, update: (ctx) => mount(document.getElementById('view'), ctx) }) };
})();
