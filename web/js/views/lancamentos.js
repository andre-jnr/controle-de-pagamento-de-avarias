/* ==========================================================================
   Telas: Avarias e Abatimentos
   As duas usam o mesmo formulário (data, fornecedor, item, quantidade,
   valor unitário e valor total) e a mesma lista; muda só o tipo.
   O item é escolhido entre os produtos que o fornecedor já entregou
   (vindos do SISMOURA) e o preço sugerido é o da última compra.
   ========================================================================== */
App.views = App.views || {};

App.views.lancamentos = (() => {
  const U = App.utils;
  const S = App.store;
  const SM = App.sismoura;
  const P = App.periodo;
  const UI = App.ui;
  const { esc, money } = U;

  const CONFIG = {
    avaria: {
      tom: 'avaria',
      formTitulo: 'Nova avaria',
      editTitulo: 'Editando avaria',
      descricao: 'Registre o que deu de avaria. O valor entra no saldo a receber do fornecedor.',
      botao: 'Lançar avaria',
      unitLabel: 'Valor unitário <em>da época</em>',
      listaTitulo: 'Avarias lançadas',
      obsPlaceholder: 'Ex.: caixa amassada, produto passado…',
      vazio: ['Nenhuma avaria neste período', 'Use o formulário acima para lançar a primeira.'],
      rotulo: 'Avaria',
      a: 'a',
      arquivo: 'avarias',
    },
    abatimento: {
      tom: 'abatimento',
      formTitulo: 'Novo abatimento',
      editTitulo: 'Editando abatimento',
      descricao: 'Registre os produtos que o fornecedor entregou para abater a avaria.',
      botao: 'Lançar abatimento',
      unitLabel: 'Valor unitário <em>quando pagou</em>',
      listaTitulo: 'Abatimentos recebidos',
      obsPlaceholder: 'Ex.: nota 1234, entregue junto com o pedido…',
      vazio: ['Nenhum abatimento neste período', 'Quando o fornecedor pagar a avaria em produtos, lance aqui.'],
      rotulo: 'Abatimento',
      a: 'o',
      arquivo: 'abatimentos',
    },
  };

  function criar(tipo) {
    const cfg = CONFIG[tipo];
    let el;
    let ctx;
    let form;
    let editId = null;
    let selecionado = null;
    let periodo = 'periodo'; // 'periodo' (o do topo) ou 'tudo'
    let busca = '';
    let ultimaData = U.today();
    let busca_ac = null;
    let precoAuto = false; // valor unitário veio da última compra (some ao trocar o item)

    /* ---------- Montagem ---------- */
    function mount(container, c) {
      el = container;
      ctx = c;
      el.innerHTML = `
        <div class="stack">
          <form class="card form-card tone-${cfg.tom}" autocomplete="off" novalidate>
            <div class="card-head">
              <div class="card-head-row">
                <div class="card-title"><span class="dot"></span><h2 data-ref="titulo">${cfg.formTitulo}</h2></div>
                <span class="saldo-chip" data-ref="saldo"></span>
              </div>
              <p class="card-sub">${cfg.descricao}</p>
            </div>
            <div class="form-grid">
              <label class="field f-data"><span>Data</span><input type="date" name="data" max="${U.today()}" required></label>
              <label class="field f-forn"><span>Fornecedor</span><select name="fornecedorId" required></select></label>
              <div class="field f-item">
                <span>Item <em>· código ou nome</em></span>
                <div class="ac-wrap">
                  <span class="ac-icon">${UI.icon('search')}</span>
                  <input type="text" name="produto" placeholder="Digite o código ou o nome do produto" spellcheck="false">
                </div>
                <small class="hint" data-ref="hint"></small>
              </div>
              <label class="field f-qtd"><span>Quantidade</span><input type="text" inputmode="decimal" name="quantidade" placeholder="0"></label>
              <label class="field f-unit"><span>${cfg.unitLabel}</span>
                <div class="input-affix"><i>R$</i><input type="text" inputmode="decimal" name="valorUnitario" placeholder="0,00"></div>
              </label>
              <div class="field f-total"><span>Valor total</span><output class="total-out num" data-ref="total">R$ 0,00</output></div>
              <div class="aviso-forn" data-ref="aviso" hidden></div>
              <label class="field f-obs"><span>Observação <em>· opcional</em></span><input type="text" name="obs" placeholder="${esc(cfg.obsPlaceholder)}"></label>
            </div>
            <div class="form-actions">
              <button type="button" class="btn btn-ghost" data-ref="cancelar" hidden>Cancelar edição</button>
              <button type="submit" class="btn btn-primary">${UI.icon('check')} <span data-ref="botao">${cfg.botao}</span></button>
            </div>
          </form>

          <div class="card">
            <div class="toolbar">
              <div class="toolbar-left">
                <h2 class="card-h">${cfg.listaTitulo}</h2>
                <span class="pill" data-ref="contagem"></span>
              </div>
              <div class="toolbar-right">
                <div class="search">${UI.icon('search')}<input type="search" data-ref="busca" placeholder="Filtrar por item, código ou obs."></div>
                <div class="segmented sm" data-ref="periodo">
                  <button type="button" data-v="periodo" data-ref="rotulo-periodo">Período selecionado</button>
                  <button type="button" data-v="tudo">Todo o histórico</button>
                </div>
                <button type="button" class="btn btn-ghost btn-sm" data-ref="csv">${UI.icon('download')} Exportar</button>
              </div>
            </div>
            <div data-ref="tabela"></div>
          </div>
        </div>`;

      form = el.querySelector('form');
      ligarEventos();
      preencherFornecedores();
      limparForm(true);
      SM.garantir('todos'); // todos os fornecedores: para avisar quando o item é de outro
      mostrarSaldo();
      atualizarPeriodo();
      desenharTabela();
    }

    const ref = (nome) => el.querySelector(`[data-ref="${nome}"]`);

    function update(c) {
      ctx = c;
      const antes = form.elements.fornecedorId.value;
      preencherFornecedores();
      if (!editId && ctx.fornecedorId !== 'todos') form.elements.fornecedorId.value = ctx.fornecedorId;
      if (form.elements.fornecedorId.value !== antes) trocarFornecedor();
      SM.garantir('todos');
      if (selecionado && !ref('hint').querySelector('[data-usar]') && !ref('hint').textContent) mostrarReferencia(true);
      else verificarFornecedor();
      busca_ac?.redesenhar();
      mostrarSaldo();
      atualizarPeriodo();
      desenharTabela();
    }

    /** Saldo de avaria a receber do fornecedor escolhido no formulário (até o mês atual). */
    function mostrarSaldo() {
      const fid = form.elements.fornecedorId.value;
      const f = S.fornecedor(fid);
      if (!f) { ref('saldo').textContent = ''; return; }
      ref('saldo').innerHTML = `Saldo a receber de ${esc(f.nome)}: <strong class="num">${money(S.saldoAtual(fid))}</strong>`;
      // não deixa escolher data de período já fechado
      const fechado = S.fechadoAte(fid);
      form.elements.data.min = fechado ? U.addDays(fechado, 1) : '';
    }

    /** Ao trocar o fornecedor do formulário, o item escolhido precisa ser dele. */
    function trocarFornecedor() {
      const f = form.elements;
      SM.carregar(f.fornecedorId.value);
      if (selecionado && !SM.produto(f.fornecedorId.value, selecionado.codigo) && SM.situacao(f.fornecedorId.value).estado === 'ok') {
        selecionado = null;
        f.produto.value = '';
        f.produto.closest('.ac-wrap').classList.remove('selected');
        ref('hint').textContent = '';
      } else {
        mostrarReferencia();
      }
      mostrarSaldo();
    }

    function textoSemProduto() {
      const fid = form.elements.fornecedorId.value;
      const nome = S.fornecedor(fid)?.nome || 'o fornecedor';
      const sit = SM.situacao(fid);
      if (sit.estado === 'sem-codigo') return `${nome} não tem código SISMOURA. Configure em Fornecedores e dados.`;
      if (sit.estado === 'carregando') return 'Carregando produtos do SISMOURA…';
      if (sit.estado === 'erro') return sit.erro;
      return `Nenhum produto entregue por ${nome} com esse código ou nome.`;
    }

    function preencherFornecedores() {
      const sel = form.elements.fornecedorId;
      const atual = sel.value;
      sel.innerHTML = S.fornecedores().map((f) => `<option value="${esc(f.id)}">${esc(f.nome)}</option>`).join('');
      if (atual && S.fornecedor(atual)) sel.value = atual;
      else if (ctx.fornecedorId !== 'todos') sel.value = ctx.fornecedorId;
    }

    /* ---------- Eventos ---------- */
    function ligarEventos() {
      const f = form.elements;

      busca_ac = UI.autocomplete(f.produto, {
        buscar: (q) => SM.buscarProdutos(f.fornecedorId.value, q, 8),
        onSelect: (p) => definirItem(p, true),
        vazio: textoSemProduto,
      });

      f.produto.addEventListener('input', () => {
        if (selecionado) { selecionado = null; f.produto.closest('.ac-wrap').classList.remove('selected'); }
        if (precoAuto) { f.valorUnitario.value = ''; precoAuto = false; calcularTotal(); }
        ref('hint').textContent = '';
        verificarFornecedor();
      });
      // Se o usuário digitou o código exato e saiu do campo, seleciona sozinho.
      f.produto.addEventListener('change', () => {
        if (selecionado) return;
        const p = SM.produto(f.fornecedorId.value, f.produto.value);
        if (p) definirItem(p, false);
      });
      f.produto.addEventListener('dblclick', () => { if (selecionado) f.produto.select(); });

      f.quantidade.addEventListener('input', calcularTotal);
      f.valorUnitario.addEventListener('input', () => { precoAuto = false; calcularTotal(); });
      f.valorUnitario.addEventListener('blur', () => {
        if (f.valorUnitario.value.trim()) f.valorUnitario.value = U.toInput(U.parseNum(f.valorUnitario.value));
      });
      f.data.addEventListener('change', mostrarReferencia);
      f.fornecedorId.addEventListener('change', trocarFornecedor);

      form.querySelectorAll('input, select').forEach((i) =>
        i.addEventListener('input', () => i.closest('.field')?.classList.remove('invalid')));

      form.addEventListener('submit', (e) => { e.preventDefault(); salvar(); });
      form.addEventListener('keydown', (e) => { if (e.key === 'Escape' && editId && !e.defaultPrevented) limparForm(true); });
      ref('aviso').addEventListener('click', (e) => {
        const b = e.target.closest('[data-trocar]');
        if (!b) return;
        f.fornecedorId.value = b.dataset.trocar;
        trocarFornecedor();
        UI.toast(`Fornecedor trocado para ${S.fornecedor(b.dataset.trocar)?.nome}.`);
      });
      ref('cancelar').addEventListener('click', () => limparForm(true));

      ref('busca').addEventListener('input', U.debounce((e) => { busca = e.target.value; desenharTabela(); }));
      ref('periodo').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-v]');
        if (!b) return;
        periodo = b.dataset.v;
        atualizarPeriodo();
        desenharTabela();
      });
      ref('csv').addEventListener('click', exportar);

      ref('tabela').addEventListener('click', async (e) => {
        const b = e.target.closest('button[data-acao]');
        if (!b) return;
        const l = S.lancamento(b.dataset.id);
        if (!l) return;
        if (S.travado(l.fornecedorId, l.data)) { UI.toast('Lançamento de período já fechado.', 'error'); return; }
        if (b.dataset.acao === 'editar') editar(l);
        if (b.dataset.acao === 'excluir') {
          if (editId === l.id) limparForm(true);
          const copia = { ...l };
          S.removeLancamento(l.id);
          UI.toast(`${cfg.rotulo} de ${l.descricao} excluíd${cfg.a}.`, 'ok', {
            acao: { texto: 'Desfazer', fn: () => { S.restaurarLancamento(copia); UI.toast(`${cfg.rotulo} restaurad${cfg.a}.`); } },
          });
        }
      });
    }

    function atualizarPeriodo() {
      ref('periodo').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.v === periodo));
      ref('rotulo-periodo').textContent = ctx.modo === 'mes' ? 'Mês selecionado' : 'Período selecionado';
    }

    /* ---------- Item e preço de referência ---------- */
    function definirItem(p, focarQtd) {
      selecionado = { codigo: p.codigo, descricao: p.descricao, unidade: p.unidade || '' };
      const f = form.elements;
      f.produto.value = `${p.codigo} — ${p.descricao}`;
      f.produto.closest('.ac-wrap').classList.add('selected');
      f.produto.closest('.field').classList.remove('invalid');
      mostrarReferencia(true);
      if (focarQtd) f.quantidade.focus();
    }

    /** Mostra a última compra do item com o fornecedor e usa como sugestão de preço. */
    function mostrarReferencia(preencher = false) {
      const hint = ref('hint');
      verificarFornecedor();
      if (!selecionado) { hint.textContent = ''; return; }
      const f = form.elements;
      const fid = f.fornecedorId.value;
      const un = selecionado.unidade ? ` · ${esc(selecionado.unidade)}` : '';
      if (SM.situacao(fid).estado === 'carregando') { hint.textContent = ''; return; }
      const compra = SM.ultimaCompra(fid, selecionado.codigo, f.data.value || undefined);
      if (!compra) {
        hint.innerHTML = `Sem compra deste item com ${esc(S.fornecedor(fid)?.nome || 'o fornecedor')} até a data${un}.`;
        return;
      }
      const texto = `Última compra: <strong>${money(compra.valorUnitario)}</strong> em ${U.fmtDate(compra.data)} (NF ${esc(compra.nota)})${un}`;

      if (preencher === true && !f.valorUnitario.value.trim()) {
        f.valorUnitario.value = U.toInput(compra.valorUnitario);
        precoAuto = true;
        calcularTotal();
        hint.innerHTML = `${texto} · preço preenchido`;
      } else {
        hint.innerHTML = `${texto} · <button type="button" data-usar>usar este preço</button>`;
        hint.querySelector('[data-usar]').addEventListener('click', () => {
          f.valorUnitario.value = U.toInput(compra.valorUnitario);
          precoAuto = true;
          calcularTotal();
        });
      }
    }

    /**
     * Avaria: avisa quando a última compra do item (entre os fornecedores cadastrados)
     * não foi do fornecedor escolhido. Devolve a compra de outro fornecedor, ou null.
     */
    function verificarFornecedor() {
      const aviso = ref('aviso');
      const f = form.elements;
      const fid = f.fornecedorId.value;
      if (tipo !== 'avaria' || !selecionado || SM.situacao('todos').estado === 'carregando') { aviso.hidden = true; return null; }
      const ultima = SM.ultimaCompra('todos', selecionado.codigo, f.data.value || undefined);
      if (!ultima || ultima.fornecedorId === fid) { aviso.hidden = true; return null; }
      const outro = S.fornecedor(ultima.fornecedorId)?.nome || 'outro fornecedor';
      const doEscolhido = SM.ultimaCompra(fid, selecionado.codigo, f.data.value || undefined);
      aviso.innerHTML = `${UI.icon('alert')}<div>
          A última compra de <strong>${esc(selecionado.descricao)}</strong> foi de <strong>${esc(outro)}</strong>
          em ${U.fmtDate(ultima.data)} (NF ${esc(ultima.nota)}), não de ${esc(S.fornecedor(fid)?.nome || '')}${doEscolhido ? ` (última dele: ${U.fmtDate(doEscolhido.data)})` : ''}.
          Confira de quem é a avaria.
        </div>
        <button type="button" class="btn btn-sm btn-ghost" data-trocar="${esc(ultima.fornecedorId)}">Trocar para ${esc(outro)}</button>`;
      aviso.hidden = false;
      return ultima;
    }

    /** Já existe lançamento igual (mesmo dia, fornecedor, item e quantidade)? */
    function duplicado(dados) {
      return S.lancamentos({ tipo, fornecedorId: dados.fornecedorId, mes: dados.data.slice(0, 7) })
        .find((l) => l.id !== editId && l.data === dados.data && l.codigo === dados.codigo && l.quantidade === dados.quantidade);
    }

    function calcularTotal() {
      const f = form.elements;
      const total = U.round2(U.parseNum(f.quantidade.value) * U.parseNum(f.valorUnitario.value));
      ref('total').textContent = money(total);
      return total;
    }

    /* ---------- Salvar / editar ---------- */
    async function salvar() {
      const f = form.elements;
      const qtd = U.parseNum(f.quantidade.value);
      const unit = U.parseNum(f.valorUnitario.value);
      if (!selecionado) {
        const p = SM.produto(f.fornecedorId.value, f.produto.value);
        if (p) definirItem(p, false);
      }

      const erros = [];
      const marcar = (campo, msg) => { campo.closest('.field').classList.add('invalid'); erros.push([campo, msg]); };
      if (!f.data.value) marcar(f.data, 'Informe a data.');
      else if (f.data.value > U.today()) marcar(f.data, 'A data não pode ser no futuro.');
      else if (S.travado(f.fornecedorId.value, f.data.value)) {
        marcar(f.data, `${S.fornecedor(f.fornecedorId.value)?.nome} já está fechado até ${U.fmtDate(S.fechadoAte(f.fornecedorId.value))}. Use uma data depois disso ou desfaça o fechamento.`);
      }
      if (!f.fornecedorId.value) marcar(f.fornecedorId, 'Escolha o fornecedor.');
      if (!selecionado) marcar(f.produto, 'Escolha um item da lista (pesquise pelo código ou nome).');
      if (qtd <= 0) marcar(f.quantidade, 'Informe a quantidade.');
      if (unit <= 0) marcar(f.valorUnitario, 'Informe o valor unitário.');
      if (erros.length) {
        UI.toast(erros[0][1], 'error');
        erros[0][0].focus();
        return;
      }

      const dados = {
        tipo,
        data: f.data.value,
        fornecedorId: f.fornecedorId.value,
        codigo: selecionado.codigo,
        descricao: selecionado.descricao,
        unidade: selecionado.unidade,
        quantidade: qtd,
        valorUnitario: unit,
        valorTotal: U.round2(qtd * unit),
        obs: f.obs.value.trim(),
      };

      // confirmações: item de outro fornecedor e lançamento repetido
      const deOutro = verificarFornecedor();
      if (deOutro && !editId) {
        const ok = await UI.confirmar({
          titulo: `Lançar avaria para ${S.fornecedor(dados.fornecedorId)?.nome}?`,
          mensagem: `A última compra de <strong>${esc(dados.descricao)}</strong> foi de <strong>${esc(S.fornecedor(deOutro.fornecedorId)?.nome || '')}</strong> em ${U.fmtDate(deOutro.data)}.`,
          confirmar: 'Lançar mesmo assim',
          perigo: false,
        });
        if (!ok) return;
      }
      const igual = duplicado(dados);
      if (igual) {
        const ok = await UI.confirmar({
          titulo: 'Lançamento repetido?',
          mensagem: `Já existe ${cfg.rotulo.toLowerCase()} de <strong>${esc(igual.descricao)}</strong> com ${U.qty(igual.quantidade)} ${esc(igual.unidade || '')} em ${U.fmtDate(igual.data)} para este fornecedor.`,
          confirmar: 'Lançar mesmo assim',
          perigo: false,
        });
        if (!ok) return;
      }

      ultimaData = dados.data;
      const fora = periodo === 'periodo' && !P.contem(dados.fornecedorId, dados.data, ctx);
      if (editId) {
        S.updateLancamento(editId, dados);
        UI.toast('Alteração salva.');
      } else {
        S.addLancamento(dados);
        UI.toast(fora
          ? `${cfg.rotulo} lançad${cfg.a} em ${U.fmtDate(dados.data)} (fora do período exibido).`
          : `${cfg.rotulo} de ${money(dados.valorTotal)} lançad${cfg.a}.`);
      }
      limparForm(false);
      f.produto.focus();
    }

    function editar(l) {
      editId = l.id;
      const f = form.elements;
      f.data.value = l.data;
      f.fornecedorId.value = l.fornecedorId;
      f.quantidade.value = U.toInput(l.quantidade, 0);
      f.valorUnitario.value = U.toInput(l.valorUnitario);
      f.obs.value = l.obs || '';
      definirItem({ codigo: l.codigo, descricao: l.descricao, unidade: l.unidade }, false);
      calcularTotal();
      form.classList.add('editing');
      ref('titulo').textContent = cfg.editTitulo;
      ref('botao').textContent = 'Salvar alteração';
      ref('cancelar').hidden = false;
      desenharTabela();
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => f.quantidade.focus({ preventScroll: true }), 300);
    }

    /** completo = também volta data e fornecedor ao padrão. */
    function limparForm(completo) {
      const f = form.elements;
      const estavaEditando = !!editId;
      editId = null;
      selecionado = null;
      precoAuto = false;
      f.produto.value = '';
      f.produto.closest('.ac-wrap').classList.remove('selected');
      f.quantidade.value = '';
      f.valorUnitario.value = '';
      f.obs.value = '';
      ref('hint').textContent = '';
      ref('aviso').hidden = true;
      form.querySelectorAll('.invalid').forEach((x) => x.classList.remove('invalid'));
      if (completo || estavaEditando) {
        if (ctx.modo === 'mes') {
          f.data.value = ultimaData.startsWith(ctx.mes) ? ultimaData : (U.today().startsWith(ctx.mes) ? U.today() : `${ctx.mes}-01`);
        } else {
          f.data.value = ultimaData;
        }
        if (ctx.fornecedorId !== 'todos') f.fornecedorId.value = ctx.fornecedorId;
      }
      form.classList.remove('editing');
      ref('titulo').textContent = cfg.formTitulo;
      ref('botao').textContent = cfg.botao;
      ref('cancelar').hidden = true;
      calcularTotal();
      if (estavaEditando) desenharTabela();
    }

    /* ---------- Lista ---------- */
    function itensFiltrados() {
      const lista = S.lancamentos({ tipo, fornecedorId: ctx.fornecedorId, busca });
      return periodo === 'tudo' ? lista : lista.filter((l) => P.contem(l.fornecedorId, l.data, ctx));
    }

    function desenharTabela() {
      const itens = itensFiltrados();
      const todos = ctx.fornecedorId === 'todos';
      const total = itens.reduce((s, l) => s + (Number(l.valorTotal) || 0), 0);
      ref('contagem').textContent = `${itens.length} lançamento${itens.length === 1 ? '' : 's'}`;

      if (!itens.length) {
        const [titulo, texto] = busca ? ['Nada encontrado', 'Tente outro termo de busca.'] : cfg.vazio;
        ref('tabela').innerHTML = UI.vazio(tipo, titulo, texto);
        return;
      }

      const linhas = itens.map((l) => `
        <tr class="${l.id === editId ? 'is-current' : ''} ${S.travado(l.fornecedorId, l.data) ? 'travada' : ''}">
          <td class="num">${U.fmtDate(l.data)}</td>
          ${todos ? `<td>${esc(S.fornecedor(l.fornecedorId)?.nome || '—')}</td>` : ''}
          <td class="code">${esc(l.codigo)}</td>
          <td class="item">${esc(l.descricao)}</td>
          <td class="r num">${U.qty(l.quantidade)} <span class="muted">${esc(l.unidade || '')}</span></td>
          <td class="r num">${money(l.valorUnitario)}</td>
          <td class="r num"><strong>${money(l.valorTotal)}</strong></td>
          <td class="obs" title="${esc(l.obs || '')}">${esc(l.obs || '')}</td>
          <td>
            <div class="row-actions">${S.travado(l.fornecedorId, l.data)
              ? `<span class="icon-btn trava" title="Enviado no fechamento até ${U.fmtDate(S.fechadoAte(l.fornecedorId))}. Para alterar, desfaça o fechamento.">${UI.icon('cadeado')}</span>`
              : `<button type="button" class="icon-btn" data-acao="editar" data-id="${l.id}" aria-label="Editar" title="Editar">${UI.icon('edit')}</button>
              <button type="button" class="icon-btn danger" data-acao="excluir" data-id="${l.id}" aria-label="Excluir" title="Excluir">${UI.icon('trash')}</button>`}
            </div>
          </td>
        </tr>`).join('');

      ref('tabela').innerHTML = `
        <div class="table-wrap">
          <table class="table">
            <thead><tr>
              <th>Data</th>${todos ? '<th>Fornecedor</th>' : ''}<th>Código</th><th>Item</th>
              <th class="r">Quantidade</th><th class="r">Valor unitário</th><th class="r">Valor total</th><th>Observação</th><th></th>
            </tr></thead>
            <tbody>${linhas}</tbody>
            <tfoot><tr>
              <td colspan="${todos ? 6 : 5}">Total ${periodo === 'periodo' ? P.rotuloTotal(ctx) : 'do histórico'}</td>
              <td class="r num">${money(total)}</td><td colspan="2"></td>
            </tr></tfoot>
          </table>
        </div>`;
    }

    function exportar() {
      const itens = itensFiltrados();
      if (!itens.length) { UI.toast('Não há lançamentos para exportar.', 'error'); return; }
      const linhas = [['Data', 'Fornecedor', 'Código', 'Item', 'Unidade', 'Quantidade', 'Valor unitário', 'Valor total', 'Observação']];
      itens.forEach((l) => linhas.push([U.fmtDate(l.data), S.fornecedor(l.fornecedorId)?.nome || '', l.codigo, l.descricao,
        l.unidade || '', l.quantidade, l.valorUnitario, l.valorTotal, l.obs || '']));
      const sufixo = periodo === 'periodo' ? P.sufixoArquivo(ctx) : 'historico';
      const forn = ctx.fornecedorId === 'todos' ? 'todos' : ctx.fornecedorId;
      U.download(`${cfg.arquivo}-${forn}-${sufixo}.csv`, U.toCSV(linhas), 'text/csv');
    }

    /** Há algo digitado e não lançado? (avisa antes de sair da tela) */
    const pendente = () => !!form && (!!editId || !!selecionado || !!form.elements.quantidade.value.trim());

    return { mount, update, pendente };
  }

  return { criar };
})();
