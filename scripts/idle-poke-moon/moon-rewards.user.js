// ==UserScript==
// @name         Idle Poke Moon | Resgate de Recompensas
// @version      1.0.6
// @description  Resgate de missões, trilhas do Moon Pass e diárias/semanais, sem compras.
// @author       João Mello (@mxrvit)
// @match        https://idlepokemoon.com.br/play*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  // Contrato de API fornecido pelo autor. Uso condicionado à autorização do jogo.
  if (location.origin !== 'https://idlepokemoon.com.br' ||
      !location.pathname.startsWith('/play') ||
      window.__mxrvitMoonRewardsV1) return;
  window.__mxrvitMoonRewardsV1 = true;

  const KEY = 'mxrvit.moonRewards.settings.v2';
  const LEGACY_KEY = 'mxrvit.moonRewards.settings.v1';
  const ID = 'mxrvit-moon-rewards';
  const POSITION_KEY = 'mxrvit.moonRewards.position.v1';
  const DEFAULTS = { auto: true, minutes: 5, quests: true, paused: false, pauseSchema: 1 };
  const ALLOWED = new Set(['moonClaimMissions', 'moonClaimAll', 'questclaim']);
  const clamp = value => {
    const n = Number(value);
    return value === '' || !Number.isFinite(n)
      ? DEFAULTS.minutes : Math.min(120, Math.max(2, Math.round(n)));
  };
  let settings = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      settings = {
        auto: typeof saved.auto === 'boolean' ? saved.auto : DEFAULTS.auto,
        minutes: clamp(saved.minutes ?? DEFAULTS.minutes),
        quests: saved.quests !== false,
        // Clear pre-fix pauses once; subsequent real failures stay paused.
        paused: saved.pauseSchema === 1 && saved.paused === true,
        pauseSchema: 1
      };
    } else {
      // One-time migration: adopt the requested new auto/5min default,
      // while preserving the user's daily/weekly preference and panel position.
      const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || '{}') || {};
      settings.quests = legacy.quests !== false;
    }
  } catch { /* Armazenamento indisponível ou configuração antiga. */ }

  let running = false;
  let timer = null;
  let stopped = false;

  const make = (tag, id, text) => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const panel = make('section', 'moon-rewards-panel');
  panel.setAttribute('aria-label', 'Resgate de recompensas do Moon');
  const title = make('h3', 'moon-rewards-drag', 'Moon Rewards');
  title.tabIndex = 0;
  title.title = 'Arraste para mover ou use as setas do teclado';
  title.setAttribute('aria-label', 'Moon Rewards. Arraste ou use as setas para mover o painel.');
  const header = make('header', 'moon-rewards-header');
  const close = make('button', 'moon-rewards-close', '\u00d7');
  close.type = 'button';
  close.title = 'Fechar painel (mant\u00e9m o autom\u00e1tico)';
  close.setAttribute('aria-label', close.title);
  header.append(title, close);
  const subtitle = make('p', null, 'Moon Pass • Diárias e semanais');
  subtitle.className = 'mr-muted';
  const button = make('button', 'moon-rewards-now', 'Resgatar tudo agora');
  button.type = 'button';

  const checkbox = (id, labelText, checked) => {
    const label = make('label');
    label.className = 'mr-row';
    const input = make('input', id);
    input.type = 'checkbox';
    input.checked = checked;
    label.append(make('span', null, labelText), input);
    return { label, input };
  };
  const { label: autoLabel, input: autoInput } =
    checkbox('moon-rewards-auto', 'Automático', settings.auto);
  const { label: questsLabel, input: questsInput } =
    checkbox('moon-rewards-quests', 'Incluir diárias/semanais', settings.quests);
  const intervalLabel = make('label');
  intervalLabel.className = 'mr-row';
  const interval = make('input', 'moon-rewards-interval');
  interval.type = 'number';
  interval.min = '2';
  interval.max = '120';
  interval.step = '1';
  interval.value = String(settings.minutes);
  intervalLabel.append(make('span', null, 'Intervalo (min)'), interval);

  const status = make('p', 'moon-rewards-status', 'Aguardando resgate.');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const copyError = make('button', 'moon-rewards-copy-error', 'Copiar diagn\u00f3stico');
  copyError.type = 'button';
  copyError.hidden = true;
  const diagnostic = make('textarea', 'moon-rewards-diagnostic');
  diagnostic.readOnly = true;
  diagnostic.rows = 4;
  diagnostic.hidden = true;
  diagnostic.setAttribute('aria-label', 'Diagn\u00f3stico para copiar manualmente');
  let lastDiagnostic = '';
  const next = make('p', 'moon-rewards-next');
  next.className = 'mr-muted';
  const savedNotice = make('p', 'moon-rewards-saved');
  savedNotice.className = 'mr-muted';
  savedNotice.setAttribute('role', 'status');
  const settingsGroup = make('div', 'moon-rewards-options');
  settingsGroup.append(autoLabel, intervalLabel, questsLabel);
  const note = make('p', null, 'Prêmios das trilhas vão para o Correio. Outfit com escolha de versão: resgate manual.');
  note.className = 'mr-muted mr-note';
  const footer = make('footer', null, 'Criado por João Mello (@mxrvit)');
  panel.append(header, subtitle, next, button, settingsGroup, savedNotice, status, copyError, diagnostic, note, footer);

  const css = make('style', 'moon-rewards-style');
  css.textContent = `
    #moon-rewards-panel{box-sizing:border-box;width:min(318px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;padding:16px;border:1px solid #413355;border-radius:12px;background:#181322;color:#f6f2ff;font:13px/1.45 system-ui,sans-serif;text-align:left;box-shadow:0 12px 40px #0007}
    #moon-rewards-panel.mr-floating{position:fixed;top:12px;right:12px;z-index:2147483000}
    #moon-rewards-panel[hidden]{display:none!important}
    #moon-rewards-panel *{box-sizing:border-box}
    #moon-rewards-panel h3{font:700 18px/1.2 system-ui,sans-serif;margin:0;color:#f6f2ff}
    #moon-rewards-drag{display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:grab;touch-action:none;user-select:none;padding:2px 0 4px}
    #moon-rewards-drag::after{content:"⠿";color:#a99ac9;font-size:19px;line-height:1}
    #moon-rewards-drag:active{cursor:grabbing}
    #moon-rewards-drag:focus-visible{outline:2px solid #e8bb65;outline-offset:3px}
    #moon-rewards-panel p{margin:6px 0}
    #moon-rewards-panel .mr-muted{color:#c5b9d4;font-size:11px}
    #moon-rewards-panel button{appearance:none;width:100%;margin:12px 0;padding:11px 8px;border:1px solid #9674ed;border-radius:8px;background:#7046cc;color:#fff;font:650 13px system-ui,sans-serif;cursor:pointer}
    #moon-rewards-panel button:disabled{opacity:.6;cursor:wait}
    #moon-rewards-panel .mr-row{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:36px;border-bottom:1px solid #342a44;color:#f6f2ff}
    #moon-rewards-panel input[type=checkbox]{appearance:none;width:37px;height:22px;border:1px solid #716080;border-radius:12px;background:#393142;position:relative;cursor:pointer;margin:0;flex-shrink:0}
    #moon-rewards-panel input[type=checkbox]::before{content:"";position:absolute;left:3px;top:3px;width:14px;height:14px;border-radius:50%;background:#c5b9d4;transition:transform .15s}
    #moon-rewards-panel input[type=checkbox]:checked{background:#7954d5;border-color:#9674ed}
    #moon-rewards-panel input[type=checkbox]:checked::before{transform:translateX(15px);background:white}
    #moon-rewards-panel input[type=number]{width:65px;border-radius:6px;border:1px solid #716080;background:#251d32;color:#fff;padding:4px;font:inherit;text-align:center}
    #moon-rewards-panel input:focus-visible,#moon-rewards-panel button:focus-visible{outline:2px solid #e8bb65;outline-offset:2px}
    #moon-rewards-status{margin-top:12px!important;padding:9px;border-radius:7px;background:#282036;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
    #moon-rewards-status[data-kind=error]{color:#ffb4b4}
    #moon-rewards-status[data-kind=ok]{color:#b8eed0}
    #moon-rewards-panel .mr-note{border-top:1px solid #342a44;padding-top:10px}
    #moon-rewards-panel footer{font-size:10px;color:#aa9cbf;text-align:center;padding-top:7px}
  `;
  css.textContent += `
    #moon-rewards-panel{width:min(310px,calc(100vw - 16px));padding:14px;background:#171820;border-color:#393842;border-radius:12px;color:#f4f3f8;box-shadow:0 14px 44px #0009;scrollbar-width:thin}
    #moon-rewards-header{display:flex;align-items:center;gap:8px}
    #moon-rewards-drag{flex:1;min-width:0;font-size:16px!important;justify-content:flex-start;gap:10px}
    #moon-rewards-panel #moon-rewards-close{width:28px;height:28px;padding:0;margin:0;border:1px solid #3e3e48;background:#252630;color:#bdbbc9;border-radius:6px;font:20px/1 system-ui,sans-serif;flex-shrink:0}
    #moon-rewards-panel #moon-rewards-close:hover{color:#fff;background:#353541}
    #moon-rewards-panel #moon-rewards-next{margin:12px 0 0;padding:9px 10px;border:1px solid #354e46;background:#1d302a;color:#a4e6c2;border-radius:7px;font-size:11px;font-weight:600}
    #moon-rewards-panel #moon-rewards-next[data-state=paused]{background:#392d1e;color:#ffd49b;border-color:#72532e}
    #moon-rewards-panel #moon-rewards-next[data-state=off]{background:#23242d;color:#b8b8c7;border-color:#393a44}
    #moon-rewards-panel #moon-rewards-now{margin:9px 0 12px;background:#7357d9;border-color:#8b73df;border-radius:7px}
    #moon-rewards-panel #moon-rewards-now:hover:not(:disabled){background:#8469e9}
    #moon-rewards-options{padding:1px 10px;border:1px solid #33343e;border-radius:8px;background:#20212a}
    #moon-rewards-panel .mr-row{min-height:38px;border-color:#353640}
    #moon-rewards-panel .mr-row:last-child{border-bottom:0}
    #moon-rewards-panel input[type=number]{background:#171820;border-color:#42434f}
    #moon-rewards-panel input[type=checkbox]{background:#42434e;border-color:#50515e}
    #moon-rewards-panel input[type=checkbox]:checked{background:#7357d9;border-color:#927be5}
    #moon-rewards-panel #moon-rewards-saved{margin:7px 0;color:#9bc9af;font-size:10px}
    #moon-rewards-panel #moon-rewards-saved[data-kind=error]{color:#ffd49b}
    #moon-rewards-panel #moon-rewards-status{background:#22232c;border:1px solid #363743;margin-top:10px!important}
    #moon-rewards-panel .mr-note{border-color:#33343e;color:#b6b5c3}
    #moon-rewards-panel footer{color:#9393a2}
    #moon-rewards-reopen{position:fixed;right:12px;top:12px;z-index:2147483000;padding:8px 12px;border:1px solid #8b73df;border-radius:8px;background:#252230;color:#fff;font:600 12px system-ui,sans-serif;cursor:pointer}
    #moon-rewards-reopen[hidden],#moon-rewards-copy-error[hidden],#moon-rewards-diagnostic[hidden]{display:none!important}
    #moon-rewards-panel #moon-rewards-copy-error{margin:3px 0 8px;padding:7px 8px;background:#272833;border-color:#484958;color:#dbd9ea;font-size:11px}
    #moon-rewards-panel #moon-rewards-diagnostic{width:100%;resize:vertical;background:#171820;color:#e6e5ee;border:1px solid #454550;border-radius:6px;padding:8px;font:11px/1.4 monospace}
  `;
  (document.head || document.body).append(css);

  function giftIcon() {
    const canvas = make('canvas');
    canvas.width = canvas.height = 32;
    const c = canvas.getContext('2d');
    if (!c) return canvas;
    c.fillStyle = '#251939';
    c.fillRect(0, 0, 32, 32);
    c.fillStyle = '#9664e7';
    c.fillRect(5, 13, 22, 15);
    c.fillStyle = '#b58cf7';
    c.fillRect(3, 9, 26, 6);
    c.fillStyle = '#eab95a';
    c.fillRect(13, 9, 6, 19);
    c.fillRect(5, 19, 22, 3);
    c.strokeStyle = '#f6d78e';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(16, 10);
    c.bezierCurveTo(4, 10, 7, 0, 12, 4);
    c.lineTo(16, 10);
    c.bezierCurveTo(28, 10, 25, 0, 20, 4);
    c.closePath();
    c.stroke();
    return canvas;
  }
  // O dock gerencia a visibilidade, mas não monta o painel na página.
  panel.classList.add('mr-floating');
  document.body.append(panel);

  // Independente do dock: move somente pelo cabeçalho e mantém a posição local.
  let drag = null;
  let position = null;
  function placePanel(x, y) {
    const rect = panel.getBoundingClientRect();
    const margin = 8;
    const maxX = Math.max(margin, window.innerWidth - rect.width - margin);
    const maxY = Math.max(margin, window.innerHeight - rect.height - margin);
    position = {
      x: Math.round(Math.max(margin, Math.min(x, maxX))),
      y: Math.round(Math.max(margin, Math.min(y, maxY)))
    };
    panel.style.left = position.x + 'px';
    panel.style.top = position.y + 'px';
    panel.style.right = 'auto';
  }
  function savePosition() {
    if (position) try { localStorage.setItem(POSITION_KEY, JSON.stringify(position)); } catch {}
  }
  try {
    const saved = JSON.parse(localStorage.getItem(POSITION_KEY) || 'null');
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) placePanel(saved.x, saved.y);
  } catch {}

  title.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || event.isPrimary === false) return;
    const rect = panel.getBoundingClientRect();
    drag = { id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top };
    title.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });
  title.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    placePanel(event.clientX - drag.dx, event.clientY - drag.dy);
    event.preventDefault();
  });
  function endDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    savePosition();
  }
  title.addEventListener('pointerup', endDrag);
  title.addEventListener('pointercancel', endDrag);
  title.addEventListener('lostpointercapture', endDrag);
  title.addEventListener('keydown', event => {
    const delta = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[event.key];
    if (!delta) return;
    event.preventDefault();
    const rect = panel.getBoundingClientRect();
    placePanel(rect.left + delta[0], rect.top + delta[1]);
    savePosition();
  });
  window.addEventListener('resize', () => {
    if (panel.hidden || !position) return;
    const rect = panel.getBoundingClientRect();
    placePanel(rect.left, rect.top);
  });

  let docked = false;
  try {
    const dock = window.__kjdMoonDockV2;
    if (dock && typeof dock.register === 'function') {
      docked = dock.register(ID, 'Moon Rewards', giftIcon(), panel) !== false;
    }
  } catch { /* Sem dock, mantém o painel independente. */ }
  const reopen = make('button', 'moon-rewards-reopen', 'Moon Rewards');
  reopen.type = 'button';
  reopen.hidden = true;
  if (!docked) {
    panel.hidden = false;
    document.body.append(reopen);
  }
  close.addEventListener('click', () => {
    panel.hidden = true;
    if (!docked) reopen.hidden = false;
    else {
      try { window.__kjdMoonDockV2?.sync?.(); } catch {}
    }
  });
  reopen.addEventListener('click', () => {
    panel.hidden = false;
    reopen.hidden = true;
    if (position) placePanel(position.x, position.y);
  });

  function persist() {
    try {
      const value = JSON.stringify(settings);
      localStorage.setItem(KEY, value);
      if (localStorage.getItem(KEY) !== value) throw new Error('Storage write not verified');
      savedNotice.dataset.kind = 'ok';
      savedNotice.textContent = 'Prefer\u00eancias salvas neste perfil.';
    } catch {
      savedNotice.dataset.kind = 'error';
      savedNotice.textContent = 'Preferencias nao salvas. Validas somente nesta sessao.';
    }
  }
  function show(text, kind = 'info') {
    if (kind !== 'error') {
      lastDiagnostic = '';
      diagnostic.value = '';
      diagnostic.hidden = true;
      copyError.hidden = true;
    }
    status.dataset.kind = kind;
    status.textContent = `${text} · ${new Date().toLocaleTimeString('pt-BR')}`;
  }
  copyError.addEventListener('click', async () => {
    const report = lastDiagnostic;
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report);
      if (report === lastDiagnostic) copyError.textContent = 'Diagn\u00f3stico copiado!';
    } catch {
      if (report !== lastDiagnostic) return;
      diagnostic.value = report;
      diagnostic.hidden = false;
      diagnostic.focus();
      diagnostic.select();
      let copied = false;
      try { copied = document.execCommand?.('copy') === true; } catch {}
      if (copied) {
        diagnostic.hidden = true;
        copyError.textContent = 'Diagn\u00f3stico copiado!';
      } else {
        copyError.textContent = 'Selecione e copie (Ctrl+C)';
      }
    }
  });
  function cancelTimer() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }
  function schedule() {
    cancelTimer();
    next.dataset.state = !settings.auto || stopped ? 'off' : settings.paused ? 'paused' : 'on';
    if (!settings.auto || stopped) {
      next.textContent = 'Automático desativado.';
      return;
    }
    if (settings.paused) {
      next.textContent = 'Autom\u00e1tico pausado por falha. Resgate manualmente para retomar.';
      return;
    }
    if (running) {
      next.textContent = 'Próximo ciclo após concluir o atual.';
      return;
    }
    const ms = settings.minutes * 60_000;
    const at = new Date(Date.now() + ms);
    next.textContent = `Próximo resgate: ${at.toLocaleTimeString('pt-BR')} (${settings.minutes} min)`;
    timer = setTimeout(() => {
      timer = null;
      if (settings.auto && !stopped && !settings.paused) return claim();
    }, ms);
  }

  function makeError(message, detail = '') {
    const error = new Error(message);
    if (detail) error.diagnostic = detail;
    return error;
  }
  function safeServerError(value, token) {
    const field = typeof value === 'string' ? value
      : value && typeof value.message === 'string' ? value.message : null;
    if (field === null) return 'campo err: ' + (value == null ? 'ausente' : typeof value);
    // Never copy request/response bodies, session secrets or URLs.
    let safe = field;
    if (token) safe = safe.split(token).join('[oculto]');
    safe = safe.slice(0,4096).replace(/https?:\/\/[^\s]+/gi, '[URL oculta]')
      .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[e-mail oculto]')
      .replace(/\b(?:Bearer|Basic)\s+[^\s]+/gi, '[credencial oculta]')
      .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[ID oculto]')
      .replace(/[A-Za-z0-9_+/=-]{24,}/g, '[valor oculto]')
      .replace(/[\u0000-\u001f\u007f]/g, ' ');
    if (/\b(?:token|authorization|cookie|senha|password|session|api[_ -]?key|cpf|email)\s*[:=]/i.test(safe))
      return 'mensagem suprimida por conter dados potencialmente sens\u00edveis';
    return 'err: ' + safe.slice(0, 300).trim();
  }
  function httpFailure(message, action, response, token, detail) {
    return makeError(message, `A\u00e7\u00e3o: ${action} | HTTP ${response.status}${detail === undefined ? '' : '\nRetorno: ' + safeServerError(detail, token)}`);
  }
  function readToken() {
    try { return localStorage.getItem('pmi_token'); }
    catch { return null; }
  }

  // Apenas mensagens inequivocamente relacionadas a ausência de recompensas.
  // Erros desconhecidos não são ignorados: interrompem o ciclo.
  function isEmptyError(err, action) {
    if (!['moonClaimMissions', 'moonClaimAll', 'questclaim'].includes(action)) return false;
    if (typeof err !== 'string') return false;
    const s = err.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    // Exact real-world reply: "Nenhuma missao pronta agora."
    if (/^nenhum(?:a)? (?:missao|missoes|premio|premios|recompensa|recompensas) (?:pront[oa]s?|disponive(?:l|is)) agora[.!]?$/.test(s)) return true;
    if (/^(?:nada (?:pronto |disponivel )?(?:para|a) resgatar agora|(?:nao ha|nao existem?) (?:nada|(?:missoes|premios|recompensas) (?:prontas?|prontos?|concluidas?|concluidos?|completas?|completos?|disponiveis)) (?:para|a) resgatar|nenhum(?:a)? (?:missao|missoes|premio|premios|recompensa|recompensas) (?:concluid[oa]s?|complet[oa]s?|resgatave(?:l|is))(?: (?:para|a) resgatar)?)[.!]?$/.test(s)) return true;
    return /^(?:nada (?:pronto |disponivel )?(?:para|a) resgatar|nenhum(?:a)? (?:missao|missoes|premio|premios|recompensa|recompensas|resgate) (?:pront[oa]s?|disponive(?:l|is)|(?:para|a) resgatar)|(?:missao|recompensa|premio) ja resgatad[oa]|ja resgatad[oa]|no (?:rewards?|missions?|quests?) (?:to claim|available)|nothing to claim)\s*(?:para resgatar)?[.!]?$/i.test(s);
  }

  async function request(token, action, questId) {
    if (!token || readToken() !== token) throw makeError('Sessão alterada ou desconectada.');
    const method = action === 'quests' ? 'GET' : 'POST';
    let url;
    const options = {
      method, credentials: 'same-origin', redirect: 'error', cache: 'no-store',
      referrerPolicy: 'no-referrer', headers: { Accept: 'application/json' }
    };
    if (method === 'GET') {
      url = new URL('/api/quests', location.origin);
      url.searchParams.set('token', token);
    } else {
      if (!ALLOWED.has(action)) throw makeError('Ação não permitida.');
      url = new URL('/api/action', location.origin);
      options.headers['Content-Type'] = 'application/json';
      const payload = { token, action };
      if (action === 'questclaim') {
        if (typeof questId !== 'string' && typeof questId !== 'number') throw makeError('ID de missão inválido.');
        payload.id = questId;
      }
      options.body = JSON.stringify(payload);
    }
    const controller = new AbortController();
    options.signal = controller.signal;
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      let response;
      try { response = await fetch(url.href, options); }
      catch { throw makeError('Falha de conexão ou tempo limite. Confira antes de tentar novamente.'); }
      if (response.status === 401 || response.status === 403) throw httpFailure('Sessão não autorizada.', action, response, token);
      if (response.status === 429) throw httpFailure('O servidor limitou as requisições. Aguarde.', action, response, token);
      // The API may report "nothing to claim" with HTTP 400 and a JSON err.
      // Only an explicit empty-reward message can make that status nonfatal.
      if (!response.ok && response.status !== 400) throw httpFailure(`Resposta HTTP ${response.status}.`, action, response, token);
      let data;
      try { data = await response.json(); }
      catch { throw httpFailure('O servidor não retornou JSON válido.', action, response, token); }
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw httpFailure('Resposta inesperada.', action, response, token);
      if (isEmptyError(data.err, action)) return { empty: true };
      if (!response.ok) throw httpFailure(`Resposta HTTP ${response.status} (retorno não reconhecido).`, action, response, token, data.err ?? null);
      if (data.err) {
        // Não mostra o conteúdo bruto da resposta: pode conter dados de sessão.
        throw httpFailure(`O jogo recusou a operação (${action}).`, action, response, token, data.err ?? null);
      }
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function claim() {
    if (running || stopped) return;
    cancelTimer();
    running = true;
    button.disabled = true;
    const includeQuests = settings.quests;
    const token = readToken();
    let mp = 0, tracks = 0, quests = 0;
    let stage = 'sessão';
    const summary = () => [
      mp > 0 ? `+${mp} MP` : null,
      tracks > 0 ? `${tracks} prêmio(s) de trilha no Correio` : null,
      quests > 0 ? `${quests} diária(s)/semanal(is)` : null
    ].filter(Boolean).join(' • ');
    try {
      if (!token) throw makeError('Entre no jogo antes de resgatar.');
      stage = 'missões do Moon Pass';
      show('Resgatando missões do Moon Pass...');
      const missions = await request(token, 'moonClaimMissions');
      if (!missions.empty) {
        const gained = Number(missions.missoes?.mp);
        if (!Number.isFinite(gained) || gained < 0) throw makeError('Formato de MP não reconhecido.');
        mp = gained;
      }

      stage = 'trilhas do Moon Pass';
      show('Resgatando prêmios das trilhas...');
      const rewards = await request(token, 'moonClaimAll');
      if (!rewards.empty) {
        if (!Array.isArray(rewards.resgatados)) throw makeError('Formato de prêmios não reconhecido.');
        tracks = rewards.resgatados.length;
      }

      if (includeQuests) {
        stage = 'diárias/semanais';
        show('Conferindo diárias e semanais...');
        const response = await request(token, 'quests');
        if (!Array.isArray(response.lista)) throw makeError('Lista de missões não reconhecida.');
        const seen = new Set();
        for (const q of response.lista) {
          if (!q || q.pronta !== true || q.resgatada !== false || q.travada !== false) continue;
          if ((typeof q.id !== 'string' && typeof q.id !== 'number') || seen.has(String(q.id))) continue;
          seen.add(String(q.id));
          const result = await request(token, 'questclaim', q.id);
          if (!result.empty) quests++;
        }
      }
      if (settings.paused) {
        settings.paused = false;
        persist();
      }
      show(summary() || 'Nada pronto para resgatar agora', 'ok');
    } catch (err) {
      const partial = summary();
      const message = err instanceof Error ? err.message : 'Falha inesperada.';
      lastDiagnostic = [
        'Moon Rewards v1.0.6',
        'Hora: ' + new Date().toLocaleString('pt-BR'),
        'Etapa: ' + stage,
        'Erro: ' + message,
        err?.diagnostic || '',
        partial ? 'Confirmado: ' + partial : ''
      ].filter(Boolean).join('\n');
      copyError.textContent = 'Copiar diagn\u00f3stico';
      copyError.hidden = false;
      // Sem tentativas automáticas após uma falha, evitando chamadas repetidas.
      settings.paused = true;
      persist();
      show(`Erro em ${stage}: ${err instanceof Error ? err.message : 'Falha inesperada.'}${partial ? ' | Confirmado: ' + partial : ''}`, 'error');
    } finally {
      running = false;
      button.disabled = false;
      schedule();
    }
  }

  button.addEventListener('click', claim);
  autoInput.addEventListener('change', () => {
    settings.auto = autoInput.checked === true;
    if (settings.auto) settings.paused = false;
    persist();
    schedule();
  });
  interval.addEventListener('change', () => {
    settings.minutes = clamp(interval.value);
    interval.value = String(settings.minutes);
    persist();
    schedule();
  });
  questsInput.addEventListener('change', () => {
    settings.quests = questsInput.checked === true;
    persist();
  });
  window.addEventListener('pagehide', event => {
    // A página saiu; não agenda novos ciclos. BFCache é reativado em pageshow.
    stopped = true;
    cancelTimer();
  });
  window.addEventListener('pageshow', () => {
    stopped = false;
    schedule();
  });

  persist();
  schedule();
})();
