/* ==========================================================================
   SISMOURA: produtos e histórico de compras de cada fornecedor, buscados
   no servidor (que consulta o banco da unidade configurada no .env).

   Cada fornecedor tem um "codigoSismoura" (Codigo_Fornecedor das notas de
   entrada). As compras vêm uma vez e ficam em memória; a lista de produtos
   é montada a partir delas (tudo o que o fornecedor já entregou).
   ========================================================================== */
App.sismoura = (() => {
  const U = App.utils;

  const porCodigo = new Map(); // codigoSismoura -> { estado, itens, erro, atualizadoEm, promessa }
  const ouvintes = new Set();
  let info = { loja: '', configurado: false, online: null };

  const avisar = () => ouvintes.forEach((fn) => fn());
  const subscribe = (fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); };

  async function pegarJSON(url) {
    let resp;
    try {
      resp = await fetch(url, { headers: { Accept: 'application/json' } });
    } catch {
      throw new Error('Servidor do sistema fora do ar. Abra pelo "Abrir Controle de Avarias.bat".');
    }
    const dados = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(dados.erro || `Erro ${resp.status}`);
    return dados;
  }

  async function iniciar() {
    try {
      const s = await pegarJSON('api/status');
      info = { ...s, online: true };
    } catch {
      info = { loja: '', configurado: false, online: false };
    }
    avisar();
    return info;
  }

  const codigoDe = (fornecedorId) => App.store.fornecedor(fornecedorId)?.codigoSismoura || '';

  /** Inicia (se preciso) o carregamento das compras de um fornecedor. */
  function carregar(fornecedorId, atualizar = false) {
    const cod = String(codigoDe(fornecedorId) || '');
    if (!cod) return Promise.resolve([]);
    let reg = porCodigo.get(cod);
    if (reg?.promessa) return reg.promessa;
    // Em erro só tenta de novo quando pedido (botão), senão as telas ficariam repetindo a consulta.
    if (reg && !atualizar && (reg.estado === 'ok' || reg.estado === 'erro')) return Promise.resolve(reg.itens);
    if (!reg) { reg = { estado: 'carregando', itens: [], erro: '' }; porCodigo.set(cod, reg); }
    reg.estado = 'carregando';
    reg.erro = '';
    reg.promessa = pegarJSON(`api/fornecedor/${encodeURIComponent(cod)}/compras${atualizar ? '?atualizar=1' : ''}`)
      .then((d) => {
        reg.itens = d.itens || [];
        reg.atualizadoEm = d.atualizadoEm;
        reg.estado = 'ok';
        return reg.itens;
      })
      .catch((e) => {
        reg.estado = 'erro';
        reg.erro = e.message;
        return [];
      })
      .finally(() => { reg.promessa = null; avisar(); });
    avisar();
    return reg.promessa;
  }

  /** Carrega todos os fornecedores pedidos ('todos' = todos os cadastrados). */
  function garantir(fornecedorId = 'todos', atualizar = false) {
    const ids = fornecedorId === 'todos' ? App.store.fornecedores().map((f) => f.id) : [fornecedorId];
    return Promise.all(ids.map((id) => carregar(id, atualizar)));
  }

  /** Situação do carregamento: { estado: 'sem-codigo'|'carregando'|'ok'|'erro', erro, atualizadoEm } */
  function situacao(fornecedorId) {
    const ids = fornecedorId === 'todos' ? App.store.fornecedores().map((f) => f.id) : [fornecedorId];
    const regs = ids.map((id) => ({ id, cod: codigoDe(id), reg: porCodigo.get(String(codigoDe(id))) }));
    const semCodigo = regs.filter((r) => !r.cod).map((r) => App.store.fornecedor(r.id)?.nome);
    const erros = regs.filter((r) => r.reg?.estado === 'erro');
    if (regs.some((r) => r.cod && (!r.reg || r.reg.estado === 'carregando'))) return { estado: 'carregando', semCodigo };
    if (erros.length) return { estado: 'erro', erro: erros[0].reg.erro, semCodigo };
    if (regs.every((r) => !r.cod)) return { estado: 'sem-codigo', semCodigo };
    const atualizadoEm = Math.min(...regs.filter((r) => r.reg).map((r) => r.reg.atualizadoEm || Date.now()));
    return { estado: 'ok', atualizadoEm, semCodigo };
  }

  /** Itens de compra (já com fornecedorId) de um fornecedor ou de todos. */
  function compras(fornecedorId = 'todos') {
    const ids = fornecedorId === 'todos' ? App.store.fornecedores().map((f) => f.id) : [fornecedorId];
    const lista = [];
    for (const id of ids) {
      const reg = porCodigo.get(String(codigoDe(id)));
      if (reg?.itens) for (const it of reg.itens) lista.push({ ...it, fornecedorId: id });
    }
    return lista.sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id));
  }

  /** Produtos que o fornecedor já entregou, com a última compra de cada um. */
  function produtos(fornecedorId = 'todos') {
    const mapa = new Map();
    for (const c of compras(fornecedorId)) {
      let p = mapa.get(c.codigo);
      if (!p) {
        // compras vêm da mais recente para a mais antiga: a primeira é a última compra
        p = { codigo: c.codigo, descricao: c.descricao, unidade: c.unidade, fornecedores: new Set(),
          ultimaData: c.data, ultimoValor: c.valorUnitario, ultimoFornecedorId: c.fornecedorId,
          compras: 0, quantidade: 0, valor: 0 };
        mapa.set(c.codigo, p);
      }
      p.fornecedores.add(c.fornecedorId);
      p.compras += 1;
      p.quantidade += c.quantidade;
      p.valor += c.valorTotal;
    }
    return [...mapa.values()].sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'));
  }

  /** Busca por código ou nome entre os produtos do fornecedor. */
  function buscarProdutos(fornecedorId, q, limite = 8) {
    const t = U.norm(q);
    if (!t) return [];
    const pontuados = [];
    for (const p of produtos(fornecedorId)) {
      const cod = U.norm(p.codigo);
      const desc = U.norm(p.descricao);
      let pts = 0;
      if (cod === t) pts = 100;
      else if (cod.startsWith(t)) pts = 80;
      else if (desc.startsWith(t)) pts = 60;
      else if (desc.split(/\s+/).some((w) => w.startsWith(t))) pts = 45;
      else if (desc.includes(t)) pts = 30;
      else if (t.split(/\s+/).every((w) => desc.includes(w))) pts = 20;
      if (pts) pontuados.push({ p, pts });
    }
    return pontuados
      .sort((a, b) => b.pts - a.pts || a.p.descricao.localeCompare(b.p.descricao, 'pt-BR'))
      .slice(0, limite)
      .map((x) => x.p);
  }

  const produto = (fornecedorId, codigo) =>
    produtos(fornecedorId).find((p) => p.codigo === String(codigo).trim()) || null;

  /** Última compra do item com o fornecedor até a data (inclusive). */
  function ultimaCompra(fornecedorId, codigo, ateData) {
    return compras(fornecedorId).find((c) => c.codigo === codigo && (!ateData || c.data <= ateData)) || null;
  }

  /** Consulta o nome de um código de fornecedor no SISMOURA. */
  const buscarFornecedor = (codigo) => pegarJSON(`api/fornecedor/${encodeURIComponent(String(codigo).trim())}`);

  return {
    iniciar, info: () => info, subscribe, carregar, garantir, situacao,
    compras, produtos, produto, buscarProdutos, ultimaCompra, buscarFornecedor,
  };
})();
