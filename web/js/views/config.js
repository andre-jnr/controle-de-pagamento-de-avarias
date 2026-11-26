/* ==========================================================================
   Tela: Fornecedores e dados — código SISMOURA, saldo de implantação,
   backup e restauração
   ========================================================================== */
App.views = App.views || {};

App.views.config = (() => {
  const U = App.utils;
  const S = App.store;
  const SM = App.sismoura;
  const UI = App.ui;
  const { esc } = U;

  function criar() {
    let el;

    function mount(container) {
      el = container;
      const t = S.totais();
      el.innerHTML = `
        <div class="stack">
          <div class="card">
            <div class="toolbar">
              <div class="toolbar-left"><h2 class="card-h">Fornecedores</h2><span class="pill">${S.fornecedores().length}</span></div>
              <div class="toolbar-right"><button type="button" class="btn btn-primary btn-sm" data-ref="novo">${UI.icon('plus')} Novo fornecedor</button></div>
            </div>
            <div style="padding:16px 20px 4px">
              <div class="note">${UI.icon('info')}<div>
                <strong>Código SISMOURA:</strong> o código do fornecedor no sistema Moura (unidade ${esc(SM.info().loja || 'configurada no .env')}).
                Dele vêm os produtos que o fornecedor entrega e o histórico de compras.<br>
                <strong>Saldo de implantação:</strong> o saldo de avaria que já estava em aberto quando você começou a usar o sistema.
                Ele vira o saldo inicial do <strong>mês de início</strong>; a partir daí cada mês começa com o saldo final do mês anterior.
                Deixe o mês em branco se o saldo for zero.
              </div></div>
            </div>
            <div data-ref="lista">
              ${S.fornecedores().map((f) => `
                <form class="forn-row-form" data-id="${esc(f.id)}" novalidate>
                  <div class="field">
                    <span>Código SISMOURA</span>
                    <input name="codigoSismoura" inputmode="numeric" value="${esc(f.codigoSismoura || '')}" placeholder="Ex.: 3563">
                    <small class="hint" data-nome-sismoura></small>
                  </div>
                  <label class="field"><span>Nome no controle</span><input name="nome" value="${esc(f.nome)}" required></label>
                  <label class="field"><span>Saldo de implantação</span>
                    <div class="input-affix"><i>R$</i><input name="saldoInicial" inputmode="decimal" value="${U.toInput(f.saldoInicial || 0)}"></div>
                  </label>
                  <label class="field"><span>Mês de início</span><input type="month" name="mesInicio" value="${esc(f.mesInicio || '')}"></label>
                  <div class="row-actions" style="opacity:1">
                    <button type="submit" class="btn btn-ghost btn-sm">${UI.icon('check')} Salvar</button>
                    <button type="button" class="icon-btn danger" data-excluir title="Excluir fornecedor" aria-label="Excluir fornecedor">${UI.icon('trash')}</button>
                  </div>
                </form>`).join('')}
            </div>
          </div>

          <div class="card card-pad">
            <div class="card-title" style="margin-bottom:4px">${UI.icon('database')}<h2>Backup dos dados</h2></div>
            <p class="card-sub" style="margin-bottom:16px">
              Os dados ficam guardados <strong>neste navegador, neste computador</strong>
              (${t.lancamentos} lançamentos, ${(t.bytes / 1024).toFixed(1)} KB). Produtos e compras não entram no backup: vêm sempre do SISMOURA.
              Faça backup com frequência e use-o para levar os dados para outro computador.
            </p>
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
    }

    function ligar() {
      const ref = (n) => el.querySelector(`[data-ref="${n}"]`);

      el.querySelectorAll('.forn-row-form').forEach((form) => {
        const id = form.dataset.id;
        const f = form.elements;
        const conferir = () => conferirCodigo(f.codigoSismoura.value, form.querySelector('[data-nome-sismoura]'));
        conferir();
        f.codigoSismoura.addEventListener('change', conferir);
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const nome = f.nome.value.trim();
          const codigo = f.codigoSismoura.value.replace(/\D/g, '');
          if (!nome) { f.nome.closest('.field').classList.add('invalid'); UI.toast('Informe o nome.', 'error'); return; }
          S.updateFornecedor(id, {
            nome, codigoSismoura: codigo,
            saldoInicial: U.round2(U.parseNum(f.saldoInicial.value)), mesInicio: f.mesInicio.value,
          });
          if (codigo) SM.carregar(id, true);
          UI.toast(`${nome} atualizado.`);
        });
        form.querySelector('[data-excluir]').addEventListener('click', async () => {
          const forn = S.fornecedor(id);
          const ok = await UI.confirmar({ titulo: 'Excluir fornecedor?', mensagem: `<strong>${esc(forn.nome)}</strong> será removido.` });
          if (!ok) return;
          if (S.removeFornecedor(id)) UI.toast('Fornecedor excluído.');
          else UI.toast('Este fornecedor tem lançamentos e não pode ser excluído.', 'error');
        });
      });

      ref('novo').addEventListener('click', () => {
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
          S.addFornecedor(nome, codigo);
          UI.toast(`${nome} cadastrado.`);
          fechar();
        }
      });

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
        if (ok) { S.apagarTudo(); UI.toast('Dados apagados.'); }
      });
    }

    return { mount, update: () => mount(el) };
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
