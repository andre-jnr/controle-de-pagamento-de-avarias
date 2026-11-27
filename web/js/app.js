/* ==========================================================================
   App: navegação entre telas e filtros globais (fornecedor e mês)
   ========================================================================== */
(() => {
  const U = App.utils;
  const S = App.store;
  const UI = App.ui;

  const PREFS_KEY = 'controle-avarias:preferencias';

  const ROTAS = {
    painel: { titulo: 'Painel de avarias', sobre: 'Visão geral', criar: () => App.views.painel.criar() },
    avarias: { titulo: 'Avarias', sobre: 'Inclusão', criar: () => App.views.lancamentos.criar('avaria') },
    abatimentos: { titulo: 'Abatimentos', sobre: 'Pagamento do fornecedor', criar: () => App.views.lancamentos.criar('abatimento') },
    compras: { titulo: 'Histórico de compras', sobre: 'SISMOURA · notas de entrada', criar: () => App.views.compras.criar() },
    produtos: { titulo: 'Produtos do fornecedor', sobre: 'SISMOURA · o que o fornecedor entrega', criar: () => App.views.produtos.criar(), semMes: true },
    config: { titulo: 'Fornecedores e dados', sobre: 'Configurações', criar: () => App.views.config.criar(), semFiltros: true },
  };

  const filtro = { fornecedorId: 'todos', mes: U.currentMonth() };
  try { Object.assign(filtro, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')); } catch { /* ignora */ }

  const $ = (id) => document.getElementById(id);
  let tela = null;

  function validarFiltro() {
    if (filtro.fornecedorId !== 'todos' && !S.fornecedor(filtro.fornecedorId)) filtro.fornecedorId = 'todos';
    if (!/^\d{4}-\d{2}$/.test(filtro.mes)) filtro.mes = U.currentMonth();
  }

  function desenharFiltros() {
    validarFiltro();
    const opcoes = [{ id: 'todos', nome: 'Todos' }, ...S.fornecedores()];
    $('filtro-fornecedor').innerHTML = opcoes.map((f) => `
      <button type="button" role="tab" data-id="${U.esc(f.id)}" class="${f.id === filtro.fornecedorId ? 'active' : ''}"
        aria-selected="${f.id === filtro.fornecedorId}">${U.esc(f.nome)}</button>`).join('');
    $('filtro-mes').value = filtro.mes;
  }

  /** Muda fornecedor e/ou mês e atualiza a tela atual. */
  App.setFiltro = (mudanca) => {
    Object.assign(filtro, mudanca);
    validarFiltro();
    localStorage.setItem(PREFS_KEY, JSON.stringify(filtro));
    desenharFiltros();
    tela?.update({ ...filtro });
  };

  let hashAtual = location.hash;

  async function navegar() {
    // alterações não salvas na tela atual: pergunta antes de sair
    if (tela?.pendente?.() && location.hash !== hashAtual) {
      const destino = location.hash;
      history.replaceState(null, '', hashAtual || '#/painel');
      const ok = await UI.confirmar({
        titulo: 'Sair sem salvar?',
        mensagem: 'Há informações digitadas nesta tela que ainda não foram salvas.',
        confirmar: 'Sair sem salvar',
      });
      if (!ok) return;
      history.replaceState(null, '', destino);
    }
    hashAtual = location.hash;
    fecharMenu();

    const nome = location.hash.replace(/^#\/?/, '') || 'painel';
    const rota = ROTAS[nome] || ROTAS.painel;

    document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === (ROTAS[nome] ? nome : 'painel')));
    $('page-title').textContent = rota.titulo;
    $('page-eyebrow').textContent = rota.sobre;
    $('filters').hidden = !!rota.semFiltros;
    document.querySelector('.month-picker').hidden = !!rota.semMes;
    document.title = `${rota.titulo} · Controle de Avarias`;

    const view = $('view');
    view.style.animation = 'none';
    void view.offsetWidth; // reinicia a animação de entrada
    view.style.animation = '';

    tela = rota.criar();
    tela.mount(view, { ...filtro });
    window.scrollTo({ top: 0 });
  }

  /* ---------- Menu lateral: recolher (telas grandes) e gaveta (telas pequenas) ---------- */
  const MENU_KEY = 'controle-avarias:menu-recolhido';
  const telaPequena = () => window.matchMedia('(max-width: 900px)').matches;

  function aplicarRecolhido(recolhido) {
    document.body.classList.toggle('menu-recolhido', recolhido);
    const b = $('recolher-menu');
    b.setAttribute('aria-label', recolhido ? 'Expandir menu' : 'Recolher menu');
    b.title = `${recolhido ? 'Expandir' : 'Recolher'} menu (Ctrl+B)`;
    b.setAttribute('aria-expanded', String(!recolhido));
  }
  function alternarRecolhido() {
    const recolhido = !document.body.classList.contains('menu-recolhido');
    localStorage.setItem(MENU_KEY, recolhido ? '1' : '0');
    aplicarRecolhido(recolhido);
  }
  function abrirMenu() {
    document.body.classList.add('menu-aberto');
    $('abrir-menu').setAttribute('aria-expanded', 'true');
    document.querySelector('#nav a.active, #nav a')?.focus({ preventScroll: true });
  }
  function fecharMenu() {
    document.body.classList.remove('menu-aberto');
    $('abrir-menu').setAttribute('aria-expanded', 'false');
  }

  // padrão: recolhido em telas médias, se a pessoa ainda não escolheu
  const pref = localStorage.getItem(MENU_KEY);
  aplicarRecolhido(pref === null ? window.innerWidth < 1200 : pref === '1');

  $('recolher-menu').innerHTML = UI.icon('painelLateral');
  $('abrir-menu').innerHTML = UI.icon('menu');
  $('recolher-menu').addEventListener('click', () => (telaPequena() ? fecharMenu() : alternarRecolhido()));
  $('abrir-menu').addEventListener('click', abrirMenu);
  $('sidebar-backdrop').addEventListener('click', fecharMenu);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('menu-aberto')) fecharMenu();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && !telaPequena()) { e.preventDefault(); alternarRecolhido(); }
  });
  window.matchMedia('(max-width: 900px)').addEventListener('change', fecharMenu);

  // fechar a aba com algo digitado e não salvo
  window.addEventListener('beforeunload', (e) => { if (tela?.pendente?.()) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- Inicialização ---------- */
  document.querySelectorAll('#nav a').forEach((a) => a.insertAdjacentHTML('afterbegin', UI.icon(a.dataset.icon)));
  $('mes-anterior').innerHTML = UI.icon('chevronL');
  $('mes-proximo').innerHTML = UI.icon('chevronR');

  $('filtro-fornecedor').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]');
    if (b) App.setFiltro({ fornecedorId: b.dataset.id });
  });
  $('filtro-mes').addEventListener('change', (e) => { if (e.target.value) App.setFiltro({ mes: e.target.value }); });
  $('mes-anterior').addEventListener('click', () => App.setFiltro({ mes: U.addMonths(filtro.mes, -1) }));
  $('mes-proximo').addEventListener('click', () => App.setFiltro({ mes: U.addMonths(filtro.mes, 1) }));

  // Qualquer alteração nos dados atualiza filtros e tela atual.
  S.subscribe(() => { desenharFiltros(); tela?.update({ ...filtro }); });
  App.sismoura.subscribe(() => tela?.update({ ...filtro }));

  // Se outra aba alterar os dados, recarrega para não sobrescrever.
  window.addEventListener('storage', (e) => { if (e.key && e.key.startsWith('controle-avarias:dados')) location.reload(); });

  window.addEventListener('hashchange', navegar);
  desenharFiltros();
  navegar();

  // Situação da conexão com o SISMOURA no rodapé do menu
  App.sismoura.iniciar().then((info) => {
    const pe = $('sidebar-status');
    const texto = info.online && info.configurado ? `SISMOURA · ${info.loja}`
      : info.online ? 'Banco não configurado (.env)' : 'Servidor desligado';
    pe.innerHTML = `<span class="status-dot ${info.online && info.configurado ? '' : 'off'}"></span><span class="nav-text">${U.esc(texto)}</span>`;
    pe.title = texto;
    // já busca os produtos de todos os fornecedores para o lançamento ficar instantâneo
    if (info.online) App.sismoura.garantir('todos');
  });
})();
