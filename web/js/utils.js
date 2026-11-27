/* ==========================================================================
   Utilitários: formatação de números, datas, textos e arquivos
   ========================================================================== */
window.App = window.App || {};

App.utils = (() => {
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

  const fmtMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const fmtQtd = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });

  const pad = (n) => String(n).padStart(2, '0');

  /** R$ 1.234,56 */
  const money = (v) => fmtMoeda.format(Number(v) || 0);

  /** 1.234,5 */
  const qty = (v) => fmtQtd.format(Number(v) || 0);

  /** Converte texto digitado no padrão brasileiro ("1.234,56" ou "2,5") em número. */
  function parseNum(valor) {
    if (typeof valor === 'number') return isFinite(valor) ? valor : 0;
    let s = String(valor ?? '').trim().replace(/\s|R\$/g, '');
    if (!s) return 0;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    const n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  /** Número para preencher um campo de texto: 3,5 / 12,90 */
  function toInput(n, casas = 2) {
    if (n === null || n === undefined || n === '') return '';
    return Number(n).toLocaleString('pt-BR', {
      minimumFractionDigits: casas, maximumFractionDigits: Math.max(casas, 4), useGrouping: false,
    });
  }

  const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  const currentMonth = () => today().slice(0, 7);

  /** 2026-11-25 -> 25/11/2026 */
  const fmtDate = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

  /** 2026-11 -> Novembro de 2026 */
  const monthLabel = (ym) => (ym ? `${MESES[+ym.slice(5, 7) - 1]} de ${ym.slice(0, 4)}` : '');
  const monthShort = (ym) => (ym ? `${MESES_CURTOS[+ym.slice(5, 7) - 1]}/${ym.slice(2, 4)}` : '');
  const monthName = (m) => MESES[m - 1];

  function addMonths(ym, k) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + k, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }

  /** 2026-11-30 + 1 -> 2026-12-01 */
  function addDays(iso, n) {
    const [y, m, d] = iso.split('-').map(Number);
    const x = new Date(y, m - 1, d + n);
    return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  }

  /** Último dia do mês: 2026-02 -> 2026-02-28 */
  const fimMes = (ym) => addDays(`${addMonths(ym, 1)}-01`, -1);

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

  /** Minúsculas e sem acento, para buscas. */
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  function slug(s) {
    return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'fornecedor';
  }

  function initials(nome) {
    const partes = String(nome || '?').trim().split(/\s+/);
    return ((partes[0]?.[0] || '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
  }

  function download(nome, conteudo, tipo = 'text/plain') {
    const blob = new Blob([conteudo], { type: `${tipo};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: nome });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Gera CSV no padrão do Excel brasileiro (separador ; e vírgula decimal). */
  function toCSV(linhas) {
    const cel = (v) => {
      if (typeof v === 'number') return String(round2(v)).replace('.', ',');
      const s = String(v ?? '');
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return '﻿' + linhas.map((l) => l.map(cel).join(';')).join('\r\n');
  }

  function debounce(fn, ms = 160) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  return {
    money, qty, parseNum, toInput, round2, today, currentMonth, fmtDate,
    monthLabel, monthShort, monthName, addMonths, addDays, fimMes, uid, esc, norm, slug, initials,
    download, toCSV, debounce,
  };
})();
