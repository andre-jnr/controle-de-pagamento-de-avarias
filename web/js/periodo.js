/* ==========================================================================
   Período selecionado no topo da tela, usado por todas as telas.

   Dois modos (ctx.modo):
   - 'fechamento' (padrão): ctx.fechamento = 'aberto' (período em aberto, desde
     o último fechamento) ou o id de um fechamento já registrado.
   - 'mes': ctx.mes = AAAA-MM.

   Com "Todos" os fornecedores, cada um usa o próprio período em aberto.
   ========================================================================== */
App.periodo = (() => {
  const U = App.utils;
  const S = App.store;
  const FIM = '9999-12-31';

  const ids = (fornecedorId) => (fornecedorId === 'todos' ? S.fornecedores().map((f) => f.id) : [fornecedorId]);

  /** Fechamento escolhido no topo (só quando um fornecedor está selecionado). */
  function fechamentoEscolhido(ctx) {
    if (ctx.modo !== 'fechamento' || !ctx.fechamento || ctx.fechamento === 'aberto') return null;
    const f = S.fechamento(ctx.fechamento);
    return f && f.fornecedorId === ctx.fornecedorId ? f : null;
  }

  /** { de, ate } do período para um fornecedor (datas inclusivas; de '' = desde o começo). */
  function intervalo(fornecedorId, ctx) {
    if (ctx.modo === 'mes') return { de: `${ctx.mes}-01`, ate: U.fimMes(ctx.mes) };
    const f = fechamentoEscolhido(ctx);
    if (f && f.fornecedorId === fornecedorId) return { de: f.de, ate: f.ate, fechamento: f };
    return { de: S.inicioAberto(fornecedorId), ate: FIM, aberto: true };
  }

  const contem = (fornecedorId, data, ctx) => {
    const i = intervalo(fornecedorId, ctx);
    return data >= (i.de || '0000-01-01') && data <= i.ate;
  };

  /** Resumo do período (soma dos fornecedores quando "Todos"). */
  function resumo(ctx) {
    return ids(ctx.fornecedorId).reduce((acc, id) => {
      const i = intervalo(id, ctx);
      const r = S.resumoPeriodo(id, i.de, i.ate);
      for (const k of Object.keys(acc)) acc[k] = U.round2(acc[k] + r[k]);
      return acc;
    }, { inicial: 0, inclusao: 0, abatimento: 0, ajuste: 0, final: 0 });
  }

  const resumoFornecedor = (fornecedorId, ctx) => {
    const i = intervalo(fornecedorId, ctx);
    return { ...S.resumoPeriodo(fornecedorId, i.de, i.ate), ...i };
  };

  const ehAberto = (ctx) => ctx.modo === 'fechamento' && !fechamentoEscolhido(ctx);

  /** Texto do período: "Novembro de 2026", "Em aberto desde 11/11/2026", "Fechamento de … a …". */
  function rotulo(ctx) {
    if (ctx.modo === 'mes') return U.monthLabel(ctx.mes);
    const f = fechamentoEscolhido(ctx);
    if (f) return `Fechamento ${f.de ? `de ${U.fmtDate(f.de)} ` : ''}até ${U.fmtDate(f.ate)}`;
    if (ctx.fornecedorId === 'todos') return 'Em aberto (desde o último fechamento de cada fornecedor)';
    const de = S.inicioAberto(ctx.fornecedorId);
    return de ? `Em aberto desde ${U.fmtDate(de)}` : 'Em aberto (ainda sem fechamento)';
  }

  /** Texto curto para totais: "de novembro de 2026", "do período em aberto", "do fechamento". */
  function rotuloTotal(ctx) {
    if (ctx.modo === 'mes') return `de ${U.monthLabel(ctx.mes).toLowerCase()}`;
    return fechamentoEscolhido(ctx) ? 'do fechamento' : 'do período em aberto';
  }

  /** Parte do nome de arquivo: "2026-11", "aberto", "ate-2026-11-10". */
  function sufixoArquivo(ctx) {
    if (ctx.modo === 'mes') return ctx.mes;
    const f = fechamentoEscolhido(ctx);
    return f ? `fechamento-ate-${f.ate}` : `aberto-${U.today()}`;
  }

  return { intervalo, contem, resumo, resumoFornecedor, rotulo, rotuloTotal, sufixoArquivo, fechamentoEscolhido, ehAberto, ids };
})();
