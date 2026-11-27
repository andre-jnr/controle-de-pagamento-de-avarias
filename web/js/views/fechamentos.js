/* ==========================================================================
   Tela: Fechamentos — registra quando o saldo foi enviado ao fornecedor.

   O fechamento guarda o período (de..até), os valores e o saldo enviado.
   O saldo enviado vira o saldo inicial do próximo fechamento, e os
   lançamentos até a data do fechamento ficam travados.
   ========================================================================== */
App.views = App.views || {};

App.views.fechamentos = (() => {
  const U = App.utils;
  const S = App.store;
  const UI = App.ui;
  const { esc, money } = U;

  /* ---------- Janela "Registrar fechamento" ---------- */
  function abrirFechar(fornecedorId) {
    const f = S.fornecedor(fornecedorId);
    if (!f) return;
    const de = S.inicioAberto(fornecedorId);
    const ult = S.ultimoFechamento(fornecedorId);
    const minimo = ult ? U.addDays(ult.ate, 1) : (de || '');

    UI.modal({
      titulo: `Registrar fechamento · ${f.nome}`,
      tamanho: 'lg',
      corpo: `
        <form data-form class="stack" style="gap:14px" novalidate>
          <p>Registre a data em que você <strong>enviou o saldo</strong> ao fornecedor. Tudo até essa data entra neste fechamento,
          o saldo enviado vira o saldo inicial do próximo, e os lançamentos até essa data ficam travados.</p>
          <div class="form-row">
            <label class="field"><span>Fechar até (inclusive)</span>
              <input type="date" name="ate" value="${U.today()}" max="${U.today()}" ${minimo ? `min="${minimo}"` : ''} autofocus>
            </label>
            <label class="field"><span>Observação <em>· opcional</em></span>
              <input name="obs" placeholder="Ex.: enviado por WhatsApp">
            </label>
          </div>
          <div class="previa" data-previa></div>
          <label class="check">
            <input type="checkbox" name="manual">
            <span>O saldo enviado ao fornecedor foi <strong>diferente</strong> do calculado (ex.: acerto combinado)</span>
          </label>
          <label class="field" data-campo-manual hidden><span>Saldo enviado ao fornecedor</span>
            <div class="input-affix"><i>R$</i><input name="saldo" inputmode="decimal" placeholder="0,00"></div>
          </label>
          <button type="submit" hidden></button>
        </form>`,
      acoes: [
        { texto: 'Cancelar' },
        { texto: `${UI.icon('enviar')} Registrar fechamento`, classe: 'btn-primary', acao: (fechar, m) => registrar(m, fechar) },
      ],
      aoAbrir: (m, fechar) => {
        const fm = m.querySelector('[data-form]');
        const previa = () => desenharPrevia(m, fornecedorId, de);
        fm.elements.ate.addEventListener('input', previa);
        fm.elements.manual.addEventListener('change', () => {
          m.querySelector('[data-campo-manual]').hidden = !fm.elements.manual.checked;
          if (fm.elements.manual.checked) fm.elements.saldo.focus();
          previa();
        });
        fm.elements.saldo.addEventListener('input', previa);
        fm.addEventListener('submit', (e) => { e.preventDefault(); registrar(m, fechar); });
        previa();
      },
    });

    function registrar(m, fechar) {
      const fm = m.querySelector('[data-form]').elements;
      const ate = fm.ate.value;
      if (!ate) { UI.toast('Informe a data do fechamento.', 'error'); return; }
      const manual = fm.manual.checked;
      if (manual && !fm.saldo.value.trim()) { UI.toast('Informe o saldo enviado ao fornecedor.', 'error'); fm.saldo.focus(); return; }
      try {
        const x = S.addFechamento({
          fornecedorId, ate, obs: fm.obs.value,
          saldoInformado: manual ? U.parseNum(fm.saldo.value) : null,
        });
        fechar();
        UI.toast(`Fechamento de ${f.nome} até ${U.fmtDate(x.ate)} registrado: ${money(x.saldoFinal)}.`);
      } catch (e) {
        UI.toast(e.message, 'error');
      }
    }
  }

  function desenharPrevia(m, fornecedorId, de) {
    const fm = m.querySelector('[data-form]').elements;
    const alvo = m.querySelector('[data-previa]');
    const ate = fm.ate.value;
    const fechado = S.fechadoAte(fornecedorId);
    if (!ate) { alvo.innerHTML = ''; return; }
    if ((fechado && ate <= fechado) || ate > U.today() || (de && ate < de)) {
      alvo.innerHTML = `<div class="note warn">${UI.icon('alert')}<div>Escolha uma data entre ${U.fmtDate(fechado ? U.addDays(fechado, 1) : de || U.today())} e hoje.</div></div>`;
      return;
    }
    const r = S.resumoPeriodo(fornecedorId, de, ate);
    const n = S.lancamentos({ fornecedorId }).filter((l) => l.data >= (de || '0000') && l.data <= ate).length;
    const depois = S.lancamentos({ fornecedorId }).filter((l) => l.data > ate).length;
    const manual = fm.manual.checked && fm.saldo.value.trim() ? U.parseNum(fm.saldo.value) : null;
    const dif = manual === null ? 0 : U.round2(manual - r.final);
    alvo.innerHTML = `
      <div class="previa-periodo">Período: <strong>${de ? U.fmtDate(de) : 'início'}</strong> até <strong>${U.fmtDate(ate)}</strong> · ${n} lançamento${n === 1 ? '' : 's'}</div>
      <div class="previa-conta">
        <div><span>Saldo do último fechamento</span><strong class="num">${money(r.inicial)}</strong></div>
        <div><span>+ Inclusões</span><strong class="num t-avaria">${money(r.inclusao)}</strong></div>
        <div><span>− Abatimentos</span><strong class="num t-abat">${money(r.abatimento)}</strong></div>
        <div class="total"><span>= Saldo ${manual === null ? 'a enviar' : 'calculado'}</span><strong class="num">${money(r.final)}</strong></div>
        ${manual !== null ? `<div class="total"><span>Saldo enviado (ajuste ${dif >= 0 ? '+' : '−'} ${money(Math.abs(dif))})</span><strong class="num">${money(manual)}</strong></div>` : ''}
      </div>
      ${depois ? `<p class="muted" style="font-size:12.5px">${depois} lançamento${depois === 1 ? '' : 's'} depois de ${U.fmtDate(ate)} fica${depois === 1 ? '' : 'm'} para o próximo fechamento.</p>` : ''}`;
  }

  /* ---------- Tela ---------- */
  function criar() {
    let el;
    let ctx;

    function mount(container, c) {
      // o clique fica num elemento próprio da tela (o contêiner é compartilhado entre telas)
      container.innerHTML = '<div class="stack"></div>';
      el = container.firstElementChild;
      ctx = c;
      desenhar();
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-acao]');
        if (!b) return;
        const { acao, forn, id } = b.dataset;
        if (acao === 'fechar') abrirFechar(forn);
        if (acao === 'ver') {
          App.setFiltro({ fornecedorId: forn, modo: 'fechamento', fechamento: id || 'aberto' });
          location.hash = '#/painel';
        }
        if (acao === 'desfazer') {
          const x = S.fechamento(id);
          const ok = await UI.confirmar({
            titulo: 'Desfazer fechamento?',
            mensagem: `O fechamento de <strong>${esc(S.fornecedor(x.fornecedorId)?.nome || '')}</strong> até <strong>${U.fmtDate(x.ate)}</strong>
              (${money(x.saldoFinal)}) será removido. Os lançamentos desse período voltam a ficar abertos para edição.`,
            confirmar: 'Desfazer fechamento',
          });
          if (ok && S.removeFechamento(id)) UI.toast('Fechamento desfeito.');
        }
      });
    }

    function update(c) {
      ctx = c;
      desenhar();
    }

    function cartaoAberto(f) {
      const de = S.inicioAberto(f.id);
      const r = S.resumoPeriodo(f.id, de, '9999-12-31');
      const ult = S.ultimoFechamento(f.id);
      const n = S.lancamentos({ fornecedorId: f.id }).filter((l) => !de || l.data >= de).length;
      return `
        <div class="card fech-card">
          <div class="forn-top">
            <span class="avatar">${esc(U.initials(f.nome))}</span>
            <div class="who"><strong>${esc(f.nome)}</strong>
              <small>${ult ? `Último envio: até ${U.fmtDate(ult.ate)} · ${money(ult.saldoFinal)}` : 'Ainda sem fechamento registrado'}</small></div>
          </div>
          <div class="fech-aberto">
            <span class="badge neutral">Em aberto ${de ? `desde ${U.fmtDate(de)}` : 'desde o início'}</span>
            <span class="muted">${n} lançamento${n === 1 ? '' : 's'}</span>
          </div>
          <div class="previa-conta">
            <div><span>Saldo do último fechamento</span><strong class="num">${money(r.inicial)}</strong></div>
            <div><span>+ Inclusões</span><strong class="num t-avaria">${money(r.inclusao)}</strong></div>
            <div><span>− Abatimentos</span><strong class="num t-abat">${money(r.abatimento)}</strong></div>
            <div class="total"><span>= Saldo atual</span><strong class="num">${money(r.final)}</strong></div>
          </div>
          <div class="actions">
            <button type="button" class="btn btn-ghost btn-sm" data-acao="ver" data-forn="${esc(f.id)}">${UI.icon('file')} Ver extrato</button>
            <button type="button" class="btn btn-primary btn-sm" data-acao="fechar" data-forn="${esc(f.id)}">${UI.icon('enviar')} Registrar fechamento</button>
          </div>
        </div>`;
    }

    function desenhar() {
      const lista = ctx.fornecedorId === 'todos' ? S.fornecedores() : [S.fornecedor(ctx.fornecedorId)].filter(Boolean);
      const fechs = S.fechamentos(ctx.fornecedorId);
      const ultimos = new Set(S.fornecedores().map((f) => S.ultimoFechamento(f.id)?.id).filter(Boolean));
      const todos = ctx.fornecedorId === 'todos';

      const historico = fechs.length ? `
        <div class="table-wrap"><table class="table">
          <thead><tr>${todos ? '<th>Fornecedor</th>' : ''}<th>Período</th><th class="r">Saldo anterior</th><th class="r">Inclusões</th>
            <th class="r">Abatimentos</th><th class="r">Saldo enviado</th><th>Registro</th><th></th></tr></thead>
          <tbody>${fechs.map((x) => {
            const dif = U.round2(x.saldoFinal - x.saldoCalculado);
            return `<tr>
              ${todos ? `<td><strong>${esc(S.fornecedor(x.fornecedorId)?.nome || '—')}</strong></td>` : ''}
              <td class="num">${x.de ? U.fmtDate(x.de) : 'início'} → <strong>${U.fmtDate(x.ate)}</strong></td>
              <td class="r num">${money(x.saldoInicial)}</td>
              <td class="r num t-avaria">${money(x.inclusao)}</td>
              <td class="r num t-abat">${money(x.abatimento)}</td>
              <td class="r num"><strong>${money(x.saldoFinal)}</strong>${dif ? `<br><span class="muted" style="font-size:11.5px">calculado ${money(x.saldoCalculado)}</span>` : ''}</td>
              <td class="registro"><span class="num">${new Date(x.criadoEm).toLocaleDateString('pt-BR')}</span>${x.obs ? `<br><span class="muted" title="${esc(x.obs)}">${esc(x.obs)}</span>` : ''}</td>
              <td><div class="row-actions" style="opacity:1">
                <button type="button" class="icon-btn" data-acao="ver" data-forn="${esc(x.fornecedorId)}" data-id="${esc(x.id)}" title="Ver extrato deste fechamento" aria-label="Ver extrato">${UI.icon('file')}</button>
                ${ultimos.has(x.id) ? `<button type="button" class="icon-btn danger" data-acao="desfazer" data-id="${esc(x.id)}" title="Desfazer fechamento" aria-label="Desfazer fechamento">${UI.icon('undo')}</button>` : ''}
              </div></td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>`
        : UI.vazio('fechamento', 'Nenhum fechamento registrado', 'Quando enviar o saldo ao fornecedor, clique em <strong>Registrar fechamento</strong>.<br>Se já enviou antes de usar o sistema, registre esse último envio com a data e o saldo informado.');

      el.innerHTML = `
          <div class="note">${UI.icon('info')}<div>
            <strong>Como funciona:</strong> cada fechamento é um envio do saldo ao fornecedor. O saldo enviado vira o
            <strong>saldo inicial do próximo fechamento</strong>, e os lançamentos até a data do fechamento ficam travados para não mudar
            o que já foi enviado. Para corrigir algo de um período fechado, desfaça o último fechamento.
          </div></div>
          <div class="fech-grid">${lista.map(cartaoAberto).join('')}</div>
          <div class="card">
            <div class="toolbar">
              <div class="toolbar-left"><h2 class="card-h">Histórico de fechamentos</h2><span class="pill">${fechs.length}</span></div>
            </div>
            ${historico}
          </div>`;
    }

    return { mount, update };
  }

  return { criar, abrirFechar };
})();
