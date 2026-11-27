/* ==========================================================================
   Tela: Fornecedores e dados — código SISMOURA, saldo de implantação,
   backup e restauração

   Os fornecedores são editados juntos: "Salvar alterações" grava todos de
   uma vez, e nada do que foi digitado se perde quando a tela é atualizada.
   ========================================================================== */
App.views = App.views || {};

App.views.config = (() => {
  const U = App.utils;
  const S = App.store;
  const SM = App.sismoura;
  const UI = App.ui;
  const { esc } = U;

  const CAMPOS = ['codigoSismoura', 'nome', 'saldoInicial', 'mesInicio'];

  function linhaFornecedor(f) {
    return `
      <div class="forn-row-form" data-id="${esc(f.id)}">
        <div class="field">
          <span>Código SISMOURA</span>
          <input name="codigoSismoura" inputmode="numeric" value="${esc(f.codigoSismoura || '')}" placeholder="Ex.: 3563">
          <small class="hint" data-nome-sismoura></small>
        </div>
        <label class="field"><span>Nome no controle</span><input name="nome" value="${esc(f.nome)}"></label>
        <label class="field"><span>Saldo de implantação</span>
          <div class="input-affix"><i>R$</i><input name="saldoInicial" inputmode="decimal" value="${U.toInput(f.saldoInicial || 0)}"></div>
        </label>
        <label class="field"><span>Mês de início</span><input type="month" name="mesInicio" value="${esc(f.mesInicio || '')}"></label>
        <div class="row-actions" style="opacity:1">
          <button type="button" class="icon-btn danger" data-excluir title="Excluir fornecedor" aria-label="Excluir ${esc(f.nome)}">${UI.icon('trash')}</button>
        </div>
      </div>`;
  }

  function criar() {
    let el;
    let rascunho = {}; // id -> valores digitados e ainda não salvos

    const ref = (n) => el.querySelector(`[data-ref="${n}"]`);
    const campo = (linha, nome) => linha.querySelector(`[name="${nome}"]`);

    function mount(container) {
      el = container;
      el.innerHTML = `
        <div class="stack">
          <form class="card" data-ref="form-forn" novalidate>
            <div class="toolbar">
              <div class="toolbar-left"><h2 class="card-h">Fornecedores</h2><span class="pill" data-ref="qtd-forn"></span></div>
              <div class="toolbar-right"><button type="button" class="btn btn-ghost btn-sm" data-ref="novo">${UI.icon('plus')} Novo fornecedor</button></div>
            </div>
            <div style="padding:16px 20px 4px">
              <div class="note">${UI.icon('info')}<div>
                <strong>Código SISMOURA:</strong> o código do fornecedor no sistema Moura (unidade ${esc(SM.info().loja || 'configurada no .env')}).
                Dele vêm os produtos que o fornecedor entrega e o histórico de compras.<br>
                <strong>Saldo de implantação:</strong> o saldo de avaria que já estava em aberto quando você começou a usar o sistema.
                Ele vira o saldo inicial do <strong>mês de início</strong>; a partir daí cada mês começa com o saldo final do mês anterior.
                Deixe o mês em branco se o saldo for zero. Depois do primeiro <a href="#/fechamentos"><u>fechamento</u></a>, vale o saldo enviado nele.
              </div></div>
            </div>
            <div data-ref="lista"></div>
            <div class="card-foot">
              <span class="muted" data-ref="estado-salvar"></span>
              <button type="button" class="btn btn-ghost" data-ref="descartar" hidden>Descartar</button>
              <button type="submit" class="btn btn-primary" data-ref="salvar" disabled>${UI.icon('check')} Salvar alterações</button>
            </div>
          </form>

          <div class="card card-pad">
            <div class="card-title" style="margin-bottom:4px">${UI.icon('database')}<h2>Backup dos dados</h2></div>
            <p class="card-sub" style="margin-bottom:16px" data-ref="texto-backup"></p>
            <div class="actions">
              <button type="button" class="btn btn-primary" data-ref="backup">${UI.icon('download')} Baixar backup</button>
              <label class="btn btn-ghost">${UI.icon('upload')} Restaurar backup<input type="file" accept=".json,application/json" data-ref="restaurar" hidden></label>
            </div>
          </div>

          <div class="card card-pad danger-zone">
            <div class="card-title" style="margin-bottom:4px"><h2 class="t-danger">Apagar todos os dados</h2></div>
            <p class="card-sub" style="margin-bottom:16px">Remove avarias, abatimentos e ajustes de fornecedores deste navegador. Baixe um backup antes.</p>
            <button type="button" class="btn btn-danger-ghost" data-ref="apagar">${UI.icon('trash')} Apagar tudo</button>
          </div>
        </div>`;

      ligar();
      desenharFornecedores();
      desenharBackup();
    }

    /** Atualização vinda de fora (dados salvos, SISMOURA): mantém o que está sendo digitado. */
    function update() {
      desenharFornecedores();
      desenharBackup();
    }

    /* ---------- Fornecedores ---------- */
    function desenharFornecedores() {
      const lista = ref('lista');
      const ids = S.fornecedores().map((f) => f.id).join('|');
      if (lista.dataset.ids !== ids) {
        lista.innerHTML = S.fornecedores().map(linhaFornecedor).join('');
        lista.dataset.ids = ids;
        lista.querySelectorAll('.forn-row-form').forEach((linha) => {
          const r = rascunho[linha.dataset.id];
          if (r) CAMPOS.forEach((c) => { campo(linha, c).value = r[c]; });
          conferir(linha);
        });
      } else {
        // mesma lista: só atualiza campos que não estão sendo editados
        lista.querySelectorAll('.forn-row-form').forEach((linha) => {
          if (rascunho[linha.dataset.id]) return;
          const f = S.fornecedor(linha.dataset.id);
          campo(linha, 'codigoSismoura').value = f.codigoSismoura || '';
          campo(linha, 'nome').value = f.nome;
          campo(linha, 'saldoInicial').value = U.toInput(f.saldoInicial || 0);
          campo(linha, 'mesInicio').value = f.mesInicio || '';
        });
      }
      ref('qtd-forn').textContent = S.fornecedores().length;
      atualizarEstado();
    }

    const conferir = (linha) => conferirCodigo(campo(linha, 'codigoSismoura').value, linha.querySelector('[data-nome-sismoura]'));

    function valores(linha) {
      return Object.fromEntries(CAMPOS.map((c) => [c, campo(linha, c).value]));
    }

    function mudou(linha) {
      const f = S.fornecedor(linha.dataset.id);
      const v = valores(linha);
      return v.codigoSismoura.replace(/\D/g, '') !== String(f.codigoSismoura || '') ||
        v.nome.trim() !== f.nome ||
        U.round2(U.parseNum(v.saldoInicial)) !== U.round2(f.saldoInicial || 0) ||
        v.mesInicio !== (f.mesInicio || '');
    }

    function marcarAlteracao(linha) {
      if (mudou(linha)) rascunho[linha.dataset.id] = valores(linha);
      else delete rascunho[linha.dataset.id];
      linha.classList.toggle('dirty', !!rascunho[linha.dataset.id]);
      atualizarEstado();
    }

    function atualizarEstado() {
      const n = Object.keys(rascunho).length;
      ref('salvar').disabled = !n;
      ref('descartar').hidden = !n;
      ref('estado-salvar').textContent = n ? `${n} fornecedor${n > 1 ? 'es' : ''} com alterações não salvas` : 'Tudo salvo';
      el.querySelectorAll('.forn-row-form').forEach((l) => l.classList.toggle('dirty', !!rascunho[l.dataset.id]));
    }

    function salvarTodos() {
      const alteracoes = {};
      const recarregar = [];
      for (const linha of el.querySelectorAll('.forn-row-form')) {
        const id = linha.dataset.id;
        if (!rascunho[id]) continue;
        const v = valores(linha);
        const nome = v.nome.trim();
        if (!nome) {
          campo(linha, 'nome').closest('.field').classList.add('invalid');
          campo(linha, 'nome').focus();
          UI.toast('Informe o nome do fornecedor.', 'error');
          return;
        }
        const codigo = v.codigoSismoura.replace(/\D/g, '');
        if (codigo !== String(S.fornecedor(id).codigoSismoura || '')) recarregar.push(id);
        alteracoes[id] = { nome, codigoSismoura: codigo, saldoInicial: U.round2(U.parseNum(v.saldoInicial)), mesInicio: v.mesInicio };
      }
      const n = Object.keys(alteracoes).length;
      if (!n) return;
      rascunho = {};
      S.updateFornecedores(alteracoes);
      recarregar.forEach((id) => SM.carregar(id, true));
      UI.toast(n === 1 ? `${alteracoes[Object.keys(alteracoes)[0]].nome} atualizado.` : `${n} fornecedores atualizados.`);
    }

    function descartar() {
      rascunho = {};
      ref('lista').dataset.ids = '';
      desenharFornecedores();
    }

    /* ---------- Backup ---------- */
    function desenharBackup() {
      const t = S.totais();
      ref('texto-backup').innerHTML = `Os dados ficam guardados <strong>neste navegador, neste computador</strong>
        (${t.lancamentos} lançamentos, ${(t.bytes / 1024).toFixed(1)} KB). Produtos e compras não entram no backup: vêm sempre do SISMOURA.
        Faça backup com frequência e use-o para levar os dados para outro computador.`;
    }

    /* ---------- Eventos ---------- */
    function ligar() {
      const form = ref('form-forn');
      form.addEventListener('input', (e) => {
        const linha = e.target.closest('.forn-row-form');
        if (!linha) return;
        e.target.closest('.field')?.classList.remove('invalid');
        marcarAlteracao(linha);
      });
      form.addEventListener('change', (e) => {
        const linha = e.target.closest('.forn-row-form');
        if (linha && e.target.name === 'codigoSismoura') conferir(linha);
      });
      // Enter em qualquer campo salva todos
      form.addEventListener('submit', (e) => { e.preventDefault(); salvarTodos(); });
      ref('descartar').addEventListener('click', descartar);

      ref('lista').addEventListener('click', async (e) => {
        const b = e.target.closest('[data-excluir]');
        if (!b) return;
        const id = b.closest('.forn-row-form').dataset.id;
        const forn = S.fornecedor(id);
        if (S.lancamentos({ fornecedorId: id }).length) {
          UI.toast(`${forn.nome} tem lançamentos e não pode ser excluído.`, 'error');
          return;
        }
        const ok = await UI.confirmar({ titulo: 'Excluir fornecedor?', mensagem: `<strong>${esc(forn.nome)}</strong> será removido.` });
        if (!ok) return;
        delete rascunho[id];
        if (S.removeFornecedor(id)) UI.toast('Fornecedor excluído.');
      });

      ref('novo').addEventListener('click', abrirNovo);

      ref('backup').addEventListener('click', () => {
        U.download(`backup-controle-avarias-${U.today()}.json`, S.exportar(), 'application/json');
        UI.toast('Backup baixado.');
      });

      ref('restaurar').addEventListener('change', async (e) => {
        const arq = e.target.files[0];
        e.target.value = '';
        if (!arq) return;
        const ok = await UI.confirmar({
          titulo: 'Restaurar backup?',
          mensagem: `Os dados atuais deste navegador serão <strong>substituídos</strong> pelo conteúdo de <strong>${esc(arq.name)}</strong>.`,
          confirmar: 'Restaurar',
        });
        if (!ok) return;
        try {
          rascunho = {};
          ref('lista').dataset.ids = '';
          S.importar(await arq.text());
          UI.toast('Backup restaurado.');
        } catch (err) {
          UI.toast(err.message || 'Arquivo inválido.', 'error');
        }
      });

      ref('apagar').addEventListener('click', async () => {
        const ok = await UI.confirmar({
          titulo: 'Apagar todos os dados?',
          mensagem: 'Todas as avarias, abatimentos e ajustes de fornecedores serão apagados deste navegador. Não dá para desfazer sem um backup.',
          confirmar: 'Apagar tudo',
        });
        if (ok) {
          rascunho = {};
          ref('lista').dataset.ids = '';
          S.apagarTudo();
          UI.toast('Dados apagados.');
        }
      });
    }

    function abrirNovo() {
      UI.modal({
        titulo: 'Novo fornecedor',
        corpo: `
          <form data-form class="stack" style="gap:14px" novalidate>
            <div class="field">
              <span>Código do fornecedor no SISMOURA</span>
              <div style="display:flex;gap:8px">
                <input name="codigo" inputmode="numeric" placeholder="Ex.: 3563" autofocus>
                <button type="button" class="btn btn-ghost" data-buscar>${UI.icon('search')} Buscar</button>
              </div>
              <small class="hint" data-resultado></small>
            </div>
            <label class="field"><span>Nome no controle</span><input name="nome" placeholder="Preenchido pelo SISMOURA; pode encurtar"></label>
            <button type="submit" hidden></button>
          </form>`,
        acoes: [{ texto: 'Cancelar' }, { texto: 'Cadastrar', classe: 'btn-primary', acao: (fechar, m) => cadastrar(m, fechar) }],
        aoAbrir: (m, fechar) => {
          const fm = m.querySelector('[data-form]');
          const buscar = async () => {
            const achado = await conferirCodigo(fm.elements.codigo.value, m.querySelector('[data-resultado]'));
            if (achado && !fm.elements.nome.value.trim()) fm.elements.nome.value = titulo(achado.fantasia || achado.nome);
          };
          m.querySelector('[data-buscar]').addEventListener('click', buscar);
          fm.elements.codigo.addEventListener('change', buscar);
          fm.addEventListener('submit', (e) => { e.preventDefault(); cadastrar(m, fechar); });
        },
      });
      function cadastrar(m, fechar) {
        const fm = m.querySelector('[data-form]').elements;
        const nome = fm.nome.value.trim();
        const codigo = fm.codigo.value.replace(/\D/g, '');
        if (!codigo) { UI.toast('Informe o código do fornecedor no SISMOURA.', 'error'); return; }
        if (!nome) { UI.toast('Informe o nome.', 'error'); return; }
        if (S.fornecedores().some((x) => String(x.codigoSismoura) === codigo)) { UI.toast('Este código já está cadastrado.', 'error'); return; }
        const id = S.addFornecedor(nome, codigo);
        SM.carregar(id);
        UI.toast(`${nome} cadastrado.`);
        fechar();
      }
    }

    /** Ao sair da tela com alterações não salvas, avisa. */
    const pendente = () => Object.keys(rascunho).length > 0;

    return { mount, update, pendente };
  }

  /** "DIVINO HORTIFRUTI" -> "Divino Hortifruti" */
  function titulo(t) {
    return String(t || '').toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase())
      .replace(/ (Da|De|Do|Das|Dos|E) /g, (m) => m.toLowerCase());
  }

  /** Consulta o código no SISMOURA e escreve o resultado no elemento de dica. */
  async function conferirCodigo(valor, alvo) {
    const codigo = String(valor || '').replace(/\D/g, '');
    if (!codigo) { alvo.innerHTML = '<span class="t-danger">Sem código: produtos e compras não carregam.</span>'; return null; }
    alvo.textContent = 'Consultando o SISMOURA…';
    try {
      const f = await SM.buscarFornecedor(codigo);
      alvo.innerHTML = `<span class="t-abat">✓ ${esc(f.nome)}</span>${f.inativo ? ' <span class="t-danger">(inativo)</span>' : ''}`;
      return f;
    } catch (e) {
      alvo.innerHTML = `<span class="t-danger">${esc(e.message)}</span>`;
      return null;
    }
  }

  return { criar };
})();
