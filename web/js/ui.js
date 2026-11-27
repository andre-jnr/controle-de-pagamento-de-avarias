/* ==========================================================================
   UI: ícones, avisos (toast), janelas (modal) e busca de produtos
   ========================================================================== */
App.ui = (() => {
  const { esc } = App.utils;

  const ICONES = {
    painel: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    avaria: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    abatimento: '<path d="M4 2v20l3-2 3 2 2-1.5L14 22l3-2 3 2V2l-3 2-3-2-2 1.5L10 2 7 4z"/><path d="m9 12 2 2 4-4"/>',
    compra: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 2h2.5l2.7 12.4a2 2 0 0 0 2 1.6h9.6a2 2 0 0 0 2-1.6L22 7H5.2"/>',
    produto: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    fornecedor: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    saldo: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20M16 15h2"/>',
    inicio: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    chevronL: '<path d="m15 18-6-6 6-6"/>',
    chevronR: '<path d="m9 18 6-6-6-6"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 15V3M7 8l5-5 5 5M5 21h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    print: '<path d="M6 9V2h12v7"/><rect x="6" y="14" width="12" height="8" rx="1"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>',
    fechamento: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',
    cadeado: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    enviar: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    painelLateral: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/><path d="m16 15-3-3 3-3"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  };

  const icon = (nome, cls = '') =>
    `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[nome] || ''}</svg>`;

  /* ---------------- Toast ---------------- */
  /**
   * toast('Texto') · toast('Erro', 'error') · toast('Excluído.', 'ok', { acao: { texto: 'Desfazer', fn } })
   */
  function toast(msg, tipo = 'ok', { acao, duracao } = {}) {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = `toast ${tipo}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `${icon(tipo === 'error' ? 'alert' : 'check')}<span>${esc(msg)}</span>`;
    let timer;
    const sair = () => {
      clearTimeout(timer);
      if (el.classList.contains('leaving')) return;
      el.classList.add('leaving');
      el.addEventListener('animationend', () => el.remove(), { once: true });
      setTimeout(() => el.remove(), 400);
    };
    if (acao) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'toast-acao';
      b.textContent = acao.texto;
      b.addEventListener('click', () => { acao.fn(); sair(); });
      el.appendChild(b);
    }
    // enquanto o mouse estiver em cima, o aviso não some
    const agendar = () => { timer = setTimeout(sair, duracao || (acao ? 7000 : tipo === 'error' ? 4200 : 2800)); };
    el.addEventListener('mouseenter', () => clearTimeout(timer));
    el.addEventListener('mouseleave', agendar);
    root.appendChild(el);
    // no máximo 3 avisos na tela
    while (root.children.length > 3) root.firstElementChild.remove();
    agendar();
  }

  /* ---------------- Modal ---------------- */
  /**
   * modal({ titulo, corpo (html), acoes: [{ texto, classe, acao(fechar, el) }], tamanho, aoAbrir(el, fechar) })
   */
  function modal({ titulo, corpo, acoes = [], tamanho = '', aoAbrir }) {
    const root = document.getElementById('modal-root');
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal ${tamanho}" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
        <div class="modal-head">
          <h3>${esc(titulo)}</h3>
          <button type="button" class="icon-btn" data-fechar aria-label="Fechar">${icon('x')}</button>
        </div>
        <div class="modal-body">${corpo}</div>
        <div class="modal-foot"></div>
      </div>`;
    const foot = overlay.querySelector('.modal-foot');
    const anterior = document.activeElement;

    let fechado = false;
    function fechar() {
      if (fechado) return;
      fechado = true;
      document.removeEventListener('keydown', onKey);
      overlay.classList.add('closing');
      overlay.addEventListener('animationend', () => overlay.remove(), { once: true });
      setTimeout(() => overlay.remove(), 300);
      anterior?.focus?.();
    }
    function onKey(e) { if (e.key === 'Escape') fechar(); }

    acoes.forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn ${a.classe || 'btn-ghost'}`;
      b.innerHTML = a.texto;
      b.addEventListener('click', () => (a.acao ? a.acao(fechar, overlay) : fechar()));
      foot.appendChild(b);
    });

    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) fechar(); });
    overlay.querySelector('[data-fechar]').addEventListener('click', fechar);
    document.addEventListener('keydown', onKey);
    root.appendChild(overlay);

    aoAbrir?.(overlay, fechar);
    const foco = overlay.querySelector('[autofocus], .modal-body input, .modal-body select, .modal-body textarea') || foot.lastElementChild;
    setTimeout(() => foco?.focus(), 30);
    return { fechar, el: overlay };
  }

  function confirmar({ titulo, mensagem, confirmar: textoOk = 'Excluir', perigo = true }) {
    return new Promise((resolve) => {
      let resposta = false;
      const m = modal({
        titulo,
        corpo: `<p>${mensagem}</p>`,
        acoes: [
          { texto: 'Cancelar', classe: 'btn-ghost', acao: (fechar) => fechar() },
          { texto: textoOk, classe: perigo ? 'btn-danger' : 'btn-primary', acao: (fechar) => { resposta = true; fechar(); } },
        ],
      });
      const obs = new MutationObserver(() => {
        if (!m.el.isConnected || m.el.classList.contains('closing')) { obs.disconnect(); resolve(resposta); }
      });
      obs.observe(m.el, { attributes: true, attributeFilter: ['class'] });
    });
  }

  /* ---------------- Busca de produtos (autocompletar) ---------------- */
  /**
   * Liga um campo de texto à lista de produtos.
   * buscar(texto) devolve os produtos; onSelect(produto) é chamado ao escolher.
   * vazio() devolve o texto mostrado quando nada é encontrado (ex.: "carregando…").
   */
  function autocomplete(input, { buscar, onSelect, vazio: textoVazio = () => 'Nenhum produto encontrado.' }) {
    const wrap = input.closest('.ac-wrap');
    const lista = document.createElement('div');
    lista.className = 'ac-list';
    lista.setAttribute('role', 'listbox');
    lista.hidden = true;
    wrap.appendChild(lista);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');

    let opcoes = [];
    let ativo = 0;

    function esconder() { lista.hidden = true; input.setAttribute('aria-expanded', 'false'); }

    function desenhar() {
      const q = input.value.trim();
      if (!q || wrap.classList.contains('selected')) { esconder(); return; }
      opcoes = buscar(q).map((p) => ({ tipo: 'produto', p }));
      ativo = Math.min(ativo, opcoes.length - 1);
      if (ativo < 0) ativo = 0;

      let html = opcoes.map((o, i) => `
        <div class="ac-item ${i === ativo ? 'active' : ''}" data-i="${i}" role="option">
          <span class="ac-code">${esc(o.p.codigo)}</span>
          <span class="ac-desc">${esc(o.p.descricao)}</span>
          ${o.p.unidade ? `<span class="ac-un">${esc(o.p.unidade)}</span>` : ''}
        </div>`).join('');
      if (!opcoes.length) html = `<div class="ac-empty">${esc(textoVazio(q))}</div>`;
      lista.innerHTML = html;
      lista.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      lista.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
    }

    function escolher(i) {
      const o = opcoes[i];
      if (!o) return;
      esconder();
      onSelect(o.p);
    }

    input.addEventListener('input', () => { ativo = 0; desenhar(); });
    input.addEventListener('focus', desenhar);
    input.addEventListener('blur', () => setTimeout(esconder, 120));
    input.addEventListener('keydown', (e) => {
      // Tab com texto digitado e nada escolhido: pega a sugestão em destaque (a primeira)
      if (e.key === 'Tab' && !e.shiftKey) {
        if (!wrap.classList.contains('selected') && input.value.trim()) {
          desenhar();
          if (opcoes.length) { e.preventDefault(); escolher(ativo); }
        }
        return;
      }
      if (lista.hidden) {
        if (e.key === 'ArrowDown') { desenhar(); e.preventDefault(); }
        return;
      }
      if (e.key === 'ArrowDown') { ativo = (ativo + 1) % opcoes.length; desenhar(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { ativo = (ativo - 1 + opcoes.length) % opcoes.length; desenhar(); e.preventDefault(); }
      else if (e.key === 'Enter') { if (opcoes.length) { escolher(ativo); e.preventDefault(); } }
      else if (e.key === 'Escape') { esconder(); e.stopPropagation(); }
    });
    lista.addEventListener('mousedown', (e) => {
      const item = e.target.closest('[data-i]');
      if (!item) return;
      e.preventDefault();
      escolher(Number(item.dataset.i));
    });

    return { fechar: esconder, redesenhar: () => { if (document.activeElement === input) desenhar(); } };
  }

  function vazio(iconeNome, titulo, texto) {
    return `<div class="empty"><div class="empty-ico">${icon(iconeNome)}</div><strong>${esc(titulo)}</strong><span>${texto}</span></div>`;
  }

  return { icon, toast, modal, confirmar, autocomplete, vazio };
})();
