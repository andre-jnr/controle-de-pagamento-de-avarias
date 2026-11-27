/* ==========================================================================
   Store: dados do sistema, gravados no localStorage do navegador.

   Estrutura:
   - fornecedores: { id, nome, codigoSismoura, saldoInicial, mesInicio }
       codigoSismoura = código do fornecedor no SISMOURA (notas de entrada);
       produtos e compras do fornecedor vêm de lá (ver sismoura.js).
       saldoInicial = saldo de avaria em aberto na implantação do sistema,
       válido a partir do mês "mesInicio" (AAAA-MM). Sem mês = vale sempre.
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
      versao: 2,
      fornecedores,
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

  /* ---------------- Cálculo de saldo ---------------- */

  /**
   * Resumo do mês de um fornecedor:
   * saldo inicial (do mês anterior) + inclusões (avarias) − abatimentos = saldo final.
   */
  function resumoFornecedor(f, ym) {
    const inicioMes = `${ym}-01`;
    const mesImpl = f.mesInicio || '';
    const usaImpl = !mesImpl || ym >= mesImpl;
    const inicioImpl = mesImpl ? `${mesImpl}-01` : '';

    let inicial = usaImpl ? Number(f.saldoInicial) || 0 : 0;
    let inclusao = 0;
    let abatimento = 0;

    for (const l of state.lancamentos) {
      if (l.fornecedorId !== f.id) continue;
      const valor = Number(l.valorTotal) || 0;
      if (l.data < inicioMes) {
        // Lançamentos anteriores à implantação já estão dentro do saldo de implantação.
        if (usaImpl && inicioImpl && l.data < inicioImpl) continue;
        inicial += l.tipo === 'avaria' ? valor : -valor;
      } else if (l.data.startsWith(ym)) {
        if (l.tipo === 'avaria') inclusao += valor; else abatimento += valor;
      }
    }
    return {
      inicial: U.round2(inicial),
      inclusao: U.round2(inclusao),
      abatimento: U.round2(abatimento),
      final: U.round2(inicial + inclusao - abatimento),
    };
  }

  function resumo(fornecedorId, ym) {
    const lista = fornecedorId && fornecedorId !== 'todos'
      ? [fornecedor(fornecedorId)].filter(Boolean)
      : state.fornecedores;
    return lista.reduce((acc, f) => {
      const r = resumoFornecedor(f, ym);
      acc.inicial += r.inicial; acc.inclusao += r.inclusao; acc.abatimento += r.abatimento; acc.final += r.final;
      return acc;
    }, { inicial: 0, inclusao: 0, abatimento: 0, final: 0 });
  }

  /** Resumo dos 12 meses de um ano. */
  function serieAnual(fornecedorId, ano) {
    return Array.from({ length: 12 }, (_, i) => {
      const ym = `${ano}-${String(i + 1).padStart(2, '0')}`;
      return { mes: ym, ...resumo(fornecedorId, ym) };
    });
  }

  /** Itens com maior valor em um tipo de lançamento no mês. */
  function rankingItens(fornecedorId, ym, tipo = 'avaria', limite = 6) {
    const mapa = new Map();
    for (const l of lancamentos({ tipo, fornecedorId, mes: ym })) {
      const k = l.codigo;
      const atual = mapa.get(k) || { codigo: l.codigo, descricao: l.descricao, unidade: l.unidade, quantidade: 0, valor: 0 };
      atual.quantidade += Number(l.quantidade) || 0;
      atual.valor += Number(l.valorTotal) || 0;
      mapa.set(k, atual);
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
    lancamentos: state.lancamentos.length,
    bytes: (localStorage.getItem(KEY) || '').length,
  });

  return {
    subscribe,
    fornecedores, fornecedor, addFornecedor, updateFornecedor, updateFornecedores, removeFornecedor,
    lancamentos, lancamento, addLancamento, updateLancamento, removeLancamento, restaurarLancamento,
    resumo, resumoFornecedor, serieAnual, rankingItens,
    exportar, importar, apagarTudo, totais,
  };
})();
