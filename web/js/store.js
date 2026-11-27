/* ==========================================================================
   Store: dados do sistema, gravados no localStorage do navegador.

   Estrutura:
   - fornecedores: { id, nome, codigoSismoura, saldoInicial, mesInicio }
       codigoSismoura = código do fornecedor no SISMOURA (notas de entrada);
       produtos e compras do fornecedor vêm de lá (ver sismoura.js).
       saldoInicial = saldo de avaria em aberto na implantação do sistema,
       válido a partir do mês "mesInicio" (AAAA-MM). Sem mês = vale sempre.
   - fechamentos: { id, fornecedorId, de, ate, saldoInicial, inclusao, abatimento,
                    saldoCalculado, saldoFinal, obs, criadoEm }
       Fechamento = o que foi enviado ao fornecedor (período de..ate).
       saldoFinal é o saldo informado; vira o saldo inicial do próximo fechamento.
       Lançamentos com data até o último fechamento ficam travados.
   - lancamentos: { id, tipo, fornecedorId, data, codigo, descricao, unidade,
                    quantidade, valorUnitario, valorTotal, obs, criadoEm }
       tipo = 'avaria' (inclusão) | 'abatimento'
   ========================================================================== */
App.store = (() => {
  const U = App.utils;
  const KEY = 'controle-avarias:dados:v1';

  const padrao = () => ({
    versao: 1,
    fornecedores: [
      { id: 'divino', nome: 'Divino', codigoSismoura: '3563', saldoInicial: 0, mesInicio: '' },
      { id: 'carlos-adriano', nome: 'Carlos Adriano', codigoSismoura: '442', saldoInicial: 0, mesInicio: '' },
    ],
    lancamentos: [],
    fechamentos: [],
  });

  let state = carregar();
  const ouvintes = new Set();

  function carregar() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return normalizar(JSON.parse(raw));
    } catch (e) {
      console.error('Falha ao ler dados salvos', e);
    }
    return padrao();
  }

  function normalizar(s) {
    const base = padrao();
    const fornecedores = Array.isArray(s.fornecedores) && s.fornecedores.length ? s.fornecedores : base.fornecedores;
    // dados salvos antes do código SISMOURA existir: completa os fornecedores padrão
    fornecedores.forEach((f) => {
      if (f.codigoSismoura === undefined) f.codigoSismoura = base.fornecedores.find((b) => b.id === f.id)?.codigoSismoura || '';
    });
    return {
      versao: 3,
      fornecedores,
      fechamentos: Array.isArray(s.fechamentos) ? s.fechamentos : [],
      // compras agora vêm do SISMOURA: lançamentos antigos do tipo 'compra' saem
      lancamentos: (Array.isArray(s.lancamentos) ? s.lancamentos : []).filter((l) => l.tipo !== 'compra'),
    };
  }

  function salvar() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      App.ui?.toast('Não foi possível salvar: o armazenamento do navegador está cheio.', 'error');
      throw e;
    }
    ouvintes.forEach((fn) => fn());
  }

  const subscribe = (fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); };

  /* ---------------- Fornecedores ---------------- */
  const fornecedores = () => state.fornecedores;
  const fornecedor = (id) => state.fornecedores.find((f) => f.id === id);

  function addFornecedor(nome, codigoSismoura = '') {
    let id = U.slug(nome);
    let n = 2;
    while (fornecedor(id)) id = `${U.slug(nome)}-${n++}`;
    state.fornecedores.push({ id, nome: nome.trim(), codigoSismoura: String(codigoSismoura).trim(), saldoInicial: 0, mesInicio: '' });
    salvar();
    return id;
  }

  function updateFornecedor(id, dados) {
    const f = fornecedor(id);
    if (!f) return;
    Object.assign(f, dados);
    salvar();
  }

  /** Salva vários fornecedores de uma vez: { id: dados } (uma única gravação). */
  function updateFornecedores(alteracoes) {
    for (const [id, dados] of Object.entries(alteracoes)) {
      const f = fornecedor(id);
      if (f) Object.assign(f, dados);
    }
    salvar();
  }

  function removeFornecedor(id) {
    if (state.lancamentos.some((l) => l.fornecedorId === id)) return false;
    state.fornecedores = state.fornecedores.filter((f) => f.id !== id);
    salvar();
    return true;
  }

  /* ---------------- Lançamentos ---------------- */
  function lancamentos({ tipo, fornecedorId, mes, busca } = {}) {
    const t = U.norm(busca);
    return state.lancamentos
      .filter((l) =>
        (!tipo || l.tipo === tipo) &&
        (!fornecedorId || fornecedorId === 'todos' || l.fornecedorId === fornecedorId) &&
        (!mes || l.data.startsWith(mes)) &&
        (!t || U.norm(`${l.codigo} ${l.descricao} ${l.obs || ''}`).includes(t)))
      .sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm || 0) - (a.criadoEm || 0));
  }

  const lancamento = (id) => state.lancamentos.find((l) => l.id === id);

  function addLancamento(dados) {
    const l = { ...dados, id: U.uid(), criadoEm: Date.now() };
    state.lancamentos.push(l);
    salvar();
    return l;
  }

  function updateLancamento(id, dados) {
    const l = lancamento(id);
    if (!l) return;
    Object.assign(l, dados, { alteradoEm: Date.now() });
    salvar();
  }

  /** Devolve um lançamento excluído (botão "Desfazer"). */
  function restaurarLancamento(l) {
    if (lancamento(l.id)) return;
    state.lancamentos.push(l);
    salvar();
  }

  function removeLancamento(id) {
    state.lancamentos = state.lancamentos.filter((l) => l.id !== id);
    salvar();
  }

  /* ---------------- Fechamentos ---------------- */
  /** Fechamentos do fornecedor (ou de todos), do mais recente para o mais antigo. */
  function fechamentos(fornecedorId) {
    return state.fechamentos
      .filter((x) => !fornecedorId || fornecedorId === 'todos' || x.fornecedorId === fornecedorId)
      .sort((a, b) => b.ate.localeCompare(a.ate) || (b.criadoEm || 0) - (a.criadoEm || 0));
  }
  const fechamento = (id) => state.fechamentos.find((x) => x.id === id);
  const ultimoFechamento = (fornecedorId) => fechamentos(fornecedorId)[0] || null;

  /** Até que data (inclusive) o fornecedor está fechado ('' = nada fechado). */
  const fechadoAte = (fornecedorId) => ultimoFechamento(fornecedorId)?.ate || '';

  /** Primeiro dia do período em aberto ('' = desde o começo). */
  function inicioAberto(fornecedorId) {
    const ult = ultimoFechamento(fornecedorId);
    if (ult) return U.addDays(ult.ate, 1);
    const f = fornecedor(fornecedorId);
    return f?.mesInicio ? `${f.mesInicio}-01` : '';
  }

  /** O lançamento nessa data já foi enviado ao fornecedor (está travado)? */
  const travado = (fornecedorId, data) => !!data && data <= fechadoAte(fornecedorId);

  /**
   * Registra um fechamento até a data `ate`.
   * saldoInformado: valor enviado ao fornecedor, se diferente do calculado (ajuste).
   */
  function addFechamento({ fornecedorId, ate, saldoInformado = null, obs = '' }) {
    const f = fornecedor(fornecedorId);
    if (!f) throw new Error('Fornecedor não encontrado.');
    const fechado = fechadoAte(fornecedorId);
    if (fechado && ate <= fechado) throw new Error(`Já existe fechamento até ${U.fmtDate(fechado)}. Escolha uma data depois dela.`);
    if (ate > U.today()) throw new Error('A data do fechamento não pode ser no futuro.');
    const de = inicioAberto(fornecedorId);
    if (de && ate < de) throw new Error(`O período em aberto começa em ${U.fmtDate(de)}.`);
    const r = resumoPeriodoFornecedor(f, de, ate);
    const saldoFinal = saldoInformado === null ? r.final : U.round2(saldoInformado);
    const novo = {
      id: U.uid(), fornecedorId, de, ate,
      saldoInicial: r.inicial, inclusao: r.inclusao, abatimento: r.abatimento,
      saldoCalculado: r.final, saldoFinal, obs: String(obs || '').trim(), criadoEm: Date.now(),
    };
    state.fechamentos.push(novo);
    salvar();
    return novo;
  }

  /** Desfaz o fechamento (só o mais recente do fornecedor, para não quebrar a sequência). */
  function removeFechamento(id) {
    const x = fechamento(id);
    if (!x) return false;
    if (ultimoFechamento(x.fornecedorId)?.id !== id) return false;
    state.fechamentos = state.fechamentos.filter((y) => y.id !== id);
    salvar();
    return true;
  }

  /* ---------------- Cálculo de saldo ---------------- */

  /**
   * Saldo de avaria no começo do dia `d` (sem os lançamentos desse dia).
   * Parte do último fechamento anterior (saldo enviado) ou do saldo de implantação.
   */
  function saldoAntes(f, d) {
    const fech = state.fechamentos
      .filter((x) => x.fornecedorId === f.id && x.ate < d)
      .sort((a, b) => b.ate.localeCompare(a.ate))[0];
    let saldo;
    let desde;
    if (fech) {
      saldo = Number(fech.saldoFinal) || 0;
      desde = U.addDays(fech.ate, 1);
    } else {
      const impl = f.mesInicio ? `${f.mesInicio}-01` : '';
      const usaImpl = !impl || d >= impl;
      saldo = usaImpl ? Number(f.saldoInicial) || 0 : 0;
      // lançamentos anteriores à implantação já estão dentro do saldo de implantação
      desde = usaImpl ? impl : '';
    }
    for (const l of state.lancamentos) {
      if (l.fornecedorId !== f.id || l.data < desde || l.data >= d) continue;
      const v = Number(l.valorTotal) || 0;
      saldo += l.tipo === 'avaria' ? v : -v;
    }
    return U.round2(saldo);
  }

  /**
   * Resumo de um período (datas inclusivas; de '' = desde o começo):
   * saldo inicial + inclusões − abatimentos (+ ajuste de fechamento) = saldo final.
   */
  function resumoPeriodoFornecedor(f, de, ate) {
    const inicio = de || '0000-01-01';
    const inicial = de ? saldoAntes(f, de) : saldoAntes(f, inicio);
    let inclusao = 0;
    let abatimento = 0;
    for (const l of state.lancamentos) {
      if (l.fornecedorId !== f.id || l.data < inicio || l.data > ate) continue;
      const v = Number(l.valorTotal) || 0;
      if (l.tipo === 'avaria') inclusao += v; else abatimento += v;
    }
    const calculado = U.round2(inicial + inclusao - abatimento);
    // se o período contém um fechamento com saldo informado diferente, a diferença é o ajuste
    const final = ate >= '9999-12-31' ? calculado : saldoAntes(f, U.addDays(ate, 1));
    return {
      inicial: U.round2(inicial),
      inclusao: U.round2(inclusao),
      abatimento: U.round2(abatimento),
      ajuste: U.round2(final - calculado),
      final: U.round2(final),
    };
  }

  const somar = (lista) => lista.reduce((acc, r) => {
    for (const k of Object.keys(acc)) acc[k] = U.round2(acc[k] + r[k]);
    return acc;
  }, { inicial: 0, inclusao: 0, abatimento: 0, ajuste: 0, final: 0 });

  const listaForn = (fornecedorId) => (fornecedorId && fornecedorId !== 'todos'
    ? [fornecedor(fornecedorId)].filter(Boolean) : state.fornecedores);

  function resumoPeriodo(fornecedorId, de, ate) {
    return somar(listaForn(fornecedorId).map((f) => resumoPeriodoFornecedor(f, de, ate)));
  }

  /** Resumo do mês (AAAA-MM). */
  const fimMes = (ym) => U.addDays(`${U.addMonths(ym, 1)}-01`, -1);
  const resumoFornecedor = (f, ym) => resumoPeriodoFornecedor(f, `${ym}-01`, fimMes(ym));
  const resumo = (fornecedorId, ym) => resumoPeriodo(fornecedorId, `${ym}-01`, fimMes(ym));

  /** Saldo a receber hoje (com tudo o que já foi lançado). */
  const saldoAtual = (fornecedorId) =>
    U.round2(listaForn(fornecedorId).reduce((s, f) => s + saldoAntes(f, '9999-12-31'), 0));

  /** Resumo dos 12 meses de um ano. */
  function serieAnual(fornecedorId, ano) {
    return Array.from({ length: 12 }, (_, i) => {
      const ym = `${ano}-${String(i + 1).padStart(2, '0')}`;
      return { mes: ym, ...resumo(fornecedorId, ym) };
    });
  }

  /** Itens com maior valor numa lista de lançamentos. */
  function rankingItens(lista, limite = 6) {
    const mapa = new Map();
    for (const l of lista) {
      const atual = mapa.get(l.codigo) || { codigo: l.codigo, descricao: l.descricao, unidade: l.unidade, quantidade: 0, valor: 0 };
      atual.quantidade += Number(l.quantidade) || 0;
      atual.valor += Number(l.valorTotal) || 0;
      mapa.set(l.codigo, atual);
    }
    return [...mapa.values()].sort((a, b) => b.valor - a.valor).slice(0, limite);
  }

  /* ---------------- Backup ---------------- */
  const exportar = () => JSON.stringify({ ...state, exportadoEm: new Date().toISOString() }, null, 2);

  function importar(texto) {
    const dados = JSON.parse(texto);
    if (!dados || !Array.isArray(dados.lancamentos)) throw new Error('Arquivo de backup inválido.');
    state = normalizar(dados);
    salvar();
  }

  function apagarTudo() {
    state = padrao();
    salvar();
  }

  const totais = () => ({
    fechamentos: state.fechamentos.length,
    lancamentos: state.lancamentos.length,
    bytes: (localStorage.getItem(KEY) || '').length,
  });

  return {
    subscribe,
    fornecedores, fornecedor, addFornecedor, updateFornecedor, updateFornecedores, removeFornecedor,
    lancamentos, lancamento, addLancamento, updateLancamento, removeLancamento, restaurarLancamento,
    resumo, resumoFornecedor, resumoPeriodo, resumoPeriodoFornecedor, saldoAntes, saldoAtual, serieAnual, rankingItens,
    fechamentos, fechamento, ultimoFechamento, fechadoAte, inicioAberto, travado, addFechamento, removeFechamento,
    exportar, importar, apagarTudo, totais,
  };
})();
