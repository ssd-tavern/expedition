/*! 富兰克林远征 前端 © ssd（类脑 @buyssdcom）保留一切权利。未经作者许可，禁止转载搬运、二次修改、借鉴模仿与任何商业用途，许可条款见仓库 README。 */
(() => {
  // ../../_tools/kernel/src/base/core.js
  var doc = window.parent.document;
  var DEFAULTS = {
    name: "前端",
    prefix: "fs",
    legacyPrefix: "",
    tags: null
  };
  var lineDefaults = [];
  var definers = [];
  var addDefaults = (d) => {
    lineDefaults.push(d);
  };
  var onDefine = (fn) => {
    definers.push(fn);
  };
  var cfg = {};
  var P = "";
  function defineCard(c) {
    Object.keys(cfg).forEach((key) => delete cfg[key]);
    Object.assign(cfg, DEFAULTS, ...lineDefaults, c);
    P = cfg.prefix;
    definers.forEach((fn) => fn(c || {}));
  }
  var k = (name) => P + "-" + name;
  var hook = (name, ...args) => typeof cfg[name] === "function" ? cfg[name](...args) : void 0;
  var warn = (...args) => console.warn("[" + cfg.name + "]", ...args);
  function dbg(tag, e) {
    try {
      if (window.parent.localStorage.getItem(P + "Debug")) console.warn("[" + cfg.name + " dbg]", tag, e);
    } catch (err) {
    }
  }
  function getPref(key, def) {
    try {
      const ls = window.parent.localStorage;
      let v = ls.getItem(P + "Pref:" + key);
      if (v == null && cfg.legacyPrefix) v = ls.getItem(cfg.legacyPrefix + "Pref:" + key);
      return v == null ? def : v;
    } catch (e) {
      return def;
    }
  }
  function setPref(key, v) {
    try {
      window.parent.localStorage.setItem(P + "Pref:" + key, v);
    } catch (e) {
    }
  }
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  // ../../_tools/kernel/src/base/bridge.js
  function safeLastMessageId() {
    try {
      return getLastMessageId();
    } catch (e) {
      return null;
    }
  }
  function chatKey() {
    try {
      return String(SillyTavern.getCurrentChatId() || "");
    } catch (e) {
      return "";
    }
  }
  function readFloor(mid) {
    try {
      return getChatMessages(mid)[0] || null;
    } catch (e) {
      dbg("readFloor", e);
      return null;
    }
  }
  function readFloors() {
    const last = safeLastMessageId();
    if (last == null || last < 0) return [];
    return getChatMessages("0-" + last) || [];
  }
  function floorMvu(mid) {
    try {
      if (!Number.isInteger(mid) || mid < 0) return null;
      const v = getVariables({ type: "message", message_id: mid });
      return v && v.stat_data ? v : null;
    } catch (e) {
      dbg("floorMvu", e);
      return null;
    }
  }
  function lastMvu(mid, lookBack = 6) {
    for (let i = mid; i >= 0 && i > mid - lookBack; i--) {
      const v = floorMvu(i);
      if (v) return v;
    }
    return null;
  }
  var floorVars = (mid) => {
    const v = floorMvu(mid);
    return v ? v.stat_data : null;
  };
  function readOpenings() {
    try {
      const m0 = getChatMessages(0, { include_swipes: true })[0];
      if (!m0 || !Array.isArray(m0.swipes)) return null;
      return { swipes: m0.swipes, cur: m0.swipe_id || 0, data: m0.swipes_data || [] };
    } catch (e) {
      dbg("readOpenings", e);
      return null;
    }
  }
  function currentStat() {
    const last = safeLastMessageId();
    if (last == null) return null;
    const v = lastMvu(last);
    if (v) return v.stat_data;
    if (last === 0) {
      const info = readOpenings();
      const sd = info && info.data[info.cur];
      if (sd && sd.stat_data) return sd.stat_data;
    }
    return null;
  }
  function floorStat(mid) {
    const v = lastMvu(mid);
    let sd = v && v.stat_data;
    if (!sd && mid === 0) sd = currentStat();
    return sd ? _.cloneDeep(_.omit(sd, ["$internal"])) : null;
  }
  async function sendUser(text) {
    const before = safeLastMessageId();
    let message = String(text);
    try {
      if (typeof substitudeMacros === "function") message = substitudeMacros(message);
    } catch (e) {
      dbg("macros", e);
    }
    await createChatMessages([{ role: "user", message }]);
    const after = safeLastMessageId();
    const m = after != null ? readFloor(after) : null;
    if (after !== (before == null ? -1 : before) + 1 || !m || m.role !== "user") return null;
    return after;
  }
  function clearNativeInput() {
    const ta = doc.getElementById("send_textarea");
    if (ta && ta.value) {
      ta.value = "";
      ta.dispatchEvent(new window.parent.Event("input", { bubbles: true }));
    }
  }
  function nativeGenerating() {
    try {
      return typeof builtin === "object" && builtin && typeof builtin.duringGenerating === "function" && !!builtin.duringGenerating();
    } catch (e) {
      return false;
    }
  }
  async function generate() {
    clearNativeInput();
    await SillyTavern.generate("normal");
  }
  async function regenerate() {
    await SillyTavern.generate("regenerate");
  }
  function stopGeneration() {
    try {
      return !!SillyTavern.stopGeneration();
    } catch (e) {
      dbg("stop", e);
      return false;
    }
  }
  async function deleteFloors(ids) {
    for (const id of Array.from(new Set(ids)).sort((x, y) => y - x)) await deleteChatMessages([id]);
    try {
      await eventEmit(tavern_events.MESSAGE_DELETED, (safeLastMessageId() == null ? -1 : safeLastMessageId()) + 1);
    } catch (e) {
      dbg("emitDeleted", e);
    }
  }
  async function editFloors(edits) {
    await setChatMessages(edits, { refresh: "affected" });
    for (const e of edits) {
      try {
        await eventEmit(tavern_events.MESSAGE_EDITED, e.message_id);
        await eventEmit(tavern_events.MESSAGE_UPDATED, e.message_id);
      } catch (err) {
        dbg("emitEdited", err);
      }
    }
  }
  async function switchOpening(n) {
    const info = readOpenings();
    if (!info || n === info.cur || info.swipes[n] == null) return false;
    await setChatMessages([{ message_id: 0, swipe_id: n }]);
    try {
      await eventEmit(tavern_events.MESSAGE_SWIPED, 0);
    } catch (e) {
      dbg("emitSwiped", e);
    }
    return true;
  }
  async function applyPatch(mid, patchText) {
    const old = lastMvu(mid);
    if (!old) throw new Error("这一楼之前没有变量");
    const next = await Mvu.parseMessage(patchText, old);
    if (!next || !next.stat_data) throw new Error("MVU 未返回变量");
    await Mvu.replaceMvuData(next, { type: "message", message_id: mid });
    return { before: old.stat_data, after: next.stat_data };
  }
  function listen(handlers) {
    const E2 = tavern_events;
    [
      E2.MESSAGE_SENT,
      E2.MESSAGE_RECEIVED,
      E2.MESSAGE_EDITED,
      E2.MESSAGE_UPDATED,
      E2.MESSAGE_DELETED,
      E2.MESSAGE_SWIPED,
      E2.USER_MESSAGE_RENDERED,
      E2.CHARACTER_MESSAGE_RENDERED
    ].forEach((name) => eventOn(name, () => handlers.change()));
    eventOn(E2.CHAT_CHANGED, (id) => handlers.chat(id));
  }
  function listenMvu(handlers) {
    if (typeof Mvu !== "object" || !Mvu || !Mvu.events) return false;
    eventOn(Mvu.events.VARIABLE_UPDATE_ENDED, (v, before) => handlers.vars(v, before));
    eventOn(Mvu.events.VARIABLE_INITIALIZED, (v) => handlers.vars(v, null));
    return true;
  }
  function listenButton(name, fn) {
    if (typeof appendInexistentScriptButtons !== "function" || typeof getButtonEvent !== "function") return false;
    appendInexistentScriptButtons([{ name, visible: true }]);
    eventOn(getButtonEvent(name), fn);
    return true;
  }
  function listenStream(onToken, onReasoning) {
    const E2 = tavern_events;
    eventOn(E2.STREAM_TOKEN_RECEIVED, onToken);
    eventOn(E2.STREAM_REASONING_DONE, onReasoning);
    return () => {
      eventRemoveListener(E2.STREAM_TOKEN_RECEIVED, onToken);
      eventRemoveListener(E2.STREAM_REASONING_DONE, onReasoning);
    };
  }

  // ../../_tools/kernel/src/base/parse.js
  var tagRe = (name, flags) => new RegExp("<(/?)" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?=[\\s/>])", flags);
  function canonTags(raw) {
    let s = String(raw == null ? "" : raw);
    const t = cfg.tags || {};
    if (t.content && tagRe(t.content, "i").test(s)) s = s.replace(tagRe("content", "gi"), "<$1x-content").replace(tagRe(t.content, "gi"), "<$1content");
    if (t.options && tagRe(t.options, "i").test(s)) s = s.replace(/<options(?:\s[^<>]*)?>[\s\S]*?<\/options\s*>/gi, "").replace(tagRe(t.options, "gi"), "<$1options");
    return s;
  }
  var keepList = () => (cfg.tags && cfg.tags.keep || []).map((x) => String(x).toLowerCase());
  var keptTag = (name) => keepList().includes(String(name).toLowerCase());
  function holdOpenKept(s) {
    const names = keepList();
    if (!names.length) return s;
    const esc = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    return s.replace(new RegExp("<(?:" + esc + ")(?:\\s[^<>]*)?>[^<]*$", "i"), "").replace(/\s+$/, "");
  }
  var THOUGHT_RE = /<(think|thinking)(?:\s[^<>]*)?>([\s\S]*?)<\/\1\s*>/gi;
  var THOUGHT_OPEN_RE = /<(?:think|thinking)(?:\s[^<>]*)?>([\s\S]*)$/i;
  var CONTENT_OPEN_RE = /<content(?:\s[^<>]*)?>/gi;
  var BLOCK_RE = /<(UpdateVariable)(?:\s[^<>]*)?>[\s\S]*?(?:<\/\1\s*>|$)/gi;
  function lastContentBlock(s) {
    let open = null, m;
    CONTENT_OPEN_RE.lastIndex = 0;
    while (m = CONTENT_OPEN_RE.exec(s)) open = m;
    if (!open) return null;
    const body = s.slice(open.index + open[0].length);
    const end = body.toLowerCase().indexOf("</content>");
    return end >= 0 ? body.slice(0, end) : body;
  }
  function defaultParse(raw, ctx) {
    if (ctx && ctx.role === "user") return { thought: "", main: String(raw == null ? "" : raw).replace(BLOCK_RE, "").trim() };
    const text = canonTags(raw);
    const thoughts = [];
    let rest = text.replace(THOUGHT_RE, (m, tag, body) => {
      thoughts.push(body.trim());
      return "";
    });
    const open = rest.match(THOUGHT_OPEN_RE);
    if (open) {
      thoughts.push(open[1].trim());
      rest = rest.slice(0, open.index);
    }
    const block = lastContentBlock(rest);
    let main = (block != null ? block : rest).replace(BLOCK_RE, "").replace(/<!--[\s\S]*?(?:-->|$)/g, "").replace(/<StatusPlaceHolderImpl\s*\/?>/gi, "").replace(/<\/?[A-Za-z][^<>]*$/, "");
    if (ctx && ctx.streaming) main = holdOpenKept(main);
    main = main.replace(/\n{3,}/g, "\n\n").trim();
    return { thought: thoughts.filter(Boolean).join("\n\n"), main };
  }
  function markPara(text, streaming) {
    const escaped = escapeHtml(text);
    if (streaming) return escaped;
    const q = k("quote");
    return escaped.replace(/“([^”\n]*?)”/g, '<span class="' + q + '">“$1”</span>').replace(/「([^」\n]*?)」/g, '<span class="' + q + '">「$1」</span>').replace(/&quot;([^\n]*?)&quot;/g, '<span class="' + q + '">&quot;$1&quot;</span>').replace(/\*\*/g, "").replace(/\*([^*\n]+?)\*/g, '<span class="' + k("inner") + '">$1</span>');
  }
  var splitParas = (text) => String(text == null ? "" : text).split(/\n+/).map((s) => s.trim()).filter(Boolean);
  function storyBlocks(text, ctx) {
    const out = [];
    splitParas(text).forEach((s) => {
      const own = hook("paraHtml", s, ctx);
      if (typeof own === "string") {
        if (own) out.push({ html: own, block: true });
        return;
      }
      const html = markPara(s, ctx.streaming);
      if (html) out.push({ html, block: false });
    });
    return out;
  }

  // ../../_tools/kernel/src/base/patch.js
  function patchBlock(ops) {
    return "<UpdateVariable>\n<JSONPatch>\n" + JSON.stringify(ops) + "\n</JSONPatch>\n</UpdateVariable>";
  }
  function diffPatch(before, after) {
    const ops = [];
    let bad = false;
    const walk = (b, a, path) => {
      const keys = /* @__PURE__ */ new Set([...Object.keys(b || {}), ...Object.keys(a || {})]);
      for (const k2 of keys) {
        if (/[/~]/.test(k2)) {
          bad = true;
          return;
        }
        const p = path + "/" + k2;
        const bv = b ? b[k2] : void 0, av = a ? a[k2] : void 0;
        if (_.isEqual(bv, av)) continue;
        if (av === void 0) ops.push({ op: "remove", path: p });
        else if (bv === void 0) ops.push({ op: "insert", path: p, value: av });
        else if (_.isPlainObject(bv) && _.isPlainObject(av)) walk(bv, av, p);
        else if (typeof bv === "number" && typeof av === "number") ops.push({ op: "delta", path: p, value: av - bv });
        else ops.push({ op: "replace", path: p, value: av });
      }
    };
    walk(before, after, "");
    return bad ? null : ops;
  }

  // ../../_tools/kernel/src/base/run.js
  var lines = [];
  function each(name, ...args) {
    lines.forEach((l) => {
      try {
        if (typeof l[name] === "function") l[name](...args);
      } catch (e) {
        warn(name + " 出错", e);
      }
    });
  }
  var cover = false;
  var covered = () => cover;
  function setCovered(on) {
    const was = cover;
    cover = !!on;
    if (was && !cover) each("uncovered");
  }
  var pending = false;
  function notifyChange() {
    each("dirty");
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      each("change");
    }, 0);
  }
  function onVars(vars, before) {
    notifyChange();
    each("vars", vars, before);
  }
  async function waitMvu() {
    if (typeof waitGlobalInitialized !== "function") return;
    await Promise.race([waitGlobalInitialized("Mvu"), new Promise((r) => setTimeout(r, 15e3))]);
  }
  async function init() {
    try {
      await waitMvu();
    } catch (e) {
      dbg("waitMvu", e);
    }
    if (!listenMvu({ vars: onVars })) {
      warn("未等到 MVU，就绪后自动接入");
      if (typeof waitGlobalInitialized === "function") {
        waitGlobalInitialized("Mvu").then(() => {
          if (listenMvu({ vars: onVars })) notifyChange();
        }).catch((e) => dbg("lateMvu", e));
      }
    }
    for (const l of lines) if (typeof l.mount === "function") await l.mount();
  }
  function onPageHide() {
    [...lines].reverse().forEach((l) => {
      try {
        if (typeof l.unmount === "function") l.unmount();
      } catch (e) {
        dbg("pagehide", e);
      }
    });
  }
  function start(...ls) {
    lines = ls.filter(Boolean);
    let chatId = null;
    try {
      chatId = SillyTavern.getCurrentChatId();
    } catch (e) {
      dbg("getChatId", e);
    }
    listen({
      change: notifyChange,
      chat: (id) => {
        if (chatId !== null && chatId !== id) {
          try {
            reloadIframe();
          } catch (e) {
            dbg("reloadIframe", e);
          }
        } else chatId = id;
      }
    });
    window.addEventListener("pagehide", onPageHide);
    const run = () => init().catch((e) => warn("启动失败", e));
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
    else run();
  }

  // ../../_tools/kernel/src/shell/config.js
  var ID_SUFFIX = {
    host: "shell-host",
    root: "shell-root",
    entry: "entry",
    paper: "paper",
    status: "status",
    writing: "writing",
    textarea: "textarea",
    send: "send",
    regen: "regen",
    del: "del",
    delbar: "delbar",
    delCount: "del-count",
    delCancel: "del-cancel",
    delConfirm: "del-confirm",
    jump: "jump"
  };
  var shellIds = (prefix) => Object.fromEntries(Object.entries(ID_SUFFIX).map(([key, s]) => [key, prefix + "-" + s]));
  var svg = (inner) => '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + "</svg>";
  var PEN = svg('<path d="M4 20l1-5L16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 2z"/><path d="M14.5 5.5l3 3"/>');
  var SIDE = svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>');
  var ASIDE = svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>');
  var TEXT = {
    send: "发送",
    stop: "停止",
    sendLabel: "发送",
    stopLabel: "停止",
    writing: "续写中……",
    thinking: "思考中……",
    stopped: "已停止",
    stopping: "停止中……",
    noReply: "未收到回复，可重写上一条",
    noBody: "回复中没有正文，可重写上一条",
    recording: "发送中……",
    sendFail: "消息未能发出",
    error: "出错: ",
    generating: "酒馆正在生成，请稍候",
    deleting: "删除中……",
    noFloor: "没有可删除的楼层",
    noRegenOpening: "开场白不可重写，请先发言",
    delIdle: "请选择要删除的楼层",
    delIdleTail: "请选择起始楼层，该楼至末楼将一并删除",
    delCount: (n) => "已选 " + n + " 楼",
    delCountTail: (n) => "已选至末楼，共 " + n + " 楼",
    delBtn: (n) => "删除 " + n + " 楼",
    delBtnIdle: "删除",
    delArmed: (n) => "再次点击以删除 " + n + " 楼",
    floorNo: (n) => "#" + n,
    editing: "改写中……",
    editEmpty: "内容为空，未作修改",
    editLabel: PEN,
    editHint: "改写此楼",
    editTitle: "Ctrl+Enter 保存, Esc 取消",
    editSave: "保存",
    editCancel: "取消",
    earlier: (n) => "另有 " + n + " 楼较早内容，点击展开",
    thought: "思维链",
    thinkingAlt: "思考中",
    patchFail: "变量未能写入，消息已撤回，请重新发送",
    undoFail: "变量未能写入，请删除此楼后重新发送",
    renderFail: "正文未能渲染，请重新进入",
    sideLabel: SIDE,
    sideHint: "收起侧栏",
    sideTopLabel: SIDE,
    sideTopHint: "展开侧栏",
    asideLabel: ASIDE,
    asideHint: "右栏",
    delLabel: "删",
    delHint: "删除楼层",
    delCancel: "取消",
    regenLabel: "重写",
    regenHint: "删除上一条回复并重新生成",
    placeholder: "请输入内容",
    jumpLabel: "↓",
    jumpHint: "回到末尾"
  };
  addDefaults({
    roleClass: { user: "user", ai: "ai" },
    windowSize: 30,
    deleteMode: "pick",
    entryButton: "",
    autoEnter: false,
    fonts: [],
    escClosers: []
  });
  var ROLE = { user: "user", ai: "ai" };
  var SEL = {};
  var T = {};
  onDefine((c) => {
    cfg.roleClass = Object.assign({}, ROLE, c.roleClass);
    Object.keys(SEL).forEach((key) => delete SEL[key]);
    Object.assign(SEL, shellIds(cfg.prefix), c.sel);
    Object.keys(T).forEach((key) => delete T[key]);
    Object.assign(T, TEXT, c.text);
  });
  var ui = {
    mode: "idle",
    gen: null,
    stopAsked: false,
    del: /* @__PURE__ */ new Set(),
    edit: null
  };
  var mode = () => ui.mode;
  var busy = () => ui.mode === "sending" || ui.mode === "generating";

  // ../../_tools/kernel/src/shell/base-css.js
  function frameCss() {
    const c = "." + P + "-", R3 = "#" + SEL.root;
    return `
${R3} { position: relative; overflow: hidden; }
${c}side, ${c}aside { position: relative; flex: none; min-width: 0; }
${c}side { width: var(--side-w, 260px); }
${c}aside { width: var(--aside-w, 320px); }
${c}main { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; }
${c}topbar { flex: none; display: flex; align-items: center; }
${c}top-body { flex: 1; min-width: 0; }
${c}top-btn { flex: none; cursor: pointer; }
${c}side-btn { position: absolute; top: 8px; right: 8px; z-index: 1; cursor: pointer; }
${R3}[data-side="open"]:not([data-narrow]) ${c}top-btn[data-toggle="side"] { display: none; }
/* 不得使用 display: none 隐藏页面，否则会丢失滚动位置与输入框高度 */
${c}pages { position: relative; flex: 1; min-height: 0; }
${c}page { position: absolute; inset: 0; visibility: hidden; }
${c}page${c}on { visibility: visible; }
${c}story { display: flex; flex-direction: column; }
${c}story > #${SEL.paper} { flex: 1; min-height: 0; }
${R3}[data-side="closed"] ${c}side { margin-left: calc(-1 * var(--side-w, 260px)); visibility: hidden; }
${R3}[data-aside="closed"] ${c}aside { margin-right: calc(-1 * var(--aside-w, 320px)); visibility: hidden; }
${c}grip { position: relative; z-index: 2; flex: none; width: 0; touch-action: none; }
${c}grip::after { content: ''; position: absolute; top: 0; bottom: 0; left: -4px; width: 8px; cursor: col-resize; }
${R3}[data-side="closed"] [data-grip="side"], ${R3}[data-aside="closed"] [data-grip="aside"] { display: none; }
${R3}${c}resizing { cursor: col-resize; user-select: none; -webkit-user-select: none; }
${c}scrim { position: absolute; inset: 0; z-index: 10; visibility: hidden; opacity: 0; cursor: pointer; pointer-events: none; }

${R3}[data-narrow] :is(${c}side, ${c}aside) { position: absolute; top: 0; bottom: 0; z-index: 3; width: var(--drawer-w, min(84%, 360px)); margin: 0; }
${R3}[data-narrow] ${c}side { left: 0; transform: translateX(-100%); }
${R3}[data-narrow] ${c}aside { right: 0; transform: translateX(100%); }
${R3}[data-narrow][data-side="open"] ${c}side, ${R3}[data-narrow][data-aside="open"] ${c}aside { transform: none; }
${R3}[data-narrow][data-side="open"] ${c}main { transform: translateX(var(--drawer-w, min(84%, 360px))); }
${R3}[data-narrow][data-aside="open"] ${c}main { transform: translateX(calc(-1 * var(--drawer-w, min(84%, 360px)))); }
${R3}[data-narrow] ${c}grip { display: none; }
${R3}[data-narrow]:is([data-side="open"], [data-aside="open"]) ${c}scrim { visibility: visible; opacity: 1; pointer-events: auto; }

${R3}${c}sliding :is(${c}side, ${c}aside, ${c}main, ${c}scrim) { transition: margin var(--frame-dur, .24s) var(--frame-ease, ease), transform var(--frame-dur, .24s) var(--frame-ease, ease), opacity var(--frame-dur, .24s) var(--frame-ease, ease), visibility 0s; }
${R3}${c}sliding[data-side="closed"] ${c}side, ${R3}${c}sliding[data-aside="closed"] ${c}aside, ${R3}${c}sliding:not([data-side="open"], [data-aside="open"]) ${c}scrim { transition-delay: 0s, 0s, 0s, var(--frame-dur, .24s); }
@media (prefers-reduced-motion: reduce) { ${R3}${c}sliding :is(${c}side, ${c}aside, ${c}main, ${c}scrim) { transition: none; } }
`;
  }
  function baseCss() {
    const c = "." + P + "-";
    return `
/* 5000 高于酒馆自身界面（最高 4100），低于插件浮层（9000 起）与酒馆弹窗（9999 起） */
/* 须使用视口单位：酒馆 html 带 transform，fixed 以其为包含块，手机端高度为 0 */
:host(#${SEL.host}) { all: initial !important; position: fixed !important; left: 0 !important; top: 0 !important;
  width: 100vw !important; width: 100dvw !important; height: 100vh !important; height: 100dvh !important;
  z-index: 5000 !important; display: block !important; }
:host(#${SEL.entry}) { all: initial !important; }
:host(#${SEL.host}[data-visible="false"]), :host(#${SEL.entry}[data-visible="false"]) { display: none !important; }

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
button, input, textarea, select { font: inherit; color: inherit; background: none; border: none; border-radius: 0; outline: none; }
[disabled] { cursor: not-allowed; }
#${SEL.root} { display: flex; width: 100%; height: 100%; -webkit-tap-highlight-color: transparent; }

#${SEL.paper} { overflow-y: auto; }
#${SEL.delbar} { display: none; }
#${SEL.delbar}${c}show { display: flex; }
#${SEL.jump} { display: none; }
#${SEL.jump}${c}show { display: block; }
${c}th-body { display: none; white-space: pre-wrap; }
${c}thought${c}open ${c}th-body { display: block; }
${c}turn${c}selable { cursor: pointer; }
#${SEL.paper}:is([data-mode="sending"], [data-mode="generating"], [data-mode="deleting"]) ${c}pen { visibility: hidden; }
${c}story-edit { scroll-margin: 24px; }
${c}story-edit textarea { display: block; width: 100%; resize: none; max-height: 50vh; overflow-y: auto; }
` + (cfg.layout ? frameCss() : "");
  }

  // ../../_tools/kernel/src/shell/frame.js
  var PANELS = ["side", "aside"];
  var OPEN_BY_DEFAULT = { side: true, aside: false };
  var WIDTH = { side: [180, 480], aside: [220, 560] };
  var MAIN_MIN = 320;
  var STORY = "story";
  var root = null;
  var win = null;
  var observer = null;
  var narrow = false;
  var page = STORY;
  var slideTimer = null;
  var slot = (v) => typeof v === "function" ? v() : v || "";
  var has = (which) => cfg.layout[which] != null;
  var cls = (name) => "." + k(name);
  function storyHtml() {
    return `<div id="${SEL.paper}"></div>
<div id="${SEL.status}"></div>
<div id="${SEL.writing}">
  <button id="${SEL.del}" title="${T.delHint}">${T.delLabel}</button>
  <button id="${SEL.regen}" title="${T.regenHint}">${T.regenLabel}</button>
  <textarea id="${SEL.textarea}" rows="1" placeholder="${T.placeholder}"></textarea>
  <button id="${SEL.send}" title="${T.send}">${T.sendLabel}</button>
</div>
<div id="${SEL.delbar}"><span id="${SEL.delCount}"></span><button id="${SEL.delCancel}">${T.delCancel}</button><button id="${SEL.delConfirm}" disabled>${T.delBtnIdle}</button></div>
<button id="${SEL.jump}" title="${T.jumpHint}">${T.jumpLabel}</button>`;
  }
  var toggleHtml = (which, name, text) => has(which) ? `<button class="${k(name)}" data-toggle="${which}" title="${T[text + "Hint"]}">${T[text + "Label"]}</button>` : "";
  function frameHtml() {
    const L = cfg.layout;
    const story = L.story == null ? storyHtml() : slot(L.story);
    return (has("side") ? `<div class="${k("side")}">${toggleHtml("side", "side-btn", "side")}${slot(L.side)}</div><div class="${k("grip")}" data-grip="side"></div>` : "") + `<div class="${k("main")}">
  <div class="${k("topbar")}">${toggleHtml("side", "top-btn", "sideTop")}<div class="${k("top-body")}">${slot(L.top)}</div>${toggleHtml("aside", "top-btn", "aside")}</div>
  <div class="${k("pages")}">
    <div class="${k("page")} ${k("story")} ${k("on")}" data-page="${STORY}">${story}</div>` + (L.pages || []).map((key) => `<div class="${k("page")}" data-page="${key}"></div>`).join("") + `</div>
  <div class="${k("scrim")}"></div>
</div>` + (has("aside") ? `<div class="${k("grip")}" data-grip="aside"></div><div class="${k("aside")}">${slot(L.aside)}</div>` : "");
  }
  var panelOpen = (which) => !!root && root.dataset[which] === "open";
  var openByDefault = (which) => {
    const v = cfg.layout[which + "Open"];
    return v == null ? OPEN_BY_DEFAULT[which] : !!v;
  };
  var wantOpen = (which) => getPref(which, openByDefault(which) ? "open" : "closed") === "open";
  function put(which, open) {
    if (has(which)) root.dataset[which] = open ? "open" : "closed";
  }
  function slideMs() {
    const raw = win.getComputedStyle(root).getPropertyValue("--frame-dur").trim();
    const ms = raw.endsWith("ms") ? parseFloat(raw) : raw.endsWith("s") ? parseFloat(raw) * 1e3 : 240;
    return (ms > 0 ? ms : 240) + 120;
  }
  function slide() {
    root.classList.add(k("sliding"));
    clearTimeout(slideTimer);
    slideTimer = setTimeout(() => {
      if (root) root.classList.remove(k("sliding"));
    }, slideMs());
  }
  function setPanel(which, open) {
    if (!root || !has(which) || panelOpen(which) === !!open) return;
    slide();
    if (narrow && open) PANELS.forEach((p) => put(p, false));
    put(which, open);
    if (!narrow) setPref(which, open ? "open" : "closed");
  }
  var togglePanel = (which) => setPanel(which, !panelOpen(which));
  var closeDrawers = () => PANELS.forEach((p) => setPanel(p, false));
  var drawerCloser = { isOpen: () => narrow && PANELS.some(panelOpen), close: closeDrawers };
  function syncFrame() {
    if (!root) return;
    const w = root.getBoundingClientRect().width;
    if (!w) return;
    const now = w <= (cfg.layout.narrow || 920);
    if (now === narrow) return;
    narrow = now;
    root.toggleAttribute("data-narrow", now);
    PANELS.forEach((p) => put(p, now ? false : wantOpen(p)));
  }
  function setWidth(which, px) {
    const [min, max] = cfg.layout[which + "Width"] || WIDTH[which];
    const other = PANELS.find((p) => p !== which);
    const otherEl = panelOpen(other) ? root.querySelector(cls(other)) : null;
    const room = root.getBoundingClientRect().width - (otherEl ? otherEl.getBoundingClientRect().width : 0) - MAIN_MIN;
    const w = Math.round(Math.max(min, Math.min(px, max, room > min ? room : max)));
    root.style.setProperty("--" + which + "-w", w + "px");
    return w;
  }
  function onGripDown(e) {
    const grip = e.target.closest("[data-grip]");
    if (!grip || e.button) return;
    e.preventDefault();
    const which = grip.dataset.grip;
    const dir = which === "side" ? 1 : -1;
    const startX = e.clientX, startW = root.querySelector(cls(which)).getBoundingClientRect().width;
    let w = startW;
    const move = (ev) => {
      w = setWidth(which, startW + dir * (ev.clientX - startX));
    };
    const up = () => {
      win.removeEventListener("pointermove", move);
      win.removeEventListener("pointerup", up);
      win.removeEventListener("pointercancel", up);
      if (root) root.classList.remove(k("resizing"));
      if (w !== startW) setPref(which + "W", String(w));
    };
    root.classList.add(k("resizing"));
    win.addEventListener("pointermove", move);
    win.addEventListener("pointerup", up);
    win.addEventListener("pointercancel", up);
    try {
      grip.setPointerCapture(e.pointerId);
    } catch (err) {
    }
  }
  var currentPage = () => page;
  var pageEl = (key) => root ? root.querySelector(cls("page") + '[data-page="' + key + '"]') : null;
  function markNav() {
    root.querySelectorAll("[data-goto]").forEach((el) => el.classList.toggle(k("on"), el.dataset.goto === page));
  }
  function switchPage(key) {
    if (!root || key === page || !pageEl(key)) return false;
    const prev = page;
    page = key;
    root.dataset.page = key;
    root.querySelectorAll(cls("page")).forEach((el) => el.classList.toggle(k("on"), el.dataset.page === key));
    markNav();
    hook("onPage", key, prev);
    return true;
  }
  function onClick(e) {
    const toggle = e.target.closest("[data-toggle]");
    if (toggle) {
      togglePanel(toggle.dataset.toggle);
      return;
    }
    if (e.target.closest(cls("scrim"))) {
      closeDrawers();
      return;
    }
    const go = e.target.closest("[data-goto]");
    if (go) {
      switchPage(go.dataset.goto);
      if (narrow) closeDrawers();
    }
  }
  function mountFrame(el) {
    root = el;
    win = el.ownerDocument.defaultView;
    narrow = false;
    page = STORY;
    root.innerHTML = frameHtml();
    root.dataset.page = STORY;
    PANELS.forEach((p) => {
      put(p, wantOpen(p));
      const w = parseInt(getPref(p + "W", ""), 10);
      if (has(p) && w > 0) root.style.setProperty("--" + p + "-w", w + "px");
    });
    markNav();
    root.addEventListener("click", onClick);
    root.addEventListener("pointerdown", onGripDown);
    win.addEventListener("resize", syncFrame);
    if (win.ResizeObserver) {
      observer = new win.ResizeObserver(syncFrame);
      observer.observe(root);
    }
  }
  function unmountFrame() {
    if (win) win.removeEventListener("resize", syncFrame);
    if (observer) observer.disconnect();
    clearTimeout(slideTimer);
    root = win = observer = null;
  }

  // ../../_tools/kernel/src/shell/mount.js
  var host = null;
  var shadow = null;
  var root2 = null;
  var entryHost = null;
  var entryShadow = null;
  var entryDrawn = "";
  var hideStyle = null;
  var fontLinks = [];
  var $id = (id) => shadow ? shadow.getElementById(id) : null;
  var shellRoot = () => root2;
  var shellHost = () => host;
  var cssText = () => typeof cfg.css === "function" ? cfg.css() : cfg.css || "";
  function shieldKeys(el) {
    ["keydown", "keyup", "keypress"].forEach((type) => el.addEventListener(type, (e) => e.stopPropagation()));
  }
  function mountShell() {
    [SEL.host, SEL.entry].forEach((id) => {
      const old = doc.getElementById(id);
      if (old) old.remove();
    });
    cfg.fonts.forEach((href) => {
      const link = doc.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      doc.head.appendChild(link);
      fontLinks.push(link);
    });
    host = doc.createElement("div");
    host.id = SEL.host;
    host.dataset.visible = "false";
    shadow = host.attachShadow({ mode: "open" });
    const style2 = doc.createElement("style");
    style2.textContent = cssText();
    root2 = doc.createElement("div");
    root2.id = SEL.root;
    root2.className = cfg.prefix + "-shell";
    if (cfg.layout) mountFrame(root2);
    else root2.innerHTML = cfg.skeleton();
    shadow.append(style2, root2);
    shieldKeys(host);
    doc.body.appendChild(host);
    entryHost = doc.createElement("div");
    entryHost.id = SEL.entry;
    entryHost.dataset.visible = "false";
    entryShadow = entryHost.attachShadow({ mode: "open" });
    hideStyle = doc.createElement("style");
    hideStyle.textContent = "#sheld { display: none !important; }";
    doc.head.appendChild(hideStyle);
    hideStyle.disabled = true;
    hook("mount", root2);
  }
  function unmountShell() {
    unmountFrame();
    [host, entryHost, hideStyle, ...fontLinks].forEach((el) => {
      if (el) el.remove();
    });
    host = shadow = root2 = entryHost = entryShadow = hideStyle = null;
    entryDrawn = "";
    fontLinks.length = 0;
  }
  var isShellVisible = () => !!host && host.dataset.visible === "true";
  function setShellVisible(on) {
    if (host) host.dataset.visible = on ? "true" : "false";
    setCovered(!!host && !!on);
  }
  function setNativeHidden(on) {
    if (hideStyle) hideStyle.disabled = !on;
  }
  function renderEntry(onEnter) {
    if (!entryHost) return;
    const html = isShellVisible() ? "" : hook("entryHtml") || "";
    if (!html) {
      entryHost.dataset.visible = "false";
      entryShadow.innerHTML = "";
      entryDrawn = "";
      return;
    }
    const parent = hook("entryParent") || doc.body;
    if (entryHost.parentNode !== parent) parent.appendChild(entryHost);
    if (html !== entryDrawn) {
      entryShadow.innerHTML = "<style>" + cssText() + "</style>" + html;
      entryShadow.querySelectorAll("[data-enter]").forEach((el) => el.addEventListener("click", onEnter));
      entryDrawn = html;
    }
    entryHost.dataset.visible = "true";
  }

  // ../../_tools/kernel/src/shell/story.js
  var parse = (raw, ctx) => (cfg.parse || defaultParse)(raw, ctx) || { thought: "", main: "" };
  var parsed = /* @__PURE__ */ new Map();
  var varCache = /* @__PURE__ */ new Map();
  var foldOpen = /* @__PURE__ */ new Set();
  var windowCount = 0;
  var loadingEarlier = false;
  function invalidate(all) {
    varCache.clear();
    if (all) {
      parsed.clear();
      foldOpen.clear();
      windowCount = cfg.windowSize;
    }
    hook("onInvalidate", !!all);
  }
  function floorVars2(mid) {
    if (!varCache.has(mid)) varCache.set(mid, floorVars(mid));
    return varCache.get(mid);
  }
  function turnData(m) {
    const hit2 = parsed.get(m.message_id);
    const sig2 = m.extra ? JSON.stringify(m.extra) : "";
    if (hit2 && hit2.src === m.message && hit2.sig === sig2) return hit2;
    const role = m.role === "user" ? "user" : "assistant";
    const r = parse(m.message, { role, streaming: false, mid: m.message_id, message: m });
    const ex = m.extra || {};
    const native = role === "user" ? "" : ex.reasoning || ex.extra && ex.extra.reasoning || "";
    const data = { src: m.message, sig: sig2, role, mid: m.message_id, text: r.main || "", thought: native || r.thought || "" };
    parsed.set(m.message_id, data);
    return data;
  }
  var floorEmpty = (m) => {
    const d = turnData(m);
    return !d.text && !d.thought;
  };
  var floorText = (mid) => (parsed.get(mid) || {}).text || "";
  var paper = () => $id(SEL.paper);
  function nearBottom(log) {
    return log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  }
  function updateJumpBtn() {
    const log = paper(), btn = $id(SEL.jump);
    if (!log || !btn) return;
    btn.classList.toggle(k("show"), ui.mode !== "editing" && log.scrollHeight > log.clientHeight && !nearBottom(log));
  }
  function scrollStoryToEnd(smooth) {
    const log = paper();
    if (!log) return;
    if (smooth && log.scrollTo) log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
    else log.scrollTop = log.scrollHeight;
    updateJumpBtn();
  }
  var isAi = (data) => data.role !== "user";
  var headHtml = (mid) => hook("floorHead", mid) || "";
  var footInner = (mid) => hook("floorFoot", mid) || "";
  function thoughtFoldHtml(thought, mid, open) {
    const midAttr = mid == null ? "" : ' data-fold-mid="' + mid + '"';
    const head2 = hook("thoughtHeadHtml");
    return '<div class="' + k("thought") + (open ? " " + k("open") : "") + '"' + midAttr + '><button class="' + k("th-head") + '" title="' + T.thought + '">' + (head2 == null ? T.thought : head2) + '</button><div class="' + k("th-body") + '">' + escapeHtml(thought) + "</div></div>";
  }
  function turnEl(data) {
    const cls3 = k(data.role === "user" ? cfg.roleClass.user : cfg.roleClass.ai);
    const el = doc.createElement("div");
    el.className = k("turn") + " " + cls3;
    el.dataset.mid = data.mid;
    el.innerHTML = '<div class="' + k("ftools") + '"><span class="' + k("fno") + '">' + T.floorNo(data.mid) + '</span><button class="' + k("pen") + '" title="' + T.editHint + '">' + T.editLabel + '</button></div><div class="' + k("text") + '"></div>';
    return el;
  }
  function setHtml(el, html) {
    if (el.innerHTML !== html) el.innerHTML = html;
  }
  var paraSrc = /* @__PURE__ */ new WeakMap();
  function syncParas(body, parts) {
    const kids2 = body.children;
    for (let i = 0; i < parts.length; i++) {
      const { html, block } = parts[i];
      let el = i < kids2.length ? kids2[i] : null;
      if (!el || el.tagName === "DIV" !== block) {
        const fresh = doc.createElement(block ? "div" : "p");
        if (block) fresh.className = k("block");
        if (el) body.replaceChild(fresh, el);
        else body.appendChild(fresh);
        el = fresh;
      }
      if (paraSrc.get(el) !== html) {
        el.innerHTML = html;
        paraSrc.set(el, html);
      }
    }
    while (kids2.length > parts.length) body.removeChild(kids2[kids2.length - 1]);
  }
  function syncTurn(el, data) {
    if (el.classList.contains(k("editing"))) return;
    const textEl = el.querySelector(":scope > ." + k("text"));
    syncParas(textEl, storyBlocks(data.text, { streaming: false, mid: data.mid, role: data.role }));
    let fold = el.querySelector(":scope > ." + k("thought"));
    if (data.thought) {
      const open = foldOpen.has(data.mid);
      if (!fold) {
        const tools = el.querySelector(":scope > ." + k("ftools"));
        tools.insertAdjacentHTML("afterend", thoughtFoldHtml(data.thought, data.mid, open));
        fold = tools.nextElementSibling;
      }
      fold.classList.toggle(k("open"), open);
      setHtml(fold.querySelector("." + k("th-body")), escapeHtml(data.thought));
    } else if (fold) {
      fold.remove();
    }
    if (!isAi(data)) return;
    let head2 = el.querySelector(":scope > ." + k("fh-wrap"));
    const hh = headHtml(data.mid);
    if (hh) {
      if (!head2) {
        head2 = doc.createElement("div");
        head2.className = k("fh-wrap");
        el.insertBefore(head2, textEl);
      }
      setHtml(head2, hh);
    } else if (head2) {
      head2.remove();
    }
    let foot = el.querySelector(":scope > ." + k("ff-wrap"));
    const fh = footInner(data.mid);
    if (fh) {
      if (!foot) {
        foot = doc.createElement("div");
        foot.className = k("ff-wrap");
        foot.dataset.footMid = data.mid;
        el.appendChild(foot);
      }
      setHtml(foot, fh);
    } else if (foot) {
      foot.remove();
    }
  }
  function toggleFold(head2) {
    const fold = head2.closest("." + k("thought"));
    const open = !fold.classList.contains(k("open"));
    fold.classList.toggle(k("open"), open);
    const midAttr = fold.dataset.foldMid;
    if (midAttr != null) {
      if (open) foldOpen.add(+midAttr);
      else foldOpen.delete(+midAttr);
    }
  }
  var hidesExtras = () => ui.mode !== "idle" && ui.mode !== "editing";
  var tailNodes = [];
  function refreshTail() {
    const log = paper();
    if (!log) return;
    tailNodes.forEach((n) => n.remove());
    tailNodes = [];
    if (hidesExtras()) return;
    const html = hook("tailHtml");
    if (!html) return;
    const tpl = doc.createElement("template");
    tpl.innerHTML = html;
    tailNodes = Array.from(tpl.content.children);
    tailNodes.forEach((n) => log.appendChild(n));
  }
  function loadEarlier() {
    if (ui.mode !== "idle") return;
    loadingEarlier = true;
    windowCount += cfg.windowSize;
    renderStoryLog();
    loadingEarlier = false;
  }
  function renderStoryLog() {
    const log = paper();
    if (!log) return;
    try {
      if (!windowCount) windowCount = cfg.windowSize;
      const cold2 = !log.querySelector(":scope > ." + k("turn") + "[data-mid]");
      const stick = cold2 || nearBottom(log);
      const prevTop = log.scrollTop, prevHeight = log.scrollHeight;
      let floors = readFloors();
      if (ui.gen) floors = floors.filter((m) => m.message_id <= ui.gen.baseline);
      const start2 = Math.max(0, floors.length - windowCount);
      const inWindow = floors.slice(start2);
      const shown4 = inWindow.map(turnData).filter((d) => d.text || d.thought);
      const keep = new Set(inWindow.map((m) => m.message_id));
      for (const mid of parsed.keys()) if (!keep.has(mid)) parsed.delete(mid);
      const want = new Set(shown4.map((d) => d.mid));
      const have = /* @__PURE__ */ new Map();
      for (const child of Array.from(log.children)) {
        if (child.dataset.streamGenid) continue;
        const mid = child.dataset.mid == null ? null : +child.dataset.mid;
        if (mid != null && want.has(mid) && child.classList.contains(k("turn"))) have.set(mid, child);
        else if (!tailNodes.includes(child)) child.remove();
      }
      let cursor = log.firstElementChild;
      for (const data of shown4) {
        let el = have.get(data.mid);
        if (!el) {
          el = turnEl(data);
          log.insertBefore(el, cursor);
        } else if (el !== cursor) log.insertBefore(el, cursor);
        else cursor = cursor.nextElementSibling;
        syncTurn(el, data);
        const deleting = ui.mode === "deleting" && data.mid >= 1;
        el.classList.toggle(k("selable"), deleting);
        el.classList.toggle(k("delsel"), deleting && ui.del.has(data.mid));
      }
      if (start2 > 0) {
        const btn = doc.createElement("button");
        btn.className = k("earlier");
        btn.textContent = T.earlier(start2);
        btn.disabled = ui.mode !== "idle";
        log.insertBefore(btn, log.firstChild);
      }
      refreshTail();
      if (floors.length <= 1 && (cold2 || prevTop === 0)) log.scrollTop = 0;
      else if (stick) log.scrollTop = log.scrollHeight;
      else if (loadingEarlier) log.scrollTop = prevTop + (log.scrollHeight - prevHeight);
      else log.scrollTop = prevTop;
      updateJumpBtn();
    } catch (e) {
      warn("正文渲染失败", e);
      if (!log.childElementCount) setStoryStatus(T.renderFail);
    }
  }
  function setStoryStatus(text) {
    const el = $id(SEL.status);
    if (el) el.textContent = text || "";
  }
  function paintStream(genId, fullText, reasoning) {
    const log = paper();
    if (!log) return;
    const r = parse(fullText, { role: "assistant", streaming: true, mid: null, message: null });
    const thought = reasoning || r.thought || "";
    const stick = nearBottom(log);
    let el = log.querySelector(':scope > [data-stream-genid="' + genId + '"]');
    if (!el) {
      el = doc.createElement("div");
      el.className = k("turn") + " " + k(cfg.roleClass.ai);
      el.dataset.streamGenid = genId;
      log.appendChild(el);
    }
    const thinking = !r.main && !!thought;
    setStoryStatus(thinking ? T.thinking : T.writing);
    if (thinking) {
      el.classList.add(k("thinking-turn"));
      const inner = hook("thinkingHtml");
      setHtml(el, '<div class="' + k("thinking") + '">' + (inner == null ? T.thinkingAlt : inner) + "</div>");
    } else {
      if (el.classList.contains(k("thinking-turn")) || !el.querySelector(":scope > ." + k("text"))) {
        el.classList.remove(k("thinking-turn"));
        el.innerHTML = (thought ? thoughtFoldHtml(thought, null, false) : "") + '<div class="' + k("text") + '"></div>';
      }
      syncParas(el.querySelector(":scope > ." + k("text")), storyBlocks(r.main || "…", { streaming: true, mid: null, role: "assistant" }));
    }
    if (stick) log.scrollTop = log.scrollHeight;
    updateJumpBtn();
  }
  function clearStream() {
    const log = paper();
    if (log) log.querySelectorAll(":scope > [data-stream-genid]").forEach((el) => el.remove());
  }

  // ../../_tools/kernel/src/shell/compose.js
  var errText = (e) => T.error + (e && e.message ? e.message : e);
  var composing = (e) => e.isComposing || e.keyCode === 229;
  function setMode(m) {
    ui.mode = m;
    const on = busy();
    const ta = $id(SEL.textarea), send = $id(SEL.send), regen = $id(SEL.regen), del = $id(SEL.del);
    if (ta) ta.disabled = on;
    if (send) {
      send.innerHTML = on ? T.stopLabel : T.sendLabel;
      send.title = on ? T.stop : T.send;
    }
    if (regen) regen.disabled = on;
    if (del) del.disabled = on;
    const row2 = $id(SEL.writing), bar = $id(SEL.delbar), log = $id(SEL.paper);
    if (log) log.dataset.mode = m;
    if (row2) row2.style.display = m === "deleting" ? "none" : "";
    if (bar) bar.classList.toggle(k("show"), m === "deleting");
  }
  function settle() {
    setMode("idle");
    invalidate();
    hook("render");
    renderStoryLog();
    hook("recheck");
  }
  function autogrowTA() {
    const ta = $id(SEL.textarea);
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = ta.scrollHeight + 2 + "px";
    updateJumpBtn();
  }
  var draftExtra = null;
  function setDraftExtra(extra) {
    draftExtra = extra && (extra.patch && extra.patch.length || extra.onSent) ? extra : null;
    const row2 = $id(SEL.writing);
    if (row2) row2.classList.toggle(k("with-patch"), !!(draftExtra && draftExtra.patch && draftExtra.patch.length));
  }
  var dropDraftExtra = () => setDraftExtra(null);
  function draftFree(options) {
    const ta = $id(SEL.textarea), draft = ta ? ta.value.trim() : "";
    return !draft || options.some((t) => String(t).trim() === draft);
  }
  function fillInput(text, opts) {
    const ta = $id(SEL.textarea);
    if (!ta) return;
    ta.value = text;
    setDraftExtra(opts);
    autogrowTA();
    ta.focus();
  }
  async function runGeneration(kind) {
    const genId = cfg.prefix + "_gen_" + Date.now() + "_" + Math.random().toString(36).slice(2);
    const last = safeLastMessageId();
    const lastFloor = last != null ? readFloor(last) : null;
    const baseline = kind === "regenerate" && lastFloor && lastFloor.role !== "user" ? last - 1 : last;
    ui.gen = { id: genId, baseline, stopped: false };
    setMode("generating");
    setStoryStatus(T.writing);
    renderStoryLog();
    let full = "", reasoning = "", raf = null;
    const paint = () => {
      raf = null;
      if (ui.gen && ui.gen.id === genId) paintStream(genId, full, reasoning);
    };
    const schedule = () => {
      if (raf == null) raf = requestAnimationFrame(paint);
    };
    const off = listenStream(
      (text) => {
        full = text;
        schedule();
      },
      (text) => {
        reasoning = text || reasoning;
        schedule();
      }
    );
    try {
      if (nativeGenerating()) throw new Error(T.generating);
      await (kind === "regenerate" ? regenerate() : generate());
      const after = safeLastMessageId();
      const reply = after != null && after > baseline ? readFloor(after) : null;
      setStoryStatus(ui.gen.stopped ? T.stopped : !reply || reply.role === "user" || !String(reply.message).replace(/<StatusPlaceHolderImpl\s*\/?>/gi, "").trim() && floorEmpty(reply) ? T.noReply : floorEmpty(reply) ? T.noBody : "");
    } catch (e) {
      const aborted = ui.gen && ui.gen.stopped || e && e.name === "AbortError";
      setStoryStatus(aborted ? T.stopped : errText(e));
    } finally {
      off();
      if (raf != null) cancelAnimationFrame(raf);
      ui.gen = null;
      clearStream();
      settle();
    }
  }
  async function sendText(text, opts) {
    if (ui.mode === "editing") await closeEdit(true);
    if (ui.mode !== "idle" || !text) return false;
    const why = hook("blockSend");
    if (why) {
      setStoryStatus(why);
      return false;
    }
    ui.stopAsked = false;
    setMode("sending");
    setStoryStatus(T.recording);
    try {
      const mid = await sendUser(text);
      if (mid == null) throw new Error(T.sendFail);
      if (opts && opts.patch && opts.patch.length) {
        try {
          await applyPatch(mid, patchBlock(opts.patch));
        } catch (e) {
          dbg("applyPatch", e);
          try {
            await deleteFloors([mid]);
          } catch (err) {
            dbg("undoSend", err);
          }
          throw new Error(readFloor(mid) ? T.undoFail : T.patchFail);
        }
        invalidate();
        hook("render");
      }
      if (opts && opts.onSent) {
        try {
          opts.onSent(mid);
        } catch (e) {
          dbg("onSent", e);
        }
      }
      renderStoryLog();
      scrollStoryToEnd();
    } catch (e) {
      setStoryStatus(errText(e));
      settle();
      return false;
    }
    if (ui.stopAsked) {
      setStoryStatus(T.stopped);
      settle();
      return true;
    }
    await runGeneration("normal");
    return true;
  }
  async function onSend() {
    const ta = $id(SEL.textarea);
    if (!ta || ui.mode !== "idle" && ui.mode !== "editing") return;
    const text = ta.value.trim();
    if (!text) return;
    const extra = draftExtra;
    ta.value = "";
    autogrowTA();
    const ok = await sendText(text, extra || void 0);
    if (!ok) {
      ta.value = text;
      autogrowTA();
    } else if (draftExtra === extra) setDraftExtra(null);
  }
  function onSendButton() {
    if (!busy()) {
      onSend();
      return;
    }
    if (ui.gen) {
      ui.gen.stopped = true;
      stopGeneration();
    } else {
      ui.stopAsked = true;
    }
    setStoryStatus(T.stopping);
  }
  async function regenerateLast() {
    if (ui.mode === "editing") await closeEdit(true);
    if (ui.mode !== "idle") return;
    const last = safeLastMessageId();
    if (last == null || last < 0) return;
    const m = readFloor(last);
    if (m && m.role !== "user" && last === 0) {
      setStoryStatus(T.noRegenOpening);
      return;
    }
    await runGeneration("regenerate");
  }
  var armed = false;
  var armTimer = null;
  var armedAt = 0;
  var tailOnly = () => cfg.deleteMode === "tail";
  function updateDelBar() {
    armed = false;
    if (armTimer) {
      clearTimeout(armTimer);
      armTimer = null;
    }
    const n = ui.del.size;
    const count = $id(SEL.delCount), btn = $id(SEL.delConfirm);
    if (count) count.textContent = n ? tailOnly() ? T.delCountTail(n) : T.delCount(n) : tailOnly() ? T.delIdleTail : T.delIdle;
    if (btn) {
      btn.disabled = !n;
      btn.classList.remove(k("armed"));
      btn.textContent = n ? T.delBtn(n) : T.delBtnIdle;
    }
  }
  function setDelMode(on) {
    if (on ? ui.mode !== "idle" : ui.mode !== "deleting") return;
    ui.del.clear();
    setMode(on ? "deleting" : "idle");
    updateDelBar();
    setStoryStatus("");
    renderStoryLog();
  }
  function pickDel(mid) {
    if (tailOnly()) {
      const last = safeLastMessageId();
      const from = ui.del.size ? Math.min(...ui.del) : null;
      ui.del.clear();
      if (from !== mid && last != null && mid >= 1) for (let i = mid; i <= last; i++) ui.del.add(i);
    } else if (ui.del.has(mid)) {
      ui.del.delete(mid);
    } else {
      ui.del.add(mid);
    }
    updateDelBar();
    renderStoryLog();
  }
  async function onDelToggle() {
    if (ui.mode === "deleting") {
      setDelMode(false);
      return;
    }
    if (ui.mode === "editing") await closeEdit(true);
    if (ui.mode !== "idle") return;
    const last = safeLastMessageId();
    if (last == null || last < 1) {
      setStoryStatus(T.noFloor);
      return;
    }
    setDelMode(true);
  }
  async function onDelConfirm() {
    if (ui.mode !== "deleting" || !ui.del.size) return;
    const btn = $id(SEL.delConfirm);
    if (!armed) {
      armed = true;
      armedAt = Date.now();
      if (btn) {
        btn.classList.add(k("armed"));
        btn.textContent = T.delArmed(ui.del.size);
      }
      armTimer = setTimeout(updateDelBar, 3e3);
      return;
    }
    if (Date.now() - armedAt < 300) return;
    const ids = Array.from(ui.del).sort((a, b) => a - b);
    updateDelBar();
    if (btn) btn.disabled = true;
    setStoryStatus(T.deleting);
    let failed = null;
    try {
      await deleteFloors(ids);
    } catch (e) {
      failed = e;
    }
    ui.del.clear();
    setDraftExtra(null);
    invalidate(true);
    settle();
    setStoryStatus(failed ? errText(failed) : "");
  }
  function bodyStart(mid, raw) {
    const head2 = floorText(mid).trim().split("\n")[0].slice(0, 12);
    return head2 ? raw.lastIndexOf(head2) : -1;
  }
  async function openEdit(mid) {
    if (ui.mode === "editing") {
      if (ui.edit.mid === mid) return;
      await closeEdit(true);
    }
    if (ui.mode !== "idle") return;
    const m = readFloor(mid);
    if (!m) return;
    const turn2 = $id(SEL.paper).querySelector("." + k("turn") + '[data-mid="' + mid + '"]');
    if (!turn2) return;
    ui.edit = { mid, draft: String(m.message) };
    setMode("editing");
    turn2.classList.add(k("editing"));
    turn2.innerHTML = '<div class="' + k("story-edit") + '"><textarea title="' + T.editTitle + '"></textarea><div class="' + k("story-edit-row") + '"><button class="' + k("edit-btn") + " " + k("edit-cancel") + '">' + T.editCancel + '</button><button class="' + k("edit-btn") + " " + k("primary") + " " + k("edit-save") + '">' + T.editSave + "</button></div></div>";
    const ta = turn2.querySelector("textarea");
    ta.value = ui.edit.draft;
    const grow = () => {
      ta.style.height = "auto";
      ta.style.height = ta.scrollHeight + 2 + "px";
    };
    grow();
    ta.addEventListener("input", () => {
      if (ui.edit) ui.edit.draft = ta.value;
      grow();
    });
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !composing(e)) {
        e.preventDefault();
        closeEdit(true);
      }
    });
    turn2.querySelector("." + k("edit-save")).addEventListener("click", () => closeEdit(true));
    turn2.querySelector("." + k("edit-cancel")).addEventListener("click", () => closeEdit(false));
    ta.focus();
    const at2 = m.role === "user" ? -1 : bodyStart(mid, ta.value);
    if (at2 < 0) ta.setSelectionRange(ta.value.length, ta.value.length);
    else {
      const full = ta.value;
      ta.style.height = "0px";
      ta.value = full.slice(0, at2);
      const top = ta.scrollHeight;
      ta.value = full;
      grow();
      ta.setSelectionRange(at2, at2);
      ta.scrollTop = Math.max(0, top - 2 * (parseFloat(ta.ownerDocument.defaultView.getComputedStyle(ta).lineHeight) || 24));
    }
    setStoryStatus(T.editing);
    const box = turn2.firstElementChild;
    if (box.scrollIntoView) box.scrollIntoView({ block: "nearest" });
    updateJumpBtn();
  }
  async function closeEdit(save) {
    if (ui.mode !== "editing" || !ui.edit) return;
    const { mid, draft } = ui.edit;
    const text = String(draft == null ? "" : draft).trim();
    if (save && text) {
      try {
        const m = readFloor(mid);
        if (m && text !== String(m.message).trim()) await editFloors([{ message_id: mid, message: text }]);
      } catch (e) {
        setStoryStatus(errText(e));
        return;
      }
    }
    ui.edit = null;
    const turn2 = $id(SEL.paper) && $id(SEL.paper).querySelector("." + k("turn") + "." + k("editing"));
    if (turn2) turn2.remove();
    settle();
    setStoryStatus(save && !text ? T.editEmpty : "");
  }
  function bindCompose() {
    const log = $id(SEL.paper), ta = $id(SEL.textarea), send = $id(SEL.send);
    if (!log || !ta || !send) {
      warn("骨架缺少 paper、textarea 或 send");
      return;
    }
    const on = (id, fn) => {
      const el = $id(id);
      if (el) el.addEventListener("click", fn);
    };
    log.addEventListener("scroll", updateJumpBtn);
    log.addEventListener("click", (e) => {
      if (e.target.closest("." + k("earlier"))) {
        loadEarlier();
        return;
      }
      const head2 = e.target.closest("." + k("th-head"));
      if (head2) {
        toggleFold(head2);
        return;
      }
      if (ui.mode === "deleting") {
        const turn2 = e.target.closest("." + k("turn") + "[data-mid]");
        if (turn2 && +turn2.dataset.mid >= 1) pickDel(+turn2.dataset.mid);
        return;
      }
      const pen = e.target.closest("." + k("pen"));
      if (pen) {
        openEdit(+pen.closest("." + k("turn")).dataset.mid);
        return;
      }
      hook("onStoryClick", e);
    });
    send.addEventListener("click", onSendButton);
    on(SEL.jump, () => scrollStoryToEnd(!busy()));
    on(SEL.regen, regenerateLast);
    on(SEL.del, onDelToggle);
    on(SEL.delCancel, () => setDelMode(false));
    on(SEL.delConfirm, onDelConfirm);
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !composing(e)) {
        e.preventDefault();
        onSend();
      }
    });
    ta.addEventListener("input", () => {
      if (!ta.value.trim()) setDraftExtra(null);
      autogrowTA();
    });
    autogrowTA();
  }
  function onEscape() {
    const closers = cfg.escClosers.concat([
      drawerCloser,
      { isOpen: () => ui.mode === "editing", close: () => closeEdit(false) },
      { isOpen: () => ui.mode === "deleting", close: () => setDelMode(false) }
    ]);
    const hit2 = closers.find((c) => c.isOpen());
    if (hit2) hit2.close();
    return !!hit2;
  }

  // ../../_tools/kernel/src/shell/shell.js
  var moving = false;
  async function openShell() {
    if (moving || isShellVisible()) return;
    moving = true;
    try {
      invalidate(true);
      setShellVisible(true);
      syncFrame();
      renderEntry(openShell);
      hook("render");
      renderStoryLog();
      autogrowTA();
      await hook("onEnter");
      setNativeHidden(true);
      setPref("inShell", "1");
    } catch (e) {
      setShellVisible(false);
      setNativeHidden(false);
      renderEntry(openShell);
      warn("进入全屏失败", e);
    } finally {
      moving = false;
    }
  }
  async function closeShell() {
    if (moving || !isShellVisible()) return;
    moving = true;
    try {
      if (ui.mode === "editing") await closeEdit(true);
      if (ui.mode === "deleting") setDelMode(false);
      setNativeHidden(false);
      setPref("inShell", "0");
      await hook("onLeave");
    } catch (e) {
      dbg("onLeave", e);
    } finally {
      setShellVisible(false);
      renderEntry(openShell);
      moving = false;
    }
  }
  var enterEvent = () => P + "-shell-enter";
  var enterFlag = () => "__" + P.toUpperCase() + "_ENTER_FLAG";
  function onEnterEvent() {
    try {
      window.parent[enterFlag()] = false;
    } catch (e) {
    }
    openShell();
  }
  function onChange() {
    if (!isShellVisible()) {
      renderEntry(openShell);
      return;
    }
    hook("render");
    if (ui.mode !== "idle") return;
    renderStoryLog();
    hook("recheck");
  }
  function onVars2(vars, before) {
    if (!before || !vars || !isShellVisible()) return;
    const old = _.cloneDeep(before.stat_data);
    setTimeout(() => {
      try {
        if (old && vars.stat_data) hook("onVars", vars.stat_data, old);
      } catch (e) {
        warn("onVars 出错", e);
      }
    }, 0);
  }
  async function switchOpening2(n) {
    const ok = await switchOpening(n);
    if (ok) {
      dropDraftExtra();
      invalidate(true);
      notifyChange();
    }
    return ok;
  }
  function onDocKey(e) {
    if (!isShellVisible()) return;
    const t = e.target;
    if (t !== doc.body && t !== doc.documentElement) return;
    e.stopPropagation();
    if (e.type === "keydown") handleKey(e);
  }
  function onHostKey(e) {
    handleKey(e);
  }
  function handleKey(e) {
    try {
      if (e.key === "Escape") {
        if (onEscape()) e.preventDefault();
        return;
      }
      hook("onKey", e);
    } catch (err) {
      dbg("key", err);
    }
  }
  var KEY_TYPES = ["keydown", "keyup", "keypress"];
  async function mount() {
    if (!cfg.layout && typeof cfg.skeleton !== "function") throw new Error("全屏前端缺少 layout 或 skeleton");
    mountShell();
    bindCompose();
    shellHost().addEventListener("keydown", onHostKey);
    KEY_TYPES.forEach((type) => doc.addEventListener(type, onDocKey, true));
    window.parent.addEventListener(enterEvent(), onEnterEvent);
    if (cfg.entryButton) listenButton(cfg.entryButton, openShell);
    let entered = false;
    try {
      entered = !!window.parent[enterFlag()];
      window.parent[enterFlag()] = false;
    } catch (e) {
      dbg("enterFlag", e);
    }
    if (!entered && getPref("inShell", "0") === "1") {
      try {
        entered = !!(typeof cfg.autoEnter === "function" ? cfg.autoEnter() : cfg.autoEnter);
      } catch (e) {
        dbg("autoEnter", e);
      }
    }
    hook("render");
    if (entered) await openShell();
    else renderEntry(openShell);
  }
  function unmount() {
    KEY_TYPES.forEach((type) => doc.removeEventListener(type, onDocKey, true));
    window.parent.removeEventListener(enterEvent(), onEnterEvent);
    if (isShellVisible()) window.parent[enterFlag()] = true;
    setNativeHidden(false);
    setShellVisible(false);
    unmountShell();
  }
  var shellLine = { mount, unmount, dirty: () => invalidate(), change: onChange, vars: onVars2 };

  // ../../_tools/kernel/src/native/native.js
  addDefaults({ nativeCss: "" });
  var SLOTS = [["nativeHead", "head", "beforebegin"], ["nativeFoot", "foot", "afterend"]];
  var slotClass = (name) => P + "-native-" + name;
  var markAttr = () => "data-" + P + "-native";
  var style = null;
  var observer2 = null;
  var chat = null;
  var queued = false;
  var drawing = () => SLOTS.some((sl) => typeof cfg[sl[0]] === "function");
  var active = () => !!cfg.nativeCss || drawing();
  function syncNow() {
    queued = false;
    if (!chat || !drawing() || covered()) return;
    chat.querySelectorAll(".mes[mesid]").forEach((mes) => {
      const text = mes.querySelector(".mes_text");
      if (!text) return;
      const mid = Number(mes.getAttribute("mesid"));
      const ctx = { isUser: mes.getAttribute("is_user") === "true", last: mes.classList.contains("last_mes") };
      let any = false;
      SLOTS.forEach(([name, key, where]) => {
        let html = "";
        try {
          html = typeof cfg[name] === "function" && hook(name, mid, ctx) || "";
        } catch (e) {
          dbg(name, e);
        }
        let el = text.parentNode.querySelector(":scope > ." + slotClass(key));
        if (!html) {
          if (el) el.remove();
          return;
        }
        any = true;
        if (!el) {
          el = doc.createElement("div");
          el.className = slotClass(key);
          text.insertAdjacentElement(where, el);
        }
        if (el.__drawn !== html) {
          el.innerHTML = html;
          el.__drawn = html;
        }
      });
      if (any) mes.setAttribute(markAttr(), "");
      else mes.removeAttribute(markAttr());
    });
  }
  function syncNative() {
    if (!active() || queued) return;
    queued = true;
    setTimeout(() => {
      try {
        syncNow();
      } catch (e) {
        queued = false;
        dbg("syncNative", e);
      }
    }, 0);
  }
  function onClick2(e) {
    const slot2 = e.target.closest && e.target.closest("." + slotClass("head") + ", ." + slotClass("foot"));
    const mes = slot2 && slot2.closest(".mes[mesid]");
    if (!mes) return;
    try {
      hook("onNativeClick", e, Number(mes.getAttribute("mesid")));
    } catch (err) {
      dbg("onNativeClick", err);
    }
  }
  function mountNative() {
    if (!active()) return;
    const css = typeof cfg.nativeCss === "function" ? cfg.nativeCss() : cfg.nativeCss;
    if (css) {
      style = doc.createElement("style");
      style.id = P + "-native-css";
      style.textContent = css;
      doc.head.appendChild(style);
    }
    chat = doc.getElementById("chat");
    if (!chat) return;
    chat.addEventListener("click", onClick2);
    const MO = window.parent.MutationObserver || window.MutationObserver;
    if (MO) {
      observer2 = new MO(syncNative);
      observer2.observe(chat, { childList: true });
    }
    syncNative();
  }
  function unmountNative() {
    if (observer2) observer2.disconnect();
    if (chat) {
      chat.removeEventListener("click", onClick2);
      chat.querySelectorAll("." + slotClass("head") + ", ." + slotClass("foot")).forEach((el) => el.remove());
      chat.querySelectorAll("[" + markAttr() + "]").forEach((el) => el.removeAttribute(markAttr()));
    }
    if (style) style.remove();
    style = observer2 = chat = null;
    queued = false;
  }
  function fillNative(text) {
    const ta = doc.getElementById("send_textarea");
    if (!ta) return false;
    ta.value = String(text == null ? "" : text);
    ta.dispatchEvent(new window.parent.Event("input", { bubbles: true }));
    ta.focus();
    return true;
  }
  var nativeLine = { mount: mountNative, unmount: unmountNative, change: syncNative, uncovered: syncNative };

  // ../../_tools/kernel/adapters/baibai-book.js
  var NAMES = "bbs_(?:start|end|items|vars)";
  var PAIR_RE = new RegExp("<(" + NAMES + ")\\b[^<>]*>[^<]*</\\1\\s*>", "gi");
  var TIME_OPEN_RE = /<bbs_(?:start|end)\b[^<>]*>[^<\n]*/gi;
  var NOTE_OPEN_RE = /<bbs_(?:items|vars)\b[^<>]*>(?:\s*(?:获得|消耗|失去|设定|变更|新增|删除)[ \t][^\n]*)*/gi;
  var TIME_TAIL_RE = /<bbs_(?:start|end)\b[^<>]*>\s*[^<\n]*$/i;
  var NOTE_TAIL_RE = /<bbs_(?:items|vars)\b[^<>]*>[^<]*$/i;
  var MARK_RE = new RegExp("</" + NAMES + "\\s*>", "gi");
  function stripBbs(raw, streaming) {
    let s = String(raw == null ? "" : raw);
    if (!/<\/?bbs_/i.test(s)) return s;
    s = s.replace(PAIR_RE, "");
    if (streaming) s = s.replace(TIME_TAIL_RE, "").replace(NOTE_TAIL_RE, "");
    return s.replace(TIME_OPEN_RE, "").replace(NOTE_OPEN_RE, "").replace(MARK_RE, "");
  }

  // ../../_tools/kernel/adapters/genesis.js
  var THOUGHT_TAG_RE = /<(\/?)(?:draft|think|thinking)(?:\s[^<>]*)?>/gi;
  var CONTENT_LINE_RE = /(?:^|\n)[ \t]*<content(?:\s[^<>]*)?>/i;
  var WRAP_TAG_RE = /^<([^\s<>\/]+)(?:\s[^<>]*)?>([\s\S]*)<\/\1\s*>$/;
  function splitThought(raw, streaming) {
    const s = String(raw);
    const thoughts = [];
    let rest = "", pos = 0, open = false, seen2 = false, m;
    THOUGHT_TAG_RE.lastIndex = 0;
    while (m = THOUGHT_TAG_RE.exec(s)) {
      const before = s.slice(pos, m.index), end = m.index + m[0].length;
      if (!m[1]) {
        if (open) continue;
        rest += before;
        open = true;
      } else {
        if (open || !CONTENT_LINE_RE.test(before) || CONTENT_LINE_RE.test(s.slice(end))) thoughts.push(before);
        else rest += before;
        open = false;
      }
      seen2 = true;
      pos = end;
    }
    const tail = s.slice(pos);
    if (open) {
      const c = tail.match(CONTENT_LINE_RE);
      thoughts.push(c ? tail.slice(0, c.index) : tail);
      if (c) rest += tail.slice(c.index);
    } else if (!seen2) {
      const c = tail.match(CONTENT_LINE_RE);
      if (c) {
        const lead = tail.slice(0, c.index).trim();
        if (lead) {
          const w = lead.match(WRAP_TAG_RE);
          thoughts.push(w ? w[2] : lead);
        }
        rest += tail.slice(c.index);
      } else if (streaming) {
        thoughts.push(tail);
      } else rest += tail;
    } else rest += tail;
    return { thought: thoughts.join("\n\n"), rest };
  }
  function extractThought(raw, streaming) {
    if (!raw) return "";
    let s = splitThought(raw, streaming).thought.replace(/<!--[\s\S]*?-->/g, "").replace(/<\/[^<>\n]{1,40}>/g, "").replace(/<([^<>\n]{1,40})>/g, "$1");
    if (streaming) s = s.replace(/<\/?[^<>\s]*$/, "");
    return s.replace(/\n{3,}/g, "\n\n").trim();
  }
  var STRIP_RE = /<(summary|action|scene_time|options|UpdateVariable|style|script)(?:\s[^<>]*)?>[\s\S]*?(?:<\/\1\s*>[ \t]*\r?\n?|$)/gi;
  var ANY_TAG_RE = /<\/?([A-Za-z_一-鿿][\w\-~:.一-鿿]*)(?:\s[^<>]*)?\/?>/g;
  var CONTENT_BLOCK_RE = /<content(?:\s[^<>]*)?>([\s\S]*?)(?:<\/content\s*>|$)/gi;
  var SPEAKER_RE = /\{[^{}\n]{1,30}\}\s*(?=[「『“"])/g;
  var SPEAKER_TAIL_RE = /\{[^{}\n]{0,30}(?:\}\s*)?$/;
  function extractMainText(raw, streaming) {
    if (!raw) return "";
    const rest = splitThought(raw, streaming).rest;
    const blocks = Array.from(rest.matchAll(CONTENT_BLOCK_RE), (m) => m[1]);
    let s = (blocks.length ? blocks.join("\n\n") : rest).replace(STRIP_RE, "").replace(/<!--[\s\S]*?(?:-->|$)/g, "").replace(/<br\s*\/?>/gi, "\n").replace(ANY_TAG_RE, (m, name) => keptTag(name) ? m : "").replace(SPEAKER_RE, "");
    if (streaming) s = holdOpenKept(s.replace(/<[^<>\n]*$/, "").replace(SPEAKER_TAIL_RE, ""));
    return s.replace(/\n{3,}/g, "\n\n").trim();
  }
  var OPTION_PREFIX_RE = /^\s*(?:\d+\s*[.、):：]|[-*•])?\s*/;
  var OPTION_NUM_RE = /^\s*(\d+)\s*(?:[.．、)）]|[:：](?!\d))\s*/;
  function optionsBody(rest) {
    const closed = Array.from(rest.matchAll(/<options(?:\s[^<>]*)?>([\s\S]*?)<\/options\s*>/gi));
    if (closed.length) return closed[closed.length - 1][1];
    const open = Array.from(rest.matchAll(/<options(?:\s[^<>]*)?>/gi)).pop();
    if (!open) return "";
    const body = rest.slice(open.index + open[0].length);
    const end = body.search(/<UpdateVariable|\n\s*<[A-Za-z!/]/i);
    return end >= 0 ? body.slice(0, end) : body;
  }
  function numberedOptions(lines2) {
    const items = [];
    lines2.forEach((line) => {
      const m = line.match(OPTION_NUM_RE);
      if (m) items.push({ n: +m[1], text: line.slice(m[0].length) });
      else if (items.length) items[items.length - 1].text += line.trim();
    });
    for (let i = 0; i < items.length; i++) {
      const n = items[i].n + 1;
      if (items[i + 1] && items[i + 1].n === n) continue;
      const m = items[i].text.match(new RegExp('[\\s。！？!?…”」』"]' + n + "\\s*[.．、)）](?!\\d)"));
      if (!m) continue;
      items.splice(i + 1, 0, { n, text: items[i].text.slice(m.index + m[0].length) });
      items[i].text = items[i].text.slice(0, m.index + 1);
    }
    return items.map((it) => it.text);
  }
  function extractOptions(raw) {
    if (!raw) return [];
    const lines2 = optionsBody(splitThought(raw, false).rest).replace(ANY_TAG_RE, "").replace(/\*\*/g, "").split("\n").filter((l) => l.trim());
    const numbered = numberedOptions(lines2);
    return (numbered.length > 1 ? numbered : lines2.map((l) => l.replace(OPTION_PREFIX_RE, ""))).map((l) => l.trim()).filter(Boolean).slice(0, 10);
  }

  // ../../_tools/kernel/adapters/index.js
  function packParse(raw, ctx) {
    if (ctx.role === "user") return defaultParse(raw, ctx);
    const s = canonTags(stripBbs(raw, ctx.streaming));
    return { thought: extractThought(s, ctx.streaming), main: extractMainText(s, ctx.streaming) };
  }
  var extractOptions2 = (raw) => extractOptions(canonTags(stripBbs(raw)));

  // src/data.js
  var CARD_TITLE = "富兰克林远征";
  var PANEL_TAG = "【开场介绍】";
  var CDN_TAG = "5.0.3";
  var LATIN = "Expedition Latin";
  var SERIF = "'" + LATIN + "', 'Songti SC', 'Noto Serif SC', 'Source Han Serif SC', 'STSong', 'SimSun', Georgia, serif";
  var SERIF_EN = "'" + LATIN + " Caps', " + SERIF;
  var FONT_CDN = "https://testingcf.jsdelivr.net/npm/@fontsource/";
  var latinFace = (name, weight, range) => '@font-face{font-family:"' + name + '";font-weight:' + weight + ";font-display:swap;src:url(" + FONT_CDN + "eb-garamond@5.3.1/files/eb-garamond-latin-" + weight + '-normal.woff2) format("woff2")' + (range ? ";unicode-range:" + range : "") + "}";
  var LATIN_RANGE = "U+20-7E,U+A0-B6,U+B8-FF,U+152-153";
  var FONT_CSS = [400, 600].map((w) => FONT_CDN + "noto-serif-sc@5.3.0/" + w + ".css").concat("data:text/css," + encodeURIComponent([400, 600].map((w) => latinFace(LATIN, w, LATIN_RANGE)).join("") + latinFace(LATIN + " Caps", 400)));
  function resolveArtBase() {
    try {
      if (window.parent.EXP_ASSET_BASE) return String(window.parent.EXP_ASSET_BASE);
    } catch (e) {
    }
    return "https://testingcf.jsdelivr.net/gh/ssd-tavern/expedition@" + CDN_TAG + "/assets/";
  }
  var ASSET_BASE = resolveArtBase();
  var ART_FILES = {
    scene: {
      东侧水道: "scene-dongceshuidao",
      两舰冰道: "scene-liangjianbingdao",
      主桅瞭望桶: "scene-zhuweiliaowangtong",
      假面变装舞会: "scene-jiamianbianzhuangwuhui",
      储物舱: "scene-chuwucang",
      兰开斯特海峡: "scene-lankaisitehaixia",
      军官起居室: "scene-junguanqijushi",
      冰原狩猎: "scene-bingyuanshoulie",
      冰砖观测站: "scene-bingzhuanguancezhan",
      北极夜校: "scene-beijiyexiao",
      北磁极荒原: "scene-beicijihuangyuan",
      医务室: "scene-yiwushi",
      厨房: "scene-chufang",
      哈德逊湾商站: "scene-hadexunwanshangzhan",
      因纽特易物: "scene-yinniuteyiwu",
      大鱼河口: "scene-dayuhekou",
      威廉王岛: "scene-weilianwangdao",
      威灵顿海峡: "scene-weilingdunhaixia",
      工匠舱: "scene-gongjiangcang",
      巴芬湾: "scene-bafenwan",
      "惊恐号船长室-越冬": "scene-jingkonghaochuanzhangshi-winter",
      惊恐号船长室: "scene-jingkonghaochuanzhangshi",
      文书室: "scene-wenshushi",
      枪械火药库: "scene-qiangxiehuoyaoku",
      标本暗房: "scene-biaobenanfang",
      比奇岛: "scene-biqidao",
      水手舱: "scene-shuishoucang",
      涅齐里克营地: "scene-nieqilikeyingdi",
      狂怒号残骸滩: "scene-kuangnuhaocanhaitan",
      甲板礼拜: "scene-jiabanlibai",
      皇家北极剧院: "scene-huangjiabeijijuyuan",
      禁闭室: "scene-jinbishi",
      维多利亚海峡: "scene-weiduoliyahaixia",
      舱底: "scene-cangdi",
      "船长室-越冬": "scene-chuanzhangshi-winter",
      船长室: "scene-chuanzhangshi",
      节庆盛宴: "scene-jieqingshengyan",
      西北航道: "scene-xibeihangdao",
      轮机舱: "scene-lunjicang",
      雪橇拉纤: "scene-xueqiaolaqian",
      雪橇舱: "scene-xueqiaocang",
      雪橇营地: "scene-xueqiaoyingdi",
      "露天甲板-越冬": "scene-lutianjiaban-winter",
      露天甲板: "scene-lutianjiaban",
      领航室: "scene-linghangshi"
    },
    act: {
      弃船南撤: "act-qichuannanche",
      极昼启程: "act-jizhouqicheng",
      死冰易帅: "act-sibingyishuai",
      比奇首冬: "act-biqishoudong"
    },
    moment: {
      富兰克林逝世: "moment-fulankelinshishi",
      弃船: "moment-qichuan",
      抵达商站: "moment-didashangzhan",
      极夜: "moment-jiye",
      极昼: "moment-jizhou",
      贯通西北航道: "moment-guantongxibeihangdao"
    },
    crew: {
      "斯蒂芬妮·斯坦利": "crew-stanley",
      "托马斯·布兰基": "crew-blanky",
      "约翰·格雷戈里": "crew-gregory",
      "约翰·威克斯": "crew-weekes",
      "约翰·迪格尔": "crew-diggle",
      "托马斯·特里": "crew-terry",
      "海伦·布莱恩特": "crew-bryant",
      "约翰·托林顿": "crew-torrington"
    },
    cast: {
      "富兰克林-1": "cast-franklin-1",
      "富兰克林-2": "cast-franklin-2",
      "富兰克林-3": "cast-franklin-3",
      "富兰克林-4": "cast-franklin-4",
      "克洛泽-1": "cast-crozier-1",
      "克洛泽-2": "cast-crozier-2",
      "克洛泽-3": "cast-crozier-3",
      "克洛泽-4": "cast-crozier-4",
      "菲茨-1": "cast-fitz-1",
      "菲茨-2": "cast-fitz-2",
      "菲茨-3": "cast-fitz-3",
      "菲茨-4": "cast-fitz-4",
      "古德瑟-1": "cast-goodsir-1",
      "古德瑟-2": "cast-goodsir-2",
      "古德瑟-3": "cast-goodsir-3",
      "古德瑟-4": "cast-goodsir-4",
      "瑙雅-1": "cast-nauja-1",
      "瑙雅-2": "cast-nauja-2",
      "瑙雅-3": "cast-nauja-3",
      "瑙雅-4": "cast-nauja-4",
      "茜拉-1": "cast-sila-1",
      "茜拉-2": "cast-sila-2",
      "茜拉-3": "cast-sila-3",
      "茜拉-4": "cast-sila-4"
    }
  };
  var ART = new Map(Object.entries(ART_FILES).flatMap(([kind, files]) => Object.entries(files).map(([name, file]) => [kind + "/" + name, file])));
  var artUrl = (key) => ART.has(key) ? ASSET_BASE + "art/" + ART.get(key) + ".webp" : "";
  function art(key, ratio, tag, cls3, zoom) {
    const url = artUrl(key);
    return '<div class="exp-art' + (url ? "" : " exp-ph") + (cls3 ? " " + cls3 : "") + (url && zoom ? ' exp-zoom" data-lb="' + escapeHtml(key) : "") + '" style="aspect-ratio:' + ratio + '">' + (url ? '<img src="' + escapeHtml(url) + '" alt="" loading="lazy">' : '<span class="exp-ph-tag">' + escapeHtml(tag) + '</span><span class="exp-ph-dim">' + escapeHtml(String(ratio).replace(/\s*\/\s*/, " : ")) + "</span>") + "</div>";
  }
  var NAV = [
    ["story", "正文", "Journal"],
    ["chart", "海图", "Chart"],
    ["ship", "舰船", "Ships"],
    ["cast", "角色", "Dossiers"],
    ["stores", "军需", "Stores"],
    ["crew", "船员", "Crew"],
    ["council", "议事", "Council"],
    ["tech", "科技", "Science", true]
  ];
  var EN = {
    巴芬湾: "Baffin Bay",
    兰开斯特海峡: "Lancaster Sound",
    威灵顿海峡: "Wellington Channel",
    比奇岛: "Beechey Island",
    狂怒号残骸滩: "Fury Beach",
    维多利亚海峡: "Victoria Strait",
    威廉王岛: "King William Island",
    东侧水道: "Eastern Channel",
    北磁极荒原: "Magnetic Pole",
    涅齐里克营地: "Netsilik Camp",
    大鱼河口: "Great Fish River",
    哈德逊湾商站: "Hudson’s Bay Post",
    西北航道: "North-West Passage",
    主桅瞭望桶: "Crow’s Nest",
    露天甲板: "Upper Deck",
    船长室: "Great Cabin",
    军官起居室: "Gunroom",
    文书室: "Clerk’s Office",
    标本暗房: "Specimen Room",
    领航室: "Chart Room",
    水手舱: "Forecastle",
    厨房: "Galley",
    医务室: "Sick Bay",
    工匠舱: "Carpenter’s Shop",
    雪橇舱: "Sledge Hold",
    禁闭室: "The Brig",
    轮机舱: "Engine Room",
    储物舱: "Store Room",
    枪械火药库: "Powder Magazine",
    舱底: "The Bilge",
    两舰冰道: "The Ice Road",
    冰砖观测站: "Ice Observatory",
    雪橇营地: "Sledge Camp",
    皇家北极剧院: "Royal Arctic Theatre",
    假面变装舞会: "Masquerade",
    节庆盛宴: "The Feast",
    冰原狩猎: "The Hunt",
    雪橇拉纤: "Man-Hauling",
    因纽特易物: "Inuit Barter",
    幽冥号: "H.M.S. Erebus",
    惊恐号: "H.M.S. Terror"
  };
  var MOMENTS = { 富兰克林逝世: "Death of Franklin", 弃船: "Abandon Ship", 贯通西北航道: "The Passage Won", 抵达商站: "The Post Reached", 极夜: "The Long Night", 极昼: "The Midnight Sun" };
  var ACTS = [
    { no: "I", title: "极昼启程", when: "1845年8月12日" },
    { no: "II", title: "比奇首冬", when: "1845年12月20日" },
    { no: "III", title: "死冰易帅", when: "1847年6月12日" },
    { no: "IV", title: "弃船南撤", when: "1848年4月25日" }
  ];
  var LOOKS = ["本职勤务", "极地实干", "文娱节庆", "私下独处"];
  var CAST = [
    {
      key: "富兰克林",
      name: "乔安娜·富兰克林",
      en: "Joanna Franklin",
      post: "远征队总指挥官　幽冥号船长",
      rumor: "在伦敦声望极高的极地将领，也是这支远征队的核心人物。早年曾从北极陆路绝境生还，此后出任过殖民地总督，待人温和仁慈，治军很少动用鞭刑。两舰许多老水手都认为，只要后甲板上还能看到这位金发船长的身影，船上的秩序就不会动摇。",
      bio: "启航时三十六岁，出身英格兰林肯郡，身材高挑，金发蓝眼。早年参加过海战，两度率队深入北极探险，曾任海外殖民地总督，资历深厚。性格温和宽厚，重视皇家海军的礼仪体面、圣公会信仰和船员福祉，极少动用军法体罚，日常坐镇旗舰统筹航向、主持礼拜，深得两舰官兵信赖。"
    },
    {
      key: "克洛泽",
      name: "弗朗西丝·克洛泽",
      en: "Frances Crozier",
      post: "远征队副指挥官　惊恐号船长",
      rumor: "惊恐号的苏格兰船长，加上本次远征已是第七次前往南北极海域。传闻她很少参与伦敦军官圈的社交往来，说话直接简短，不讲客套，平时总随身带着记录本巡视甲板和底舱，对燃煤和口粮的日常消耗控制极严，在老资格极地水手中威信很高。",
      bio: "启航时三十二岁，出身苏格兰，红褐色长发低盘于脑后，绿眼。无显赫家世背景，凭十五年海上资历升任舰长，此前曾六度远征南北极，擅长海冰判读、地磁观测和越冬物资测算。处事冷静务实，不重社交排场，习惯按最严峻的封冻周期规划口粮和燃煤配额，每日亲自巡查船舱和库存。"
    },
    {
      key: "菲茨",
      name: "杰米·菲茨詹姆斯",
      en: "Jamie Fitzjames",
      post: "幽冥号执行官",
      rumor: "幽冥号新任的年轻执行官，曾在远东战事中立功晋升。为人热情健谈，举止利落大方，擅长活跃船舱气氛，在甲板上也常亲自协助水手处理重活，没有长官的疏离感。不过也有老水手私下提到，这位履历亮眼的军官此前从未有过极地航行的经验。",
      bio: "启航时二十八岁，身材高挑挺拔，深棕色长卷发，棕眼。十二岁进入海军服役，曾在远东战事中立下战功，随队出任旗舰执行官，负责幽冥号日常甲板调度、值更排班和枪炮管理。精力充沛，善于言辞，遇到繁重或危险的任务常亲自领队上前，也是船上戏剧演出、文娱活动的主要组织者。"
    },
    {
      key: "古德瑟",
      name: "汉娜·古德瑟",
      en: "Hannah Goodsir",
      post: "幽冥号助理外科医生　随船博物学家",
      rumor: "幽冥号医务室年轻的助理外科医生，年仅二十岁，是来自爱丁堡的平民学者。据说她的外科缝合技术十分精细，接诊时常说些轻松的话缓解伤员的紧张，衣袋里总装着采集标本用的玻璃瓶，闲暇时经常留在船舷边打捞海洋生物并绘制速写。",
      bio: "启航时二十岁，出身苏格兰法夫郡的学者家庭，身材娇小，蜜棕色长发半扎，灰眼。在爱丁堡受过系统的外科医学和解剖学教育，登舰前任职于自然历史博物馆。现协助主任医官斯坦利负责两舰日常医疗和外科缝合，兼管沿途动植物标本的采集、解剖和绘图记录，工作细致，好奇心强。"
    },
    {
      key: "瑙雅",
      name: "瑙雅",
      en: "Nauja",
      post: "涅齐里克部族见习萨满",
      rumor: "据早年到访过北极海域的捕鲸船员提及，南方荒原的因纽特游猎部族中有一位耳侧佩戴骨饰的年轻女子，正随部族长辈修习萨满传统。听说她能用简单的英语交谈，自幼在海冰上生活，熟悉冰层下海豹呼吸孔的分布，在风雪天气里也能准确辨认方向。",
      bio: "启航时十八岁，威廉王岛涅齐里克部族的年轻女子，身形纤细轻巧，黑发及腰，耳侧佩戴骨饰。自幼随母亲茜拉学习部族萨满传统和极地生存技艺，熟悉海冰辨识、天气征兆和海豹捕猎。早年接触外来商船时学会了基础英语口语，常在部族对外往来中担任传译和冰原向导。"
    },
    {
      key: "茜拉",
      name: "茜拉",
      en: "Sila",
      post: "涅齐里克部族前任萨满　瑙雅之母",
      rumor: "据熟悉北方航路的老船员听闻，南方冰原的因纽特营地里，负责主持大局的是一位身材高挑、黑发及腰的中年女萨满。她早年曾多次远行到北边海峡，同捕鲸船交换物资，能够流利使用英语交谈，待客礼貌平和，查验外来铁器和工具品质时却十分严格。",
      bio: "启航时三十六岁，威廉王岛涅齐里克部族的主事者、瑙雅的母亲，身材高挑，黑发及腰，容貌同瑙雅有七分相似。早年担任部族萨满，丈夫遇难后独自抚养女儿成人，现主持营地议事、传统医术和越冬调配。年轻时多次远行到北边海峡同捕鲸船交易，英语流利，对外交换物资时态度平和而原则分明。"
    }
  ];
  var castOf = (key) => CAST.find((c) => c.key === key);
  var CREW = ["斯蒂芬妮·斯坦利", "托马斯·布兰基", "约翰·格雷戈里", "约翰·威克斯", "约翰·迪格尔", "托马斯·特里", "海伦·布莱恩特", "约翰·托林顿"];
  var REL_UNMET = "未识";
  var REL_WORK = ["公事来往", "共事默契", "推心置腹", "生死相托"];
  var REL_LOVE = ["情愫暗生", "两心相许", "生死相许"];
  var REL_BAD = ["失和", "决裂"];
  var SITES = [
    { key: "巴芬湾", lat: 74.8, lon: -66.217, la: "s", note: "冰山和捕鲸船出没的外海，回英国的最后一道门。", acts: ["传讯", "测绘"] },
    { key: "兰开斯特海峡", lat: 74.217, lon: -84, la: "s", note: "西北航道的东口，夏季浮冰之间尚有活水。", acts: ["测绘", "出猎"] },
    { key: "威灵顿海峡", lat: 75.467, lon: -93.2, la: "n", note: "向北伸进高纬的冰峡，一条没人走通的支线。", acts: ["测绘"] },
    { key: "比奇岛", lat: 74.717, lon: -91.85, la: "w", note: "避风的冰湾，适合两舰封舱越冬。", acts: ["测绘", "出猎"] },
    { key: "狂怒号残骸滩", lat: 72.8, lon: -91.933, la: "e", note: "帕里旧船搁浅之处，滩上留着陈年的应急补给窖。", acts: ["搜刮", "测绘"] },
    { key: "北磁极荒原", lat: 70.083, lon: -96.467, la: "e", note: "罗斯测得磁极的荒原，半岛东岸的胜利港里躺着蒸汽船的残迹。", acts: ["搜刮", "测绘"] },
    { key: "维多利亚海峡", lat: 70.083, lon: -98.383, la: "w", note: "万年冰自西北压下来的死冰区。", acts: ["测绘", "出猎"] },
    { key: "威廉王岛", lat: 69.167, lon: -97.417, la: "w", note: "低平的砾石荒原，往南隔着窄海峡就是北美大陆。", acts: ["出猎", "测绘"] },
    { key: "东侧水道", lat: 68.833, lon: -94.85, la: "e", note: "威廉王岛东侧的浅窄水道，夏天冰薄，通往航道最好走的一条路。", acts: ["测绘"] },
    { key: "涅齐里克营地", lat: 68.625, lon: -95.878, la: "s", note: "冰屋和兽皮帐，茜拉、瑙雅的部族。", acts: ["易物", "学艺", "测绘"] },
    { key: "大鱼河口", lat: 67.267, lon: -95.25, la: "e", note: "融冰的河谷，溯河向南通往商站。", acts: ["测绘", "出猎"] },
    { key: "哈德逊湾商站", lat: 61.171, lon: -113.672, la: "s", note: "针叶林里的木堡商站，最近的一处白人据点。", acts: ["传讯", "测绘"] },
    { key: "西北航道", lat: 71, lon: -124, la: "s", note: "通往太平洋的西口，这支远征的终点。", acts: ["测绘"] }
  ];
  var ROUTES = [
    ["巴芬湾", "兰开斯特海峡", [[74.35, -71.5], [74.88, -76.7], [74.3, -80.76], [74.2, -82.03], [74.29, -83.53]]],
    ["兰开斯特海峡", "比奇岛", [[74.21, -86.92], [74.31, -90.32], [74.38, -91.18], [74.59, -91.88]]],
    ["比奇岛", "威灵顿海峡", [[74.86, -92.66]]],
    ["兰开斯特海峡", "狂怒号残骸滩", [[74.23, -85.35], [74.01, -87.49], [73.29, -90.29], [73.02, -90.68]]],
    ["狂怒号残骸滩", "北磁极荒原", [[72.47, -91.9], [71.89, -93.92], [71.89, -95.67], [71.26, -97.33], [70.26, -97.21]]],
    ["比奇岛", "维多利亚海峡", [[74.41, -93.54], [74.36, -94.7], [73.96, -96.28], [71.89, -95.84], [71.26, -97.33], [70.52, -97.35]]],
    ["维多利亚海峡", "威廉王岛", []],
    ["威廉王岛", "东侧水道", []],
    ["东侧水道", "北磁极荒原", [[69.48, -95.03], [69.83, -96.45]]],
    ["威廉王岛", "涅齐里克营地", []],
    ["涅齐里克营地", "东侧水道", []],
    ["涅齐里克营地", "大鱼河口", [[68.55, -95.61], [68.19, -95.6], [67.56, -95.86]]],
    ["大鱼河口", "哈德逊湾商站", [[66.59, -95.82], [66.16, -96.28], [66.07, -96.54], [66.15, -97], [65.97, -97.27], [66.04, -97.94], [65.93, -98.66], [66.1, -99.05], [65.87, -99.8], [65.95, -101.77], [65.6, -103.01], [65.29, -103.67], [65.07, -104.92], [65.25, -106.57], [65.49, -107.18], [64.72, -107.98], [64.56, -108.8], [63.2, -107.9], [62.71, -109.17], [62.3, -111], [61.6, -112.9]]],
    ["维多利亚海峡", "西北航道", [[68.96, -101.28], [68.75, -101.3], [68.48, -101.67], [68.4, -103.17], [69.04, -106.12], [68.75, -108.44], [68.47, -109.11], [68.26, -110.52], [68.13, -111.67], [68.2, -112], [68.39, -113.47], [68.68, -113.73], [68.82, -114.55], [68.99, -114.76], [69.35, -117.32], [70.26, -118.72]]],
    ["东侧水道", "西北航道", [[68.55, -95.3], [68.42, -96.3], [68.5, -97.5], [68.45, -98.8], [68.5, -100.3], [68.48, -101.67], [68.4, -103.17], [69.04, -106.12], [68.75, -108.44], [68.47, -109.11], [68.26, -110.52], [68.13, -111.67], [68.2, -112], [68.39, -113.47], [68.68, -113.73], [68.82, -114.55], [68.99, -114.76], [69.35, -117.32], [70.26, -118.72]]]
  ];
  var LANDS = [
    { name: "格陵兰", lat: 76.4, lon: -62.5, size: 1 },
    { name: "巴芬岛", lat: 70.2, lon: -74, size: 1 },
    { name: "维多利亚地", lat: 70.9, lon: -110, size: 1 },
    { name: "哈德逊湾", lat: 61.3, lon: -88, size: 1 },
    { name: "北美大陆", lat: 64.6, lon: -100.5, size: 1 },
    { name: "德文岛", lat: 75.3, lon: -86.5, size: 2 },
    { name: "萨默塞特岛", lat: 73.3, lon: -93.6, size: 2 },
    { name: "布西亚半岛", lat: 70.5, lon: -93.6, size: 2 },
    { name: "班克斯地", lat: 73, lon: -121.5, size: 2 },
    { name: "梅尔维尔岛", lat: 75.5, lon: -111, size: 2 },
    { name: "南安普敦岛", lat: 64.5, lon: -84.3, size: 2 },
    { name: "大奴湖", lat: 61.75, lon: -114.6, size: 2 },
    { name: "大熊湖", lat: 66, lon: -121, size: 2 },
    { name: "加冕湾", lat: 68.05, lon: -111.5, size: 2 }
  ];
  var SITE_ACTS = {
    测绘: (s) => "筹备一支测绘队前往" + s + "，先点齐人手、口粮和领队。",
    出猎: (s) => "筹备一支猎队前往" + s + "出猎，先点齐人手、口粮和弹药。",
    搜刮: (s) => "筹备一支远行队前往" + s + "，搜寻前人留下的补给窖。",
    易物: (s) => "带上贸易货箱前往" + s + "，同部族易物。",
    学艺: (s) => "前往" + s + "，向部族请教冰原上活下去的手艺。",
    传讯: (s) => "设法经" + s + "向外传讯。",
    推进: (s) => "带上海图和军需簿，提请军官定夺：全队推进到" + s + "。"
  };
  var SITE_REACH = { 测绘: [], 出猎: [], 易物: ["维多利亚海峡"], 学艺: ["维多利亚海峡"] };
  var DECKS = [
    { name: "桅上", en: "Aloft", rooms: ["主桅瞭望桶"] },
    { name: "露天甲板", en: "Upper Deck", rooms: ["露天甲板"] },
    { name: "下甲板", en: "Lower Deck", rooms: ["水手舱", "厨房", "医务室", "标本暗房", "文书室", "领航室", "军官起居室", "船长室"] },
    { name: "底层甲板", en: "Orlop", rooms: ["工匠舱", "禁闭室", "雪橇舱", "储物舱", "轮机舱", "枪械火药库"] },
    { name: "舱底", en: "Hold", rooms: ["舱底"] },
    { name: "舷外", en: "On the Ice", rooms: ["两舰冰道", "冰砖观测站"] }
  ];
  var SHIP_ONLY = {
    文书室: "幽冥号",
    标本暗房: "幽冥号",
    工匠舱: "幽冥号",
    领航室: "惊恐号",
    雪橇舱: "惊恐号",
    禁闭室: "惊恐号"
  };
  var ROOM_NOTE = {
    主桅瞭望桶: {
      幽冥号: "固定在主桅顶端的防风木桶，距甲板约八十尺，内衬厚帆布挡风，需顺绳梯从桶底活板进出。值更军官携带望远镜在此观察冰情和远方水面，指引船只避开浮冰。",
      惊恐号: "副舰主桅顶端的防风木桶，空间只够两人挤着站，桶底设有进出活板。冰区领航员布兰基常在此值守，用望远镜观察前方冰面裂隙和水道走向，再经传声筒向甲板通报。"
    },
    露天甲板: {
      幽冥号: "旗舰最上层的开阔甲板，设有绞盘、救生艇架、排水泵和轮机烟囱，日常操帆、列队点名均在此处。入冬封船后会架设帆布顶棚挡风，供水手锻炼、礼拜和演出戏剧。",
      惊恐号: "副舰最上层的作业甲板，面积比旗舰略窄，集中布置着帆索、绞盘和排水手泵。航行时借信号旗、传声筒同旗舰联络，越冬架起顶棚后主要供船员集合、整备破冰器具。"
    },
    船长室: {
      幽冥号: "下甲板最尾端的独立大舱，门外设陆战队哨位，船尾开有一排弧形玻璃窗。舱内配有海图桌、书柜、小暖炉和独立卧铺，是总指挥官富兰克林日常办公、起居的场所。",
      幽冥号易帅: "旗舰尾端的船长独立大舱，门外照常设哨，入冬后船尾玻璃窗以木板封钉防寒。富兰克林病逝后由菲茨詹姆斯接管此舱，桌上改放步枪和航线草图，省煤时常停用小暖炉。",
      惊恐号: "副舰下甲板尾端的独立大舱，空间比旗舰略小，陈设简朴，不摆多余的银器装饰。书案上常年放着冰情草图、配给核算表和航海仪器，克洛泽平日在此处理舰上公务。"
    },
    军官起居室: {
      幽冥号: "下甲板后段的公共长桌厅，两侧隔出各级军官、医官和军需文书的单人小卧舱。平日供军官在此用餐、阅读、编印船上小报，召开军官议事表决政令也使用这张长桌。",
      惊恐号: "副舰后段的军官公共厅，过道和横梁比旗舰更为低矮紧凑，两侧排列着军官的单人卧舱。厅内固定着一张长桌，供副舰军官日常用餐、交接值更记录、核对航速吃水。"
    },
    文书室: {
      幽冥号: "旗舰紧邻货舱升降口的狭长单间，门内装有铜闩，设有写字台、天平尺规和折叠窄铺。舱内锁存着两舰军需总册、船员名册和备用钥匙，供军需文书日常核账、住宿。"
    },
    标本暗房: {
      幽冥号: "旗舰下甲板后段的避光小隔间，门边挂有厚黑布帘遮光。架上锁着随船藏书，木台摆有银版照相机、显微镜和酒精标本瓶，日常用于官兵借书、整理标本、冲洗相片。"
    },
    领航室: {
      惊恐号: "副舰下甲板后段紧靠舷梯的测绘专舱，便于随时上下甲板观测冰情。舱内设宽大海图斜案，存放着六分仪、天文钟和黄铜留书筒，克洛泽和布兰基常在此标绘航线。"
    },
    医务室: {
      幽冥号: "旗舰下甲板中段的封闭病房，遇传染病症时可锁门隔离，靠墙排布着高栏病铺和固定药柜。主任医官斯坦利和助理医官古德瑟在此接诊伤病船员、配制药物并整理病历。",
      惊恐号: "副舰下甲板中后段的病房，面积比旗舰医务室更小，仅设数张高栏病铺和简易药架。平时就近收治副舰的外伤、冻伤和患病船员，遇复杂病症时需旗舰医官跨船会诊。"
    },
    厨房: {
      幽冥号: "四壁和地面包覆铁皮的防火舱室，装有大型燃煤铁炉和化雪水箱，烟道直通上层甲板。伙夫每日在此化冰烧水、烹煮全船伙食，正午按规定配额兑水发放朗姆酒。",
      惊恐号: "副舰包覆铁皮的防火伙房，空间比旗舰更为紧凑，中央安放着化冰做饭的大型铁炉。大厨迪格尔每日凭军需批条领粮下锅，按人头定额严格分发船用饼干、咸肉和热汤。"
    },
    水手舱: {
      幽冥号: "下甲板前段的大通舱，夜间挂起帆布吊床供普通水手住宿，白天收起吊床放下折叠餐桌。靠墙排着个人衣箱和采暖铁管，水手长特里驻守舱口管理日常作息和风纪。",
      惊恐号: "副舰前段的水手大通舱，横梁压得更低，吊床和木衣箱排布紧凑，住着全船普通水手和司炉。白天收起吊床后供船员用餐、修补器具，日常作息和纪律管理比旗舰更严。"
    },
    枪械火药库: {
      幽冥号: "底层甲板远离炉火的防爆库房，内壁包覆紫铜皮，门外设陆战队哨位，严禁带入明火。架上锁存着步枪、猎弹和破冰黑火药，由中士布莱恩特保管钥匙，凭批条登记领用。",
      惊恐号: "副舰水线以下的包铜防爆弹药库，仅靠隔层玻璃透光，入内需换穿毛毡鞋套以防摩擦起火。库内分类存放火药桶、铅弹和信号火箭，每次领用弹药均需凭军需批条核销。"
    },
    储物舱: {
      幽冥号: "水线以下不见天光的主货舱，包铁重门常年上锁并设哨看守。抗冰横梁间分批码放着干粮、罐头、酒水和药品，里侧单锁着因纽特贸易货箱，物资出入库均需登记核销。",
      惊恐号: "副舰水线以下的主货舱，重门紧锁，格局比旗舰更紧凑。舱内按批次分类码放饼干桶、咸肉桶和罐头木箱，大厨每日按时定量领粮，库内余量由军需文书定期跨船清点。"
    },
    工匠舱: {
      幽冥号: "旗舰底层甲板的木作工坊，设有带铁虎钳的木工台，存放着木工工具、备用木材、帆布和铁件。木匠长威克斯带助手在此搭制甲板防寒棚构件、改装冰上重型滑橇、处理全船日常木作。"
    },
    雪橇舱: {
      惊恐号: "副舰底层靠近升降大舱口的器材整备舱，便于直接吊运大型装备。舱内收纳着破冰长锯、木滑橇、拉纤挽带、护目镜和野营炉具，外出勘探队出发前在此组装装备、清点物资。"
    },
    禁闭室: {
      惊恐号: "副舰底层最深处的军法关押室，远离采暖管道，包铁木门上仅留一扇送饭小窗。舱内不设灯火和吊床，只固定着窄木凳和铁脚镣环，专门用于关押违犯舰上军纪受罚的船员。"
    },
    轮机舱: {
      幽冥号: "贯通底舱和下甲板的机舱，两侧紧邻煤仓，安放着铁路机车改装的二十马力蒸汽机和锅炉。动力连杆通往船尾螺旋桨，旁侧接出全船采暖热水管，由轮机长格雷戈里照管。",
      惊恐号: "副舰的蒸汽机和锅炉舱，空间比旗舰更狭窄，两侧设有储煤仓。司炉工在此轮班看火添煤、清理炉渣，为螺旋桨和采暖管道供热，每日用煤均按定额过秤。"
    },
    舱底: {
      幽冥号: "紧贴船体龙骨的最底层夹层，高度不足四尺，底部铺满压住船身重心的生铁压舱块和碎石，终年幽暗阴冷。舷外海冰挤压双层橡木船壳时，低沉闷响在此处听得最为清晰。",
      惊恐号: "副舰龙骨上方的最底层夹层，空间低矮阴冷，采暖热气无法抵达，压舱铁块间常年积有上层流下的融雪和冷凝水。水手需定期下舱掏净排水滤网附近的碎煤渣和薄冰。"
    },
    两舰冰道: "封冰期在两舰之间开辟的冰面通道，长约两三百码，沿途立有路标木桩并牵引防迷路麻绳，道旁凿有取水冰洞。两舰人员跨船盘点物资、过船会诊、出席议事均经此往返。",
    冰砖观测站: "建在船外三百码海冰上的方形冰砖小屋，为避免干扰地磁测量，全屋不用铁钉，构件均由黄铜和硬木制成。入内需卸除随身铁器且不设铁炉，越冬期由军官轮班记录磁针读数。"
  };
  var ROOMS = DECKS.flatMap((d) => d.rooms);
  var FETE_GAP = 14;
  var FETES = [
    { key: "北极夜校", name: "北极夜校", scene: "北极夜校", cost: { 燃煤: 0.2 }, gain: { 士气: 4, 纪律: 2 } },
    { key: "甲板礼拜", name: "甲板礼拜", scene: "甲板礼拜", cost: {}, gain: { 纪律: 3, 士气: 1 } },
    { key: "皇家北极剧院", name: "皇家北极剧院", scene: "皇家北极剧院", cost: { 燃煤: 0.4, 工材: 5 }, gain: { 士气: 12 } },
    { key: "假面变装舞会", name: "假面变装舞会", scene: "假面变装舞会", cost: { 燃煤: 0.4, 朗姆酒: 1, 工材: 3 }, gain: { 士气: 16, 纪律: -2 } },
    { key: "节庆盛宴", name: "节庆盛宴", scene: "节庆盛宴", cost: { 干粮: 120, 朗姆酒: 3, 燃煤: 0.5 }, gain: { 士气: 22 } }
  ];
  var MIND = ["镇定", "恍惚", "崩溃"];
  var TALK_GAP = 5;
  var SOOTHES = [
    { key: "出面谈心", act: "去谈", cost: {}, up: 1, only: "恍惚", gap: true, say: "放下军需簿，去找{名}坐下来谈一谈。" },
    { key: "特批朗姆酒", act: "批出", cost: { 朗姆酒: 1 }, up: 1, say: "从库里特批一桶朗姆酒，带去给{名}。" },
    { key: "特批鸦片酊", act: "批出", cost: { 医药: 2 }, up: 2, say: "请医务室特批两份鸦片酊，给{名}服下安神。" }
  ];
  var MIND_NOTE = {
    通用: {
      恍惚: "常对着冰面发愣，听见风声就猛地回头张望，端碗时手指微微打颤，问起话来总要慢半拍才应声。",
      崩溃: "缩在铺位角落不肯起身当班，睁着眼低声念叨不存在的人名，旁人推搡唤名字也听不进去，饭碗凉透不动。"
    },
    富兰克林: {
      恍惚: "乔安娜·富兰克林常盯着旧航线出神，祷告词念到半截忽然停顿，指尖隔着军装反复摩挲胸前金怀表。",
      崩溃: "乔安娜·富兰克林谁也不见，手边的红茶早已凉透，只对着摊开的怀表和旧日志枯坐，不再过问船务。"
    },
    克洛泽: {
      恍惚: "弗朗西丝·克洛泽连夜核对硬皮本上的冰期口粮，同一行数字算了三遍仍划掉重来，杯里的威士忌却忘了喝。",
      崩溃: "弗朗西丝·克洛泽散着红褐长发独坐灯下，硬皮本合在手边再未翻开，旁人来请示也不再下令。"
    },
    菲茨: {
      恍惚: "杰米·菲茨詹姆斯话里的玩笑明显少了，说着话就盯着一处发呆，指尖敲着袖口，旁人起哄也提不起兴致。",
      崩溃: "杰米·菲茨詹姆斯独自喝空了半瓶烈酒，军靴沾满雪泥也没擦拭，外头叫她核对值更和出猎名单一概不应。"
    },
    古德瑟: {
      恍惚: "汉娜·古德瑟反复清点码齐的药瓶，听人说话常走神，速写本翻开半日没落一笔，手里攥着羊毛围巾。",
      崩溃: "汉娜·古德瑟把脸埋进姐姐织的羊毛围巾，眼眶红肿却不再开口，药箱和病历全都丢在一边。"
    },
    瑙雅: {
      恍惚: "瑙雅盘坐海豹油灯旁盯着火苗不动，手指不停捻着耳侧小骨饰，风声稍大便起身掀帘望向冰脊，话比平时更少。",
      崩溃: "瑙雅独自退到空雪屋角落抱着膝盖面朝冰壁，测冰骨钎丢在脚边，不管谁掀帘唤她名字或递来热肉汤，她都不肯抬头。"
    },
    茜拉: {
      恍惚: "茜拉在石灯旁缝补海豹皮靴时几次扎偏了手，血珠沾在皮面上也没察觉，只垂眼拨弄灯芯，议事话头接得极慢。",
      崩溃: "茜拉屏退帐内旁人，握着萨满骨杖对着将熄的石灯不动，营地易物和分肉全都放在一旁，连左膝受寒也不顾。"
    },
    "斯蒂芬妮·斯坦利": {
      恍惚: "斯蒂芬妮·斯坦利摘下金丝夹鼻眼镜反复擦拭，翻病历总停在同一页，向来齐整的药瓶头一回乱了次序。",
      崩溃: "斯蒂芬妮·斯坦利锁上药箱闭目不语，谁来请示用药或议事表决都只冷冷挥手，再不肯起身看诊。"
    },
    "托马斯·布兰基": {
      恍惚: "托马斯·布兰基嘴里叼着早已熄灭的短泥斗烟袋，下冰面试冰厚时脚步发虚，歇下来总念叨当年胜利号困冰的旧事。",
      崩溃: "托马斯·布兰基握着望远镜蜷在铺位边低声报着错乱方位，再不肯出去看冰，谁拉他去看海图都甩手挣开。"
    },
    "约翰·格雷戈里": {
      恍惚: "约翰·格雷戈里说着话就停下来发怔，过秤时连着算错数目，收工后独自坐着长久叹气。",
      崩溃: "约翰·格雷戈里睁着眼一声不吭，谁来问锅炉和燃煤都不应，递到手边的水也不接，只反复念着妻儿的名字。"
    },
    "约翰·威克斯": {
      恍惚: "约翰·威克斯盯着画好墨线的木板半晌不动，丈量雪橇滑木时反复重测，连着刨坏了两块好木料。",
      崩溃: "约翰·威克斯把木刨和框锯统统锁进工具箱，坐在一旁发呆，搭棚、改制雪橇的木作全都停手。"
    },
    "约翰·迪格尔": {
      恍惚: "约翰·迪格尔熬汤时忘了看火，双手在油污围裙上擦了一遍又一遍，撬开铁罐总先皱眉闻上半天才敢下锅。",
      崩溃: "约翰·迪格尔呆坐在快熄的炉火前，长柄铁勺扔在一边沾满冷油，嘴里念叨伦敦肉香，不肯再开火做饭。"
    },
    "托马斯·特里": {
      恍惚: "托马斯·特里吹银哨催更时气短走了音，指间焦油短绳结捻得发毛，见水手干活偷懒也只是瞪一眼便转身走开。",
      崩溃: "托马斯·特里把纯银水手长哨塞进衣袋，整日蒙头躺着不说话，派活乱成一团也不再出面喊话弹压。"
    },
    "海伦·布莱恩特": {
      恍惚: "海伦·布莱恩特站岗时目光频频扫向空处，握步枪的手背绷出青筋，听见远处冰裂声便猛拉枪栓。",
      崩溃: "海伦·布莱恩特独自缩在一角，用雪水反复擦拭早已干净的手套，哨位换防和巡查全都丢开。"
    },
    "约翰·托林顿": {
      恍惚: "约翰·托林顿拿手帕捂嘴急咳，手抖得端不稳水杯，领巾系三回才系正，有人问起病情总笑着岔开。",
      崩溃: "约翰·托林顿裹着薄毯蜷在铺位上，手里攥着家里的旧信低声唤母亲，喊他几遍也再起不来身。"
    }
  };
  var POLICIES = [
    { key: "配给档位", name: "配给", opts: ["足额", "七折", "半粮", "绝境定额"], grave: ["绝境定额"] },
    { key: "采暖档位", name: "采暖", opts: ["旺火暖舱", "标准采暖", "低温省煤", "全船停炉"], grave: ["全船停炉"], def: "全船停炉" },
    { key: "医药配给", name: "医药", opts: ["足量配药", "常规配药", "节药留存"], def: "常规配药" },
    { key: "格罗格酒", name: "格罗格酒", opts: ["照常配发", "减半配发", "停发存酒"] },
    { key: "蒸汽机", name: "蒸汽机", opts: ["熄火待命", "点火破冰"] }
  ];
  var MEASURES = [
    { name: "绝境定额", link: "绝境定额", ask: "口粮压到绝境定额", note: "口粮减至三成，体弱患病者增多。" },
    { name: "寒季停炉", link: "寒季停炉", ask: "寒季停炉", note: "熄灭采暖炉，冻伤和肺病增多。" },
    { name: "军法戒严", link: "无", ask: "颁行军法戒严", note: "严惩违纪抗命，士气随之压抑。" }
  ];
  var STANCES = ["反对", "犹豫", "支持"];
  var HELP_LAYERS = [
    ["底层", ["时间"]],
    ["活下去", ["军需", "医疗", "人心"]],
    ["统筹", ["议事"]],
    ["走出去", ["海图", "外出", "舰船", "科技"]],
    ["有故事", ["角色"]]
  ];
  var HELP = [
    {
      key: "总览",
      layer: "开卷",
      en: "Overview",
      title: "总览",
      lead: "你将扮演一八四五年北极远征队的军需文书，掌管幽冥号和惊恐号两艘船、一百二十九人的全部物资。整张卡的核心玩法是在冰海里统筹物资、查病稳人心，同时向外探路补给、在议事桌上说服军官团做决断，带着尽可能多的人活着离开。航程没有时间上限和固定结局，打通西北航道、弃船南撤获救或留居极地部族都由你的选择自然走出。",
      sections: [
        {
          head: "界面说明",
          items: [
            ["左栏导航", "切换正文和各实务页面，议事旁标出在议条数。"],
            ["栏底按钮", "打开游玩手册、切换界面主题或返回酒馆界面。"],
            ["预设设置", "使用创世回廊预设时，须关闭预设中名称含「格式要求」的条目。"],
            ["右栏状态", "显示位置、日期、时令、口粮、燃煤、士气、纪律和已生效政令。"],
            ["指令确认", "操作按钮将指令填入正文输入框，由你确认后发送，多数效果在正文中结算。"],
            ["随带批单", "标有「随带批单」的指令发送即生效，取消须先清空输入框。"]
          ]
        },
        {
          head: "基本流程",
          items: [
            ["查阅", "查看库存和人员状态。"],
            ["统筹", "依季节调整开支，提交军官审批。"],
            ["外出", "通过测绘、补给、破冰寻找出路。"]
          ]
        }
      ]
    },
    {
      key: "时间",
      layer: "底层",
      en: "Time",
      title: "时间",
      lead: "时间是整场远征的底层节拍，你的每一步行动都在同北极的季节赛跑。同一天里无论对话多少轮都不耗日常物资，只有日期向后推进时才会按天数自动结算口粮、燃煤、伤病和人心变化。摸清极昼、昼夜、极夜三段时令的节奏，趁夏季海冰松动赶路、在入冬前备足物资，才能熬过漫长寒冬。",
      sections: [
        {
          head: "结算规则",
          items: [
            ["同日零消耗", "剧情停留在同一日期内，无论对话多少轮，均不扣除日常口粮、采暖燃煤和酒水。"],
            ["跨日结算", "正文日期向后推进时，按经过天数、存活人数和生效档位一次性扣除日常消耗。"],
            ["单次结算", "狩猎、易物、炸冰、文娱活动、个人安抚属于专项行动，在发生当回合单独结算。"]
          ]
        },
        {
          head: "三段时令",
          items: [
            ["极昼", "白昼持续全天，气温相对较高，海冰开始松动，适合测绘及航行推进。"],
            ["昼夜", "春秋过渡时期，适合清点库存、补充物资，为越冬或开春行动提前准备。"],
            ["极夜", "持续数月的黑夜及严寒，士气、纪律每日下滑，精神压力持续累积。"]
          ]
        },
        {
          head: "四幕开局",
          items: [
            ["选择幕次", "启程时可在四个历史节点中任选一幕进入。"],
            ["靠前幕次", "初始物资充足，适合从头规划航程。"],
            ["靠后幕次", "物资紧缺，开局即面临严峻局势。"]
          ]
        }
      ],
      at: "右栏显示当前日期、时令，右栏收起后由顶栏显示日期。"
    },
    {
      key: "军需",
      layer: "活下去",
      en: "Stores",
      title: "军需",
      lead: "军需是全队赖以存续的物资储备，两艘船上共有十一项记在军需簿里的实数物资。每日饮食、取暖、治病和破冰均会自动扣减，一旦储备见底，船员便会迅速病倒甚至哗变。平时要常查军需簿留意各项还能支撑几天，及时安排外出补给，或在必要时向军官陈请压低开支。",
      sections: [
        {
          head: "物资分类",
          items: [
            ["口粮", "包括干粮、罐头、鲜肉、柠檬汁，供日常饮食并防治饮食病症。"],
            ["配发顺序", "有鲜肉时自动优先配发，不足部分由干粮、罐头补足。"],
            ["燃煤", "用于伙房、全船采暖、蒸汽机破冰。"],
            ["海豹油", "优先抵扣伙房日常用煤，一桶可抵五天，弃船后同样用于化雪煮食。"],
            ["朗姆酒", "用于日常配发、节庆活动、个人安抚。"],
            ["医药", "用于日常配药、特批鸦片酊。"],
            ["弹药", "用于外出狩猎、炸冰、警卫。"],
            ["工材", "用于搭设戏台、改制雪橇、炸冰。"],
            ["贸易箱", "用于同原住民交换稀缺物资。"]
          ]
        },
        {
          head: "节流代价",
          items: [
            ["节流措施", "减粮、压低采暖、节药留存、停酒均可延长储备天数。"],
            ["相应代价", "士气和纪律下降，发病率升高，病号折损加重。"],
            ["寒季采暖", "十一月至次年三月为寒季，压低采暖会推高发病、压低士气，旺火暖舱则有助士气和康复。"],
            ["断粮断煤", "断粮或断煤会重挫士气并推高伤病，连日断粮将引发大批病故。"]
          ]
        }
      ],
      at: "在「军需」页的「仓储」查看存量，在「统计」查看出入库记录和缺口天数。"
    },
    {
      key: "医疗",
      layer: "活下去",
      en: "Medicine",
      title: "医疗",
      lead: "极地航行既考物资，也考全员的体魄和精神，医疗系统同时管着两舰的身体伤病和骨干的个人心神。你不是医生，没法直接出手治病，但可以通过调整医药配给、采暖和口粮帮伤员休养好转，并留意异常病症去同医官追查病根。遇到心神恍惚或崩溃的同伴，也要及时靠谈心、批酒或批药稳住，以免核心人手停摆拖垮全队。",
      sections: [
        {
          head: "医药配给",
          items: [
            ["调整档位", "在「议事」页的「调整」选择足量配药、常规配药或节药留存。"],
            ["足量配药", "加快康复、减少恶化和病故，但耗药较快，不宜长期开启。"],
            ["节药留存", "节省医药，但伤病恶化加快，士气下降。"],
            ["医药耗尽", "三档均按无药结算，重病死亡率明显上升。"]
          ]
        },
        {
          head: "追查病根",
          items: [
            ["核查病源", "用药无法根除病源，须在正文中同医官到医务室或储物舱核查。"],
            ["相关线索", "留意库存异样和各人名下的病症。"],
            ["对症议案", "先在正文中取得实据，再提出对应议案，各席才会松口。"]
          ]
        },
        {
          head: "病症机制",
          items: [
            ["恶化原因", "减粮、寒季低温、节药留存、断粮断煤均会推高发病和恶化风险。"],
            ["饮食隐患", "饮食失衡或补给隐患会持续损害体质。"],
            ["恢复条件", "口粮足且不低于七折时轻症可自愈，有药且非节药时重病亦可好转。"]
          ]
        },
        {
          head: "个人心神",
          items: [
            ["心神三档", "六位核心女性和具名船员的心神分为镇定、恍惚、崩溃三档。"],
            ["压力累积", "饥寒、极夜、低士气会累积全队压力，满额时一人下降一档。"],
            ["重大变故", "亲历重大变故者可能立即降档。"],
            ["出面谈心", "不耗物资，仅可使恍惚恢复镇定，任意两次须间隔满五天。"],
            ["特批朗姆酒", "消耗一桶朗姆酒，使恍惚或崩溃回升一档。"],
            ["特批鸦片酊", "消耗两份医药，直接恢复镇定。"]
          ]
        },
        {
          head: "人员限制",
          items: [
            ["重病", "重病者无法带队或随队离船。"],
            ["崩溃", "崩溃者无法履职，不能带队离船，军官无法出席议事。"],
            ["拖累纪律", "崩溃者留队期间，每日拖累全船纪律。"],
            ["编制统计", "在舰军官、医官、具名船员的健康状况均计入所属船只。"]
          ]
        }
      ],
      at: "在「船员」页的「病情」查看两舰病号和各人病症、心神，点选个人可安抚。"
    },
    {
      key: "人心",
      layer: "活下去",
      en: "Morale",
      title: "人心",
      lead: "人心记着全船官兵的士气和纪律，决定这支一百多人的队伍能否稳住秩序、齐心求生。漫长极夜、减粮停酒、受冻和同伴病故都会一天天消磨人心，一旦跌得太低，船上就会闹出怠工、偷粮甚至哗变。除了尽量保住饮食和采暖，还可以定期拨出物资在甲板大棚里筹办文娱活动，把压抑的气氛重新拉起来。",
      sections: [
        {
          head: "士气纪律",
          items: [
            ["两项数值", "士气体现精神面貌，纪律体现舰上秩序。"],
            ["下降原因", "极夜、减粮、停酒、缺煤、人员病故均会持续扣减。"],
            ["自然回升", "非极夜且口粮足额、酒暖不缺时，士气会缓慢回升。"],
            ["数值过低", "引发怠工、盗粮乃至哗变。"]
          ]
        },
        {
          head: "船舱文娱",
          items: [
            ["集体活动", "共有甲板礼拜、北极夜校、皇家北极剧院、假面变装舞会、节庆盛宴五项。"],
            ["活动效果", "提升士气或纪律，并缓解全队压力，除甲板礼拜外均消耗物资。"],
            ["活动间隔", "任意两场须间隔满十四天，仅在舰上可办。"],
            ["主持礼拜", "甲板礼拜须由总指挥官或代理指挥官到场主持。"]
          ]
        }
      ],
      at: "在「船员」页的「文娱」查看士气、纪律并筹办集体活动。"
    },
    {
      key: "议事",
      layer: "统筹",
      en: "Council",
      title: "议事",
      lead: "你是没有军阶的平民文书，掌管军需簿却无权下达军令，一切开支调整和全船大事均须军官拍板。日常调配口粮、采暖、医药和酒水时，只需带着军需簿找在场最高军官当面陈请，牵动全船的大决策则须走立案、私下游说和正式表决的议事流程。摸清各位军官的立场和顾虑、手里握稳实据，才能在议事桌上赢得足够支持。",
      sections: [
        {
          head: "日常调整",
          items: [
            ["调整范围", "配给、采暖、医药、格罗格酒各分三档，从左到右由宽裕到紧缩。"],
            ["半年推演", "显示未来一百八十天的口粮、燃煤、士气，实线为现行方案，虚线为试调方案。"],
            ["当面陈请", "点击「申请」后，在正文中向在场最高军官陈请。"],
            ["非常措施", "绝境定额、寒季停炉须走政令议案，暖季停炉可当面陈请。"]
          ]
        },
        {
          head: "政令议案",
          items: [
            ["议案流程", "全船大事须经立案、游说、表决三步敲定。"],
            ["发起立案", "在「政令」页的「拟议新案」或正文中提出，危急时军官也会自行立案。"],
            ["常设措施", "绝境定额、寒季停炉、军法戒严可在「政令」页直接提请立案。"],
            ["议案时限", "同时至多两条议案，须在三日内敲定，满三日未结案自动搁置。"]
          ]
        },
        {
          head: "游说表决",
          items: [
            ["席位态度", "总指挥官、副指挥官、执行官、首席医官四席，各持支持、犹豫或反对。"],
            ["推动转变", "点击可到场的席位私下游说，或在正文中呈报账目、拿出实据。"],
            ["通过条件", "点击「表决」后，须拍板者到场支持，且到场席位严格过半支持。"]
          ]
        },
        {
          head: "颁行废止",
          items: [
            ["档位切换", "绝境定额、寒季停炉通过后直接切换档位，不计入已颁政令。"],
            ["已颁政令", "其余政令通过后持续生效，通常兼有利弊，上限四条。"],
            ["废止政令", "满额或不再适用时，点击「废止」提请立案，经表决移除。"]
          ]
        },
        {
          head: "席位变动",
          items: [
            ["无法出席", "重病、崩溃、离船在外的军官无法出席。"],
            ["顺位接替", "统帅或首席医官无法视事时，按职级由后一位自动接替。"],
            ["指挥空缺", "三位指挥官均无法视事时，到场各席过半支持即可通过。"]
          ]
        }
      ],
      at: "在「议事」页的「调整」陈请日常档位，在「政令」处理在议事项、常设措施和已颁政令。"
    },
    {
      key: "海图",
      layer: "走出去",
      en: "Chart",
      title: "海图",
      lead: "海图标出了这片冰海里的十三处海区和据点，但开局时前路大多还是未知空白。你只能先把所在海区和紧挨着的相邻海区一步步测绘清楚，再同军官商定航向，把船队或营地一格格往前推进。海图同时也是外出行动的入口，点开附近据点就能直接查看冰情、筹备测绘或发起各类派遣。",
      sections: [
        {
          head: "图面说明",
          items: [
            ["海区据点", "共十三处据点，金色脉冲环标注队伍当前位置。"],
            ["测绘标记", "已测绘的据点和航线亮作金色，未探明水道为暗色点线。"],
            ["季节变化", "海冰和积雪随日期进退，极夜时图面转暗。"],
            ["交互方式", "可拖动、缩放，点击据点查看当地概况和可执行派遣。"]
          ]
        },
        {
          head: "测绘推进",
          items: [
            ["测绘范围", "测绘队每次仅能测绘当前海区，或航线直连的相邻海区。"],
            ["更远区域", "须先将船队或营地推进至邻近据点。"],
            ["航线推进", "探明冰情后同军官商定航向，冰情允许时开船，必要时转移营地。"]
          ]
        },
        {
          head: "海区差异",
          text: "各海区冰情、补给、风险差异显著，行进前应参考冰区领航员的判断和当地线索。"
        }
      ],
      at: "在「海图」页点击据点查看信息，发起测绘或各类派遣。"
    },
    {
      key: "外出",
      layer: "走出去",
      en: "Shore Parties",
      title: "外出",
      lead: "两艘船随船携带的储备终会耗尽，想在冰海里长期活下去，就得主动派人离船向外寻路。外出玩法涵盖冰原狩猎、搜刮前人补给窖，以及同极地原住民部族易物学艺，是获取救命鲜肉、海豹油和生存手艺的主要途径。派队前要看好距离和猎队经验，挑状态完好的人手带队，避开生手硬碰猛兽的无谓折损。",
      sections: [
        {
          head: "行动类型",
          items: [
            ["冰原狩猎", "消耗少量弹药，依区域猎取水禽、海豹、驯鹿、北极熊，获取鲜肉、海豹油。"],
            ["狩猎境界", "随实战积累提升，决定围猎大型猎物的成败和收获。"],
            ["旧迹搜刮", "部分海区留有前人的补给窖或船骸，可派远行队搜寻粮煤、器材。"],
            ["部族往来", "接触因纽特部族后，可用贸易箱交换鲜肉、海豹油等补给，或学习极地生存技艺。"]
          ]
        },
        {
          head: "派遣规则",
          items: [
            ["人手限制", "重病或心神崩溃者无法离船。"],
            ["派遣距离", "出猎、易物、学艺仅限当前海区和相邻海区，身处维多利亚海峡时也可前往部族营地。"],
            ["猛兽风险", "大型猛兽收益最高，但生手队伍强行围猎极易重伤或阵亡。"],
            ["行动消耗", "仅按实耗扣除弹药、工材、贸易箱。"],
            ["日常口粮", "外出期间仍由跨日结算统一扣除。"]
          ]
        }
      ],
      at: "在「海图」页选中据点发起出猎、搜刮、易物、学艺，或在正文中自行组织人手。"
    },
    {
      key: "舰船",
      layer: "走出去",
      en: "Ships",
      title: "舰船",
      lead: "幽冥号和惊恐号是全队在极地安身立命的移动堡垒，两艘船不会破损沉没，真正威胁队伍的是厚冰长年困锁带来的消耗。航行遇冰时可以请船长点火启动蒸汽机或用火药炸冰开路，实在弹尽粮绝时也能决定并船或弃船登岸。点开舰船页还能按甲板层级浏览两舰全部舱室，随时前往储物舱盘库、医务室查病或找人私谈。",
      sections: [
        {
          head: "船体规则",
          items: [
            ["不设耐久", "两艘船不会破损沉没，不必消耗工材修船。"],
            ["核心威胁", "厚冰长期困锁会耗尽燃煤、口粮和人手。"],
            ["并船弃船", "并船只改人员驻地，弃船时燃煤全留、其余按雪橇载量带走且可折返搬运。"]
          ]
        },
        {
          head: "破冰航行",
          items: [
            ["点火破冰", "遇碎冰带或短暂活水缝时，可在正文中向船长提请蒸汽机点火。"],
            ["点火消耗", "每日额外消耗一吨燃煤，燃煤耗尽后自动熄火。"],
            ["炸冰开路", "冰脊封道时，可在正文中提请军官批领黑火药、工材炸冰。"]
          ]
        },
        {
          head: "舰内舱室",
          items: [
            ["舱室数量", "两船各有十六处空间，其中十三处为两船共有。"],
            ["幽冥号", "独设文书室、标本暗房、工匠舱。"],
            ["惊恐号", "独设领航室、雪橇舱、禁闭室。"],
            ["舱室用途", "线索核查、私下交谈、突发事件均对应具体舱室。"]
          ]
        }
      ],
      at: "在「舰船」页切换船只、按甲板层级浏览舱室并点击「前往」。"
    },
    {
      key: "科技",
      layer: "走出去",
      en: "Science",
      title: "科技",
      lead: "除了寻找西北航道，这支远征队还肩负着地磁观测、标本采集和向外传讯等皇家学会任务。你可以在正文里去冰砖观测站测地磁、借银版相机留影，或借捕鲸船、气球和商站向外送出消息，为旅程增添极地实景和剧情线索。科技页的专属研究和工程玩法将在后续版本开放，眼下这类行动直接通过对话展开即可，不额外扣减物资。",
      sections: [
        {
          head: "主要内容",
          items: [
            ["极地科考", "在冰砖观测站记录地磁，协助博物学家采集样本，极昼期间以银版照相机留影。"],
            ["对外传讯", "以旗语、雾炮、投信气球、白狐铜项圈传讯，或托捕鲸船、陆上商站转递。"]
          ]
        },
        {
          head: "当前定位",
          items: [
            ["结算范围", "科考、传讯仅在正文中展开，暂不触发额外的物资消耗或数值变动。"],
            ["尚未开放", "「科技」页的「研究」「工程」敬请期待。"]
          ]
        }
      ],
      at: "在正文中直接发起，或在「海图」页具备条件的据点点击传讯，在「舰船」页前往标本暗房、冰砖观测站。"
    },
    {
      key: "角色",
      layer: "有故事",
      en: "Dossiers",
      title: "角色",
      lead: "这趟航程里陪你同舟共济的，有六位可深度交往的核心女性和八位各司其职的具名船员。本卡不设好感数字，你同每位核心女性的关系会随并肩共事自然走向战友或恋人，也可能因理念冲突闹僵决裂，而她们的信任会直接左右议事桌上的投票。所有人都会生病、崩溃乃至离世，没有任何免死保护，点开角色页即可查看她们的卷宗、近况和换装立绘。",
      sections: [
        {
          head: "卷宗机制",
          items: [
            ["尚未结识", "卷宗仅显示零星传闻。"],
            ["正式结识", "解锁生平、健康、心神、所在位置和四个场合的换装立绘。"]
          ]
        },
        {
          head: "人物关系",
          items: [
            ["自然推进", "不设好感数值，随实际相处推进。"],
            ["双路关系", "分为战友路线、倾心路线。"],
            ["关系破裂", "原则冲突会转入失和或决裂，失和可当面补救，决裂须以实际行动挽回。"],
            ["议事支持", "信任度高的军官更倾向支持你的提案。"],
            ["情报来源", "同医官、领航员、厨师、木匠长、轮机长交好，更易尽早获知库房异常和冰情。"]
          ]
        },
        {
          head: "死亡规则",
          items: [
            ["无免死保护", "六位核心女性和所有具名船员都可能患病、受创、崩溃乃至死亡。"],
            ["永久离世", "离世后立绘转为黑白，无法挽回。"]
          ]
        }
      ],
      at: "在「角色」页查阅六位核心女性的卷宗、立绘、关系阶段。"
    }
  ];
  var STORES = [
    { group: "口粮", en: "Provisions", items: [["干粮", "份"], ["罐头", "份"], ["鲜肉", "份"], ["柠檬汁", "桶"]] },
    { group: "燃料酒药", en: "Fuel & Spirits", items: [["燃煤", "吨"], ["海豹油", "桶"], ["朗姆酒", "桶"], ["医药", "份"]] },
    { group: "器材货箱", en: "Gear & Trade", items: [["弹药", "份"], ["工材", "份"], ["贸易箱", "箱"]] }
  ];
  var LADEN = { 干粮: 96e3, 罐头: 41e3, 鲜肉: 600, 柠檬汁: 70, 燃煤: 160, 海豹油: 0, 朗姆酒: 80, 医药: 100, 弹药: 200, 工材: 100, 贸易箱: 20 };
  var STORE_KEYS = STORES.flatMap((g) => g.items.map((i) => i[0]));
  var UNIT = Object.fromEntries(STORES.flatMap((g) => g.items));

  // src/state.js
  var num = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
  var str = (v, d) => v == null || v === "" ? d || "" : String(v);
  var tab = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
  var SHIPS = ["幽冥号", "惊恐号"];
  var HEALTH = ["健康", "轻症", "重病", "已故"];
  var mind = (v) => MIND.includes(v) ? v : MIND[0];
  function ship(raw, full) {
    const o = raw || {};
    return { 健康: num(o.健康 == null ? full : o.健康), 轻症: num(o.轻症), 重病: num(o.重病), 已故: num(o.已故) };
  }
  function parseTime(text) {
    const m = /(\d{4})年(\d{1,2})月(\d{1,2})日\s*(\d{1,2}[:：]\d{2})?/.exec(String(text || ""));
    if (!m) return null;
    const p = (n) => String(n).padStart(2, "0");
    return { y: +m[1], m: +m[2], d: +m[3], clock: (m[4] || "").replace("：", ":"), iso: m[1] + "-" + p(m[2]) + "-" + p(m[3]) };
  }
  function readStat(sd) {
    const raw = sd || currentStat() || {};
    const 时空 = raw.时空 || {}, 军需 = raw.军需 || {}, 两舰 = raw.两舰 || {}, 政令 = raw.政令 || {}, 人心 = raw.人心 || {}, 勘探 = raw.勘探 || {}, 女主 = raw.女主 || {};
    const D = {
      _empty: !sd && !currentStat(),
      时间: str(时空.时间),
      时令: str(时空.时令),
      海域: str(时空.海域),
      大地点: str(时空.大地点),
      小地点: str(时空.小地点),
      身处: str(时空.身处, "随队"),
      军需: Object.fromEntries(STORE_KEYS.map((key) => [key, num(军需[key])])),
      两舰: { 幽冥号: ship(两舰.幽冥号, 65), 惊恐号: ship(两舰.惊恐号, 64) },
      政令: Object.fromEntries(POLICIES.map((p) => [p.key, str(政令[p.key], p.def || p.opts[0])])),
      已颁: Object.entries(tab(政令.已颁政令)).map(([名, o]) => ({ 名, 效果: str(tab(o).效果), 联动: str(tab(o).联动, "无"), 修正: tab(tab(o).修正) })),
      在议: Object.entries(tab(政令.在议事项)).map(([名, o]) => ({ 名, 缘由: str(tab(o).缘由), 效果: str(tab(o).效果), 提议人: str(tab(o).提议人), 立案日期: str(tab(o).立案日期), 联动: str(tab(o).联动, "无"), 对象: str(tab(o).对象), 席位: tab(tab(o).席位) })),
      士气: num(人心.士气),
      纪律: num(人心.纪律),
      近期活动: { 名称: str(人心.近期活动 && 人心.近期活动.名称), 日期: str(人心.近期活动 && 人心.近期活动.日期) },
      近期谈心: { 对象: str(人心.近期谈心 && 人心.近期谈心.对象), 日期: str(人心.近期谈心 && 人心.近期谈心.日期) },
      狩猎境界: str(勘探.狩猎境界, "生手"),
      已测绘: Array.isArray(勘探.已测绘海域) ? 勘探.已测绘海域.map(String) : [],
      女主: Object.fromEntries(CAST.map((c) => {
        const o = 女主[c.key] || {};
        return [c.key, { 状况: str(o.状况, "健康"), 病情: str(o.病情), 心神: mind(o.心神), 所在: str(o.所在), 关系: str(o.关系, "未识") }];
      })),
      名单: Object.entries(raw.船员名单 || {}).map(([名, v]) => {
        const o = v && typeof v === "object" ? v : {};
        return { 名, 职位: str(o.职位), 编制: str(o.编制), 所在: str(o.所在, str(o.编制)), 状态: str(o.状态, "健康"), 病情: str(o.病情), 心神: mind(o.心神), 简注: str(o.简注) };
      })
    };
    D.t = parseTime(D.时间);
    return D;
  }
  var MED = { 足量配药: { 重病: 0.02, 轻症: 3e-3, 士气: 0 }, 常规配药: { 重病: 0.01, 轻症: 0, 士气: 0 }, 节药留存: { 重病: 6e-3, 轻症: 0, 士气: -0.05 } };
  var MOTION_MAX = 2;
  var DECREE_MAX = 4;
  var SHELVE_DAYS = 3;
  var MOD_KEYS = ["疫病", "防寒", "坏血", "士气", "纪律", "心神", "口粮", "燃煤", "医药"];
  var MOD = {
    乘: { 小利: 0.8, 大利: 0.6, 小弊: 1.2, 大弊: 1.5 },
    耗用: { 小利: 0.9, 小弊: 1.1, 大弊: 1.25 },
    加: { 小利: 0.15, 大利: 0.3, 小弊: -0.15, 大弊: -0.3 },
    乘限: [0.5, 1.5],
    加限: 0.6
  };
  var ADD = ["士气", "纪律"];
  var USE = ["口粮", "燃煤", "医药"];
  function mods(D) {
    const out = Object.fromEntries(MOD_KEYS.map((k2) => [k2, ADD.includes(k2) ? 0 : 1]));
    D.已颁.forEach((x) => Object.entries(x.修正).forEach(([k2, lv]) => {
      if (!MOD_KEYS.includes(k2)) return;
      if (ADD.includes(k2)) out[k2] += MOD.加[lv] || 0;
      else out[k2] *= (USE.includes(k2) ? MOD.耗用[lv] : MOD.乘[lv]) || 1;
    }));
    MOD_KEYS.forEach((k2) => {
      out[k2] = ADD.includes(k2) ? Math.max(-MOD.加限, Math.min(MOD.加限, out[k2])) : Math.max(MOD.乘限[0], Math.min(MOD.乘限[1], out[k2]));
    });
    return out;
  }
  var COEF = { 足额: 1, 七折: 0.7, 半粮: 0.5, 绝境定额: 0.3 };
  var HEAT = { 全船停炉: 0, 低温省煤: 0.06, 标准采暖: 0.12, 旺火暖舱: 0.2 };
  var alive = (D) => SHIPS.reduce((n, s) => n + D.两舰[s].健康 + D.两舰[s].轻症 + D.两舰[s].重病, 0);
  var tally = (D, key) => SHIPS.reduce((n, s) => n + D.两舰[s][key], 0);
  var sealed = (D) => D.已颁.some((x) => x.联动 === "停扣罐头");
  var foodDaily = (D) => alive(D) * (COEF[D.政令.配给档位] || 1) * mods(D).口粮;
  var heatDaily = (D) => (HEAT[D.政令.采暖档位] || 0) * mods(D).燃煤;
  var steamDaily = (D) => D.政令.蒸汽机 === "点火破冰" ? 1 : 0;
  var coalDaily = (D) => 0.05 * mods(D).燃煤 + heatDaily(D) + steamDaily(D);
  var medDaily = (D) => {
    const t = MED[D.政令.医药配给] || MED.常规配药;
    return (tally(D, "重病") * t.重病 + tally(D, "轻症") * t.轻症) * mods(D).医药;
  };
  function foodDays(D) {
    const daily = foodDaily(D);
    if (!daily) return null;
    return Math.floor((D.军需.干粮 + D.军需.鲜肉 + (sealed(D) ? 0 : D.军需.罐头)) / daily);
  }
  function coalDays(D) {
    const coal = D.军需.燃煤, base = heatDaily(D) + steamDaily(D), oilDays = D.军需.海豹油 * 5;
    if (coal <= 0) return 0;
    if (base * oilDays >= coal) return Math.floor(coal / base);
    return Math.floor(oilDays + (coal - base * oilDays) / coalDaily(D));
  }
  var cold = (D) => D.时令 === "极夜" || (D.t ? [11, 12, 1, 2, 3].includes(D.t.m) : false);
  var LOW_SPIRIT = 40;
  var moraleWord = (v) => v >= 75 ? "昂扬" : v >= 50 ? "平稳" : v >= 25 ? "压抑" : "濒溃";
  var orderWord = (v) => v >= 75 ? "严整" : v >= 50 ? "守序" : v >= 25 ? "松散" : "哗变";
  function postOf(c, D) {
    if (D.女主.富兰克林.状况 !== "已故") return c.post;
    if (c.key === "克洛泽") return "远征队总指挥官　惊恐号船长";
    if (c.key === "菲茨") return D.女主.克洛泽.状况 === "已故" ? "远征队总指挥官　幽冥号船长" : "幽冥号船长";
    return c.post;
  }
  function recentTurns(limit, scan) {
    const last = safeLastMessageId(), out = [];
    if (last == null) return out;
    const isUser = (mid) => {
      const m = readFloor(mid);
      return !!m && m.role === "user";
    };
    let end = last;
    while (end > 0 && out.length < limit && last - end < (scan || 60)) {
      let start2 = end - 1;
      while (start2 > 0 && isUser(start2)) start2--;
      const cur = floorVars2(end), prev = floorVars2(start2);
      if (cur && prev) out.push({ D: readStat(cur), P: readStat(prev) });
      end = start2;
    }
    return out;
  }
  function stockSeries(limit, scan) {
    const turns = recentTurns(limit, scan).reverse(), pts = [];
    const dayNo2 = (t) => Date.UTC(t.y, t.m - 1, t.d) / 864e5;
    const push = (day, D) => {
      const last = pts[pts.length - 1];
      if (last && day <= last.day) last.军需 = D.军需;
      else pts.push({ day, 军需: D.军需 });
    };
    turns.forEach((x, i) => {
      if (!x.D.t) return;
      if (!pts.length && x.P.t) push(Math.min(dayNo2(x.P.t), dayNo2(x.D.t) - 1), x.P);
      push(dayNo2(x.D.t), x.D);
    });
    return pts;
  }
  function turnAt(mid) {
    const cur = floorVars2(mid);
    if (!cur) return null;
    let start2 = mid - 1;
    while (start2 > 0) {
      const m = readFloor(start2);
      if (!m || m.role !== "user") break;
      start2--;
    }
    const prev = start2 >= 0 ? floorVars2(start2) : null;
    return { D: readStat(cur), P: prev ? readStat(prev) : null };
  }
  function storeDelta(P2, D) {
    return STORE_KEYS.filter((key) => P2.军需[key] !== D.军需[key]).map((key) => {
      const v = D.军需[key] - P2.军需[key];
      return { key, text: (v > 0 ? "+" : "-") + (key === "燃煤" ? Math.abs(v).toFixed(1) : String(Math.round(Math.abs(v)))), up: v > 0 };
    });
  }

  // src/scenes.js
  var SHUT = {
    露天甲板: cold,
    船长室: (D) => cold(D) || D.海域 === "维多利亚海峡"
  };
  var SHIP_OWN = { 船长室: "惊恐号" };
  var WINTER = "-越冬";
  var VARIED = Object.keys(SHUT);
  function sceneKey(name, D, ship2) {
    if (!D || !SHUT[name]) return "scene/" + name;
    const own = SHIP_OWN[name] === (ship2 || D.大地点) ? SHIP_OWN[name] + name : name;
    const names = SHUT[name](D) ? [own + WINTER, name + WINTER, own, name] : [own, name];
    return "scene/" + (names.find((n) => ART.has("scene/" + n)) || names[0]);
  }

  // src/morph.js
  var FADE = 260;
  var EASE = "cubic-bezier(0, 0, .2, 1)";
  var HOLD = 400;
  var GHOST = "data-ghost";
  var kids = (n) => Array.from(n.childNodes).filter((c) => !(c.nodeType === 1 && c.hasAttribute(GHOST)));
  var keyOf = (n) => n.getAttribute("data-x");
  var isZone = (x, y) => keyOf(x) != null || keyOf(y) != null;
  function fits(a, b) {
    const A = kids(a), B = kids(b);
    return A.length === B.length && A.every((x, i) => {
      const y = B[i];
      if (x.nodeType !== y.nodeType) return false;
      if (x.nodeType !== 1) return true;
      return x.tagName === y.tagName && (isZone(x, y) || fits(x, y));
    });
  }
  function syncAttrs(a, b) {
    Array.from(a.attributes).forEach((at2) => {
      if (!b.hasAttribute(at2.name)) a.removeAttribute(at2.name);
    });
    Array.from(b.attributes).forEach((at2) => {
      if (a.getAttribute(at2.name) !== at2.value) a.setAttribute(at2.name, at2.value);
    });
  }
  function pair(x, y, fx, top) {
    if (x.nodeType !== 1) {
      if (x.data !== y.data) x.data = y.data;
      return;
    }
    if (x.isEqualNode(y)) return;
    if ((top || isZone(x, y)) && (keyOf(x) !== keyOf(y) || !fits(x, y))) {
      swap(x, y, fx);
      return;
    }
    syncAttrs(x, y);
    const A = kids(x), B = kids(y);
    A.forEach((c, i) => pair(c, B[i], fx));
  }
  function swap(a, b, fx) {
    const view2 = a.ownerDocument.defaultView, p = a.parentNode;
    const calm = view2.matchMedia && view2.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const box = fx && a.animate && p.nodeType === 1 && !calm ? a.getBoundingClientRect() : null;
    if (!box || !box.width || !box.height) {
      a.replaceWith(b);
      return;
    }
    const from = parseFloat(view2.getComputedStyle(a).opacity), scroll = a.scrollTop;
    const g = a.cloneNode(true);
    g.querySelectorAll("[" + GHOST + "]").forEach((n) => n.remove());
    g.setAttribute(GHOST, "");
    g.setAttribute("aria-hidden", "true");
    g.style.cssText += ";position:absolute;left:0;top:0;margin:0;box-sizing:border-box;width:" + box.width + "px;height:" + box.height + "px;pointer-events:none;";
    a.replaceWith(b);
    if (view2.getComputedStyle(b).animationName !== "none") return;
    p.appendChild(g);
    g.scrollTop = scroll;
    const at2 = g.getBoundingClientRect();
    g.style.left = box.left - at2.left + "px";
    g.style.top = box.top - at2.top + "px";
    const cs = view2.getComputedStyle(p);
    const add = cs.backgroundImage === "none" && /^(transparent|rgba\(.*,\s*0\))$/.test(cs.backgroundColor);
    const blend = add ? "plus-lighter" : "normal";
    const iso = add ? p.animate([{ isolation: "isolate" }, { isolation: "isolate" }], { duration: 1, fill: "forwards" }) : null;
    const slow = +b.getAttribute("data-fade") || 0, ms = slow || FADE;
    const fin = b.animate([{ opacity: 0, mixBlendMode: blend }, { mixBlendMode: blend }], { duration: ms, easing: EASE, fill: "backwards" });
    const fout = g.animate([{ opacity: from, mixBlendMode: blend }, { opacity: 0, mixBlendMode: blend }], { duration: ms, easing: EASE, fill: "forwards" });
    const end = () => {
      g.remove();
      if (iso) iso.cancel();
    };
    fout.onfinish = end;
    fout.oncancel = end;
    const late = Array.from(b.querySelectorAll("img")).filter((i) => !i.complete);
    if (late.length) {
      fin.pause();
      fout.pause();
      const ready = Promise.all(late.map((i) => i.decode ? i.decode().catch(() => {
      }) : null));
      Promise.race([ready, new Promise((r) => view2.setTimeout(r, slow ? HOLD * 6 : HOLD))]).then(() => {
        fin.play();
        fout.play();
      });
    }
  }
  function morphInto(host2, html, fx) {
    const t = host2.ownerDocument.createElement("template");
    t.innerHTML = html;
    const A = kids(host2), B = Array.from(t.content.childNodes);
    const ok = A.length === B.length && A.every((x, i) => x.nodeType === B[i].nodeType && (x.nodeType !== 1 || x.tagName === B[i].tagName));
    if (!ok) {
      host2.innerHTML = html;
      return;
    }
    A.forEach((x, i) => pair(x, B[i], fx, true));
  }

  // src/roll.js
  var MS = 850;
  var seen = /* @__PURE__ */ new Map();
  var turn = /* @__PURE__ */ new WeakMap();
  function roll(el, from, to, view2) {
    const last = el.textContent, digits = (last.split(".")[1] || "").length;
    const id = (turn.get(el) || 0) + 1;
    turn.set(el, id);
    let t0 = 0;
    const step = (now) => {
      if (turn.get(el) !== id || !el.isConnected) return;
      t0 = t0 || now;
      const t = Math.min(1, (now - t0) / MS), v = (from + (to - from) * (1 - Math.pow(1 - t, 3))).toFixed(digits);
      el.textContent = t < 1 ? v : last;
      if (t < 1) view2.requestAnimationFrame(step);
    };
    view2.requestAnimationFrame(step);
  }
  function rollNumbers(host2, scope) {
    const view2 = host2.ownerDocument.defaultView;
    const calm = view2.matchMedia && view2.matchMedia("(prefers-reduced-motion: reduce)").matches;
    host2.querySelectorAll("[data-roll]:not([data-ghost] *)").forEach((el) => {
      const key = scope + el.dataset.roll, to = Number(el.textContent), from = seen.get(key);
      if (!Number.isFinite(to)) return;
      seen.set(key, to);
      if (from != null && from !== to && !calm) roll(el, from, to, view2);
    });
  }

  // src/aside.js
  var h = escapeHtml;
  var cap = (en, cn) => '<div class="exp-cap"><span class="exp-eyebrow">' + en + "</span><b>" + cn + "</b></div>";
  var sig = (D) => ({ 粮: foodDays(D), 煤: D.军需.燃煤, 人: alive(D), 病: tally(D, "轻症") + tally(D, "重病"), 故: tally(D, "已故"), 士气: D.士气, 纪律: D.纪律 });
  function turnDeltas() {
    const turn2 = recentTurns(1)[0], out = {};
    if (!turn2) return out;
    const a = sig(turn2.P), b = sig(turn2.D);
    Object.keys(b).forEach((key) => {
      if (a[key] == null || b[key] == null || a[key] === b[key]) return;
      const v = b[key] - a[key];
      out[key] = '<u class="' + (key === "故" ? "exp-grave" : v > 0 !== (key === "病") ? "exp-up" : "") + '">' + (v > 0 ? "+" : "-") + (key === "煤" ? Math.abs(v).toFixed(1) : Math.abs(v)) + "</u>";
    });
    return out;
  }
  var dl = {};
  var row = (key, label, value, unit) => '<div class="exp-row" data-k="' + key + '"><span>' + label + "</span><i></i>" + (dl[key] || "<u></u>") + '<b data-roll="' + key + '">' + h(value) + "</b><em>" + (unit || "") + "</em></div>";
  var meter = (key, label, v, word) => '<div class="exp-meter' + (v < LOW_SPIRIT ? " exp-low" : "") + '">' + row(key, label + "　" + word, v, "") + '<div class="exp-bar"><i style="width:' + Math.max(0, Math.min(100, v)) + '%"></i></div></div>';
  var asideHtml = () => '<div id="exp-now"></div>';
  var topHtml = () => '<div class="exp-slate" id="exp-slate"></div>';
  function put2(el, html) {
    if (el && el.innerHTML !== html) el.innerHTML = html;
  }
  var FLASH_MS = 1400;
  var flashKeys = [];
  var flashAt = 0;
  var drawn = "";
  function applyFlash() {
    const now = $id("exp-now");
    if (!now || Date.now() - flashAt > FLASH_MS) return;
    flashKeys.forEach((key) => {
      const el = now.querySelector('[data-k="' + key + '"] b');
      if (el && !el.classList.contains("exp-flash")) {
        el.style.animationDelay = "-" + (Date.now() - flashAt) + "ms";
        el.classList.add("exp-flash");
      }
    });
  }
  function renderNow() {
    const D = readStat();
    const slate = $id("exp-slate"), now = $id("exp-now");
    if (D._empty || !D.t) {
      put2(slate, "<b>尚未启程</b>");
      put2(now, "");
      drawn = "";
      return;
    }
    const scene = ROOMS.includes(D.小地点) ? D.小地点 : D.大地点 === "雪橇营地" ? "雪橇营地" : D.海域;
    const picture = sceneKey(scene, D);
    const where = [.../* @__PURE__ */ new Set([D.海域, D.大地点, D.小地点])].filter(Boolean);
    const dot = '<u class="exp-sl-dot">·</u>';
    const place2 = (list) => list.map((x, i) => i === list.length - 1 ? "<b>" + h(x) + "</b>" : h(x)).join(dot);
    const season = D.时令 ? dot + "<em" + (D.时令 === "极夜" || D.时令 === "极昼" ? ' class="exp-sl-hi"' : "") + ">" + h(D.时令) + "</em>" : "";
    const lead = where.length > 2 ? "<i>" + h(where[0]) + dot + "</i>" : "";
    put2(slate, '<div class="exp-slate-full"><span class="exp-sl-t"><b>' + D.t.y + "年" + D.t.m + "月" + D.t.d + "日</b>" + (D.t.clock ? "<i>　" + h(D.t.clock) + "</i>" : "") + (season ? "<i>" + season + "</i>" : "") + '</span><span class="exp-sl-gap"></span><span class="exp-sl-p">' + lead + place2(where.slice(-2)) + '</span></div><div class="exp-slate-slim">' + where.filter((x) => x !== scene).map(h).join(dot) + "</div>");
    const days = foodDays(D), sick = tally(D, "轻症") + tally(D, "重病");
    dl = turnDeltas();
    const html = '<div class="exp-now-art" data-x="' + h(picture) + '" data-fade="1000">' + art(picture, "16 / 9", scene, "", true) + '<div class="exp-now-cap"><div class="exp-eyebrow">' + h(EN[scene] || "") + "</div><b>" + h(scene) + '</b></div></div><div class="exp-now-sec"><div class="exp-day"><b>' + D.t.m + "月" + D.t.d + "日</b><span>" + D.t.y + '</span></div><div class="exp-day-sub">' + [D.t.clock, D.时令].filter(Boolean).map(h).join("　") + '</div></div><div class="exp-now-sec">' + cap("Survival", "存续") + row("粮", "口粮储备", days == null ? "—" : days, "天") + row("煤", "燃煤", D.军需.燃煤.toFixed(1), "吨") + row("人", "在编", alive(D), "人") + row("病", "伤病", sick, "人") + row("故", "已故", tally(D, "已故"), "人") + '</div><div class="exp-now-sec">' + cap("Morale", "人心") + meter("士气", "士气", D.士气, moraleWord(D.士气)) + meter("纪律", "纪律", D.纪律, orderWord(D.纪律)) + "</div>" + (D.已颁.length ? '<div class="exp-now-sec">' + cap("In Force", "已颁政令") + '<div class="exp-tags">' + D.已颁.map((x) => h(x.名)).join("<br>") + "</div></div>" : "");
    if (drawn !== html) {
      drawn = html;
      morphInto(now, html, true);
      rollNumbers(now, "now");
    }
    applyFlash();
  }
  function flashNow(after, before) {
    const a = sig(readStat(before)), b = sig(readStat(after));
    flashKeys = Object.keys(b).filter((key) => a[key] !== b[key]);
    flashAt = Date.now();
    applyFlash();
  }

  // src/fade.js
  function fadeOut(el, ms = 200) {
    if (!el || el.classList.contains("exp-out")) return Promise.resolve();
    el.style.setProperty("--out", ms + "ms");
    el.classList.add("exp-out");
    return new Promise((done) => setTimeout(() => {
      el.remove();
      done();
    }, ms));
  }

  // src/chart-map.js
  var RAD = Math.PI / 180;
  var R = 6371;
  var LON0 = -95;
  var K = R * (1 + Math.sin(70 * RAD));
  var EXTENT = { x0: -1750, y0: 1080, x1: 1500, y1: 3560 };
  var GRID = 0.5;
  function project(lat, lon) {
    const r = K * Math.tan((45 - lat / 2) * RAD), a = (lon - LON0) * RAD;
    return [r * Math.sin(a), r * Math.cos(a)];
  }
  var radiusOf = (lat) => K * Math.tan((45 - lat / 2) * RAD);
  var LAND = "M0 4960l0-4719 0 10 5 2-5 4 0 11 6 8 22 5 0 7 7 3 7 10 5 3-1 3-4 0 3 8 6-1 6 24-4 10 5 2 0 10 6 6-2 16-9 7 5 9 13 2 5 6-3 13 3 2-1 4 5 3 1 5-1 3-4 1-1 4-5 2 0 2 2 9 10 17 5 13 2 0-2 3 2 6 13 13 3-2 2 2 27 37 2 13 5 6 5 1 0 6 3-4-2 28-3 2 8 3-4 9 1 8 10 7-12 2 0 2 8 6 6 16 7 1 4 13 7 6 10-1 10 4 10 11 7 0-1 7-9 8 12-7 4-7 4 2 0 8 5-1 2 3 7 2 2 7 6 6 7-4-3 7 9 7-8 13 3 0 9-11 4 3 0 12 6 4-2 7 2 1 3-1 2 4 4 25-7 5 1 2 4 0 1 6-2-2-1 3 2 4-1 4-3 1 2 4-3 2-2 13 8 10 0 5-4 5 0 3 2 3 6 0 0 8 5 15 0 16-5 14 4 10 3-1 7-2-2-8 10 26 4 6-1 3 2 2 3-1 6 13 20 26 7 1 13 13 11 23-6-12 0 8 14 23 0 8 7 9-5 23 3 22-4 19-5 9 5 0 3 3-3 1 3 6 12-8-5-1 4-1 5 3-9 15-2 12 1 14 15 52 5 5 1 4-3-3-1 2 4 10 1 8 14 13-2 5 6 20 5 5 7-1 3 5 2-3 3 1 12 19 10 9 8 26-2 12 8 13-1 15-3 3 1 3 8 2 5 12 0-2-2-3 2-2 2-1-4-12 6-12-3-11 3-7 9 10-2-6-9-10 2-8 4-2-17-13-2-14 3-3 4 5 4-13 7-4 2 20 6 4 15 2-13-7 4-9-6-15 14-22 9-6 2 2 0 38 5 7 1 6 1-9-5-11 3-29 3-6 7-3 9 5-8 23 11-18 6-2 6 9 0 12 6 13 3-3 0-9 12-19 5-4 12-1 2 1-2 5 4-2 4 1 4 6 7 2 2 4 3-3-1 5 8 7 5 14 6-1 5-5 1-5-3-2-9 5 2-9 7-6 1 5 4 1 2-4 15-8 7-20 2 0 1 5 5 1 2 2-3 5-4 2 0 2 7 4-1 11-8 2-6 4 5 0-3 12 8 1 1 2-6 2 3 3 1 6 3 2 3 0 1-3 7 1-1-2 4-2 2 1-2 6-5 0-5 8-6 3-25 4-9 4-7 7-4-3-7 2-19 13-3 3 2 1 21-12 21 7 11-6 8 2-3 3 5 3 2-1 0-4 9-2 13 5 12 10 0 4 14-1 2 4 5-7 4 0 7-4 8-8 1-6 4-3 11-4 7 5-4 3 4 4 6-1 5 11 11 4 9-4-1-2-11 0 5-2 2-6-13 1-2-3 14-8 11 5 10 2 1 1-9-1-9-4-1 1 12 9-4 2 5 4 0 8 2 1 8-5 8 3 8-3 8 5 8-4 4-4 13-1 13 4 11-10 6 8 1 5-4 11-7 6 0 5 7-6-2-2 4-3 6 3 21-17 7-1-1-2-5-2 18-8-6 7 20-4-7 7 0 3 6-1 5-7 6 3 8-4 3 3-7 1-4 2-1 7 4-1-2-3 3-1 5 4 6-4-2 7 2 0-4 6 2 2-6 2 6 3 8 1-9 8 14-7-1 3-4 3 12 2 1 2-6 3 7 1 11-10 7-3 1-6 6-2 4 2 3-5 5 0-5 9 2 3-2 5-6 3 6 4 0 5 3 3-7 3-1 6 8-6 0 3-9 9-4 1-6-2 2 5-12 3-47 0-14-2-2-4-12 5-7 1-2-3-6 2-8 9-17-4-12 11-12 3-1-11 5-8-4 0-5-4-10 1-5-4-3 5-3-2 0-4-8 0-10-9-5 8 1-6-2-5-13 0-6-4-13 5 0 4-7 2-2 4-4-1 0 8-5 3-22-2-7 11 5-13-4-2-7 10-6 0-11 13 14-20 1-5-5-4-6 2-8-3-3 3-5 0-5 6-12 6-2 4 4 3-9 3-13 17 0-5 4-4 1-5 6-5-6 1-3-1-3-7-4 3-7-2-7 9-5 1-1 5-6 5-14 3 1-7 5-2-10-2-2 8-6 0-3 5-2 6 3 15 4 5-2 5 7 11 9 7 0-7-4-3 0 4-7-10 2-6-3-7 2-3 2-1 2 9 1 1 1-3-3-11-5-1-1-3 3-1 1-7 12 4 0 16 3 3 1-3 4 0 3 10 4-9 4-2 4 23 3-3 1-5 3 1 10 16 6-4 3 2 5-4-3-17-3 1 3 8-3 0-5-8-9 5-7-5 3-4 4 2 3-1-4-9 1-3 3-2 7 8 1-9-4-9 6-9 4-1 1-3-2-1 3-2 7 0 8 6 10-3 8 2 17-13-14 16-6 4 11-2 14-13 2 2-4 5-4-1 1 5 11-2-10 9-2 2 2 0 16-14 3 1-2 3 2 2 6-1 5 2 4-4 9-3-6 4 2 2 9-3 17-10-2-2-10 0 3-4-1-4-5-1-1-2 7-1 3 1 0 3 7 2 7 7 3-8 5 1 6 9 1 7-9 3-5 8-6 1 1 1 11-2 8-8 2 2 3-7 2 4 7-8-6 19 10-18 2 0-12 21-4 2-7 0-15 7 9-1 10-4 5 1 5-2 13-18 2-11 4-9 1 1-3 14 2 3-12 18-7 4-2 4 5-3 19-20 2-20 5-2 4 1-2 5-3 3-3 11-8 13-23 21 10-4 19-16 4-9 5-5 0 5-14 19-18 10-2 7 13-10 5 0-1 2-9 10-11 6-11 11-7 11 4 5 4-8 6-5 7-12 12-6 8-1 2-7 17-2 4-4-7-4 36-10 5-7 14-5-1-4 16 6 19 2 4 2 16 2 11-2 34 15 10-3 14-10 4-1 2 2-1 5 0-4-9 10-4 1-5 10-11-8-6 0-4 12-11 13 8 11 5 2 1-8 2-2 14 2 26-12 19-5 11 0 7-12 6-16 6-4 21-2 7 6 10 0 4 3 18 3 3 6-1-8-16-16-7-10 4-17 7 10 9-7-1-3-11 0-7-5 7-13 8-8 8-6 15-5 11 57 2 41-13 55 3 11-1 0-3 5 0 3-7 6-8 27-1 11 3 55 7 34 6 10 9 4 0 4 3 3-1 4 6 13 3 0 6-4 1-4-3-6 3-5 0 4 17 13 7-5-1-3 6-2-4-3 4-1-7-4-5 2-2-3 2-3-13-3-15 0 9-9 6 3 1-3 4-3 11 9 0-5 2 0 2 7 7 8-5-10 0-9 9-3-11-14 3 1 2-2-1-4 9-8 3-1 6 6 10-3 4 2 4-3 4 7-7 17 7-3 5-6 3 1-3-11-9-7-4-8-5-1 1-9 12-5-5 11 6 4 7-4 3-7 15-9 20 0 3 3 2-2 0-10-11 7-4-6 7-2-1-2-6-3-4 2-2-5-7 2-1 3-5-2-2 1 0 4-4-2-4 1 6-7 2-6 18-5 4-4 1 3-4 6-6 0 2 4 8 3 4-1-8-2 1-1 12-2 0 3 11 1 1 11-2 3 3 3 3-3-2-1 5-4 3 7 3-1 1-6 0-2-5 0-3-2 0-3 5 1 2-2-4-5-13-1 6-2-1-2-3-1 2-3 5-2 6 5 5-1 2 4 7 2 0 4-7 4 2 8-5 8-3 3-6-3-3 1 4 6-4-2-3 3-4-1 5 7-4 6-5-1 2 7-3 5 2 3-13 9-3 7-4 4 0 4 5 2 3 8 3 1 9-3 8 6-2 10-16 4-13 14-21 8-6 12-7-3 2 12 16 13 6 1 6-5-2 2 0 9 3-7 5-4 4 10 6 0-2 5 7 0 2 6 25 0-2-5 5-10 9-1 6 1-1 2 7 4 11-13 2-10 10-9 7-14-1-7 8 0 11-6 2 0 8 15 6-6 3 5 4 1 8 9 10 2 11 9 11 2 24 19 3 7 9 5 29 50 3 23 14 38 6 8 3 7 5 6 15 7 3 6 15 13 15 9 36 33 6 26 14 19 8 16 13 13 30 23 11 18 15 3 2-1-2-7 3 0 5 16 5 0 2 3 19 13 4 1 2-4 2 1 4 3 5 14 16 11 3-1-8-12-1-6 4 0-12-21 3-5 7 1 19 21 11 2-6-11-2-7 2-1 12 14 12 4 3 7 17 19 5 10 3 3 0-4 4 0 3 3 8 15 2 15 14 14 4 8-3 4 2 15 12 14-2 8 5 10-2 12-6 0 0 7 7 3 6-8 1 10-4 1-14 16-1 12-2 1-12-8-7 3-5-2-7-10-15-1-15-8-6-9-3 1 10 25-7-2-4 7-3 0-25-18 2 12-13 18 2 5 6 5-9 4-28 0-4 3 0 6 8 7 12 3-3 2 0 3 7 16 9 6 19 1 5 3 7 11 5 0 1-2 7 15 5 5 13 1 14 9 8 10 14 5 31 6 19 16 18 2 6 5 27 7 7-1 1-9 4-1 10 7 15-1 2 3-2 10 7 5 2-5-3-4 3-4-2-2 6-2 24 17-1-6 5-4 6 2-2 5 1 2 2 0 16-15 12-2 0 4-7 7 2-1 0 4-4 3 5 0 7-3 4 7 16-5 11-9 16-2 5-5 11-5 8 3 0-5 9 7 3 8 3-1-3-12 3-5 5-2 5 3 5 10-7 17 0 12 2 1 4-5-2-7 6 3 10 19-6 6 9 11-10-4 1 6 14 11 5-11 4 1 5-5 1 4-2 2 6 6 5-1 15 7 3 11-3 19 1 14-10 7-1 6 6 8-1 4 5 2 1 13 5-4 3-7 13-43 9-2 3 2 0 4-2 7 1 19-4 23 1 9 2 1 2-4 3-14 6-2 4 4 2 13 18 27 3 30-1 4-3-1-2 20-11-11-4 3-7-4-1 3-3 1-1 6-2 0-7-4-14-20-4-12-3-1 2 24 2 5 5-7 6 21 14 9 3 6-3 14-3 3-9 1 4 3 12 0 4 5 2 12-3 11 2 15 2 0 3-11-1-9 5 4 7 25-4 3 5 15 4 10 3-2-1-3 3 1 3 23 5 6 7 21 3-1 2-5-5-15-9-18 0-9-8-12-2-27-8-9-2-7 7 5 3-3 3-24-1-16 3-11 3-3 3 8 3 4 3-1 0-21 2-2 8 14-2 23-4-3-3 2-5-10-5 0 4 16 3 1 0-3 4 5-5 8 4 5 4-4 2 9 3-2-4-16 6 2 2-2 0-17 4-1 12 19 4 17 4 3 0-2-4-12 3-2-7-24-9-14 5-5 10-1 1-4 5-5-1-1-6 0-8-7-8-17-1-22-6-23 0-4 3-1 2 7 2-1 9-20-6-8-3-15-8-11-8-20 2-11 11-19 22-6 6-9-7-6-5 2-1-7-6-4 8-21 3-2 2 4 5 1 4 4-3 3-8-1 1 3 5 2-8 2-2 3 4 6 11-12 9-2 6 3 5 5 5 0 22-14 3 2-4 7 10-1 6 2-1-3 4-2 13 7 2-7-2-16 3-3 9 1-3 6 3 6 5-16 9 12 2 12 4-5 5-1-9-11 0-4 8-12-3-6 3-4 8 1 10-7 5 1 2 6 2 1 7-7 5 2 3-6 7 5 6-9 1 6 6 2 5-14-4-15 7-8 2-6 5-3-7-1-6 5-6-8-5-1-9 3-4 6-41 9 10 2-9 0-3 4 2 1 1 6-2 2-3-5-5-1 2 10 7 6 0 4-7 5-2 4 1 9-2 1-3-2-2-12-6-1 1-7-3-8-4 9-8-5-10 3 0 4-10 7-5 7-2-2-8 1 0-9-2-3-14-4-2-7-17 1-5-5-9 15 2 7 6 3 2 7 7 7 0 4-9-5-9-2-8 5-7-3 3-3-13-3-23 8-2-6 1-4 5-1 1 1-3 4 3 1 5-14-1-7-7 11-3-2 8-17 1-8-2-3-14 9-9-1-4 4-4-6-1-4 8-6 2-8 15-9 23-32 7-7 6-4 39 2 4 3 12-4 12 0 5-2 11 2 13-8 6-1 15-6 10-2 10 2 10-6 22-5 9-10 16 14 15 6 19 41-2 6-5 3-1 5 5 28 7 5-2 7-1 3-5-6-2 0-10 7-2 8 14 1 3 2-3 8 1 5 20 26 4-4-6-8 4 1 4-3 3 4 6-9 3 6-1 8-10 6 0 5 4 2 7-7 2 4 12 2 2 4-9 20 5 1 0 13 6 4-1 6 2 2 10 1 4-4 7 7 6 3 14-4 8 7 8 1 8-9 7 4 5 0 5-15 10-7 5 14-5 7 0 15 3 1 5 9 8 2 4 10 5 2 6-1 2 10 11 17 25 11 8 8 2 7 5-1 2 9 1-2 0-10 8-6 4 6 5 1 4-9 4 2 2 8 5 2 3 8 2-4 3 1 5 8 4-1 8 5 5-3 4 2 2-1-4-4 1-5 5 4 4-2 6 2 2-3 0-7 2-1 4 5 8-6-1 8 12 1 6-4-2-8 2-5 5 8 6-6 3 2 3-7 5 5 4-4 0 12 16-11 20 3 7 7 4-1 5 4 4-3 9 6 2-1 0-4 2-1 7 3 4 6 6-3 6 3 0 3 6-2 4 6 6 3 5 10 3-2 3 2 4-3 5 3 6 0 4 6 4-13 14 1 5-13 7 7 19-1 1-4-7-13-4 0-3-2-15-20 1-25 8 1 5-6 4 12 21 28 12 38 4-2 5 5 4 12 11 3 5 8 7 1 8 12 12-3 7-9 5-3 5 10 2-9 12-3-6-8-8-1 9-14 0-3-9-30-4 9-6 2-9-14-18-20-3 11-4-4-2 3-4 0-10 10-3-7-6 13 1 14-4 0-7-11-3-12-14-17-3-14-11-19 5 3 3-9 2-2 2 1 2 6-2 9 2 8 4-2 4-7 1-9-18-17 4 0 1-2-8-10-9-16 0-5 7 0 9 12-2-7 5 3 2-3-6-12 1-2 7 11 10 5 8 13 5-7 6 3 1-3-4-4 2-3 15 6 1-10 13 5-2-7-10-6 0-5-8-12 3-10 4 4 6-3 12 4 3 5 2 11 8 9 2-4-1-3-4 0-4-3 5-9 11 0 14 9 0 5 11 12-4 0 0 3 12 7 2 3-1 9-5-2-2 9 12 5 20-9 5 8-4 3-1 6 5 6-1-7 4-8 9-11 7-3-6 7-2 15-3 6-10 11 0 6-4 2 0 3-9 4-1 10 3 2 6 1 3-10 4-2 2 0 2 6 4 1 6-3-3-4 1-5-6 1 5-11 17-14 23-11 6-8 4-2-16 34 5 7-18 68 2 16-3 9 1 4 3-5-1 13-1 4-5-1-4-15-3 1 0 18-2 6-9 8 2 1-3 7 0 8 7-4 2 3-1 4 3 4 7 1 4 4 5-4 3-6 2 1 0 4 2 2-4 5-2 11-8 10-3 17 10-4 2 10 7-4 8-13 2 3 1-1 13-18 4-1 3 9 4-3 3-9 4 3 2 4-2 7-23 30-2 6 12-7 3-6 2-1-2 5 4 1 9-4 3 4 0 14 3-3 1-11 5 9 0 12-4 9 2 3 5 3 1 4-2 11-1 3-3-3-2 6-16 0-3-5 3-4-14 6-13 3-4-14-3 0 6-14-3-1-8 13 2 9-9 4-3-2 4-5-3-1-6 2-4-2-1-4 1-9-1-5-6 0-4-5-5 7 4 15 9 5 4 11 8 6 5 16 21 16 6 18 0 9-3 11 2-3 5-10 7-3 3-4-2-11-2-3-1 12-6 1-3-12-10-19-8-7-8-17 6-5 4-1 8 6 5-3 5 1 3 8 14-2 6 2 5-6 4-1 2 5 6 3 4-3 5-14-1-3-6-5 0-5-4-11 2-8-2-8 7-13 1-11 7-4 0-3-14-12-3-23-4-2 2-5 6-7-1-10-8-11-2-8-8-4-3-6-6-3-4-6 3-10 11-9 1-18-4-3 14-26-1-9-4-1 21-5 1 2-5 9 15-12 5 8 9-1 6 6 5-1 5-5 4-11 11-12 7-5 11-14 10-6 2-4-2-17 6-8 1-5 14-12 16-7 11-10 5-2 2-11 7-2 5-5-16 6-6-3-8 3 3-12 2-15-2-3 1-3 3-1 1-9 5-9-6-12 0-14-2-2-6 1 0-2-9 3-2-3 3-7-6 3 4-9 5-7-3-1-8 9 3 0-4 8 2 3-11 18 0 6 2 2-3 3 4 3 7-10 2-1-2 7 10-10-1 5-5 4-16 22-15 1-10 8-5-4-3 4-5-8-6 1 7-30-3-3 2-7-3-7 2-3 4 1 5 5 0 3 2-1 7-18 14-6 2-3-3-5 1-5 13-12-10 7-10 1-5-6 3-17-2-4 3-6-4-5 3-5 19-11 8 0 4 5 3-1 8-14 10-7 6 0-11 19-10 10-6 14 6-4-6 9 2 2 4-1-3 8 1 4 18-23-2-1-1 3 0-2 5-6 7-5 4-8 6-4-2-2-7 5-9-1 10-28-2 1-3-7-4-3-10 2-9 9 0-3-5 2 0 8-4 4-17 0-14-4-16-27-3-14-2-2-2 4 0-2-1-11-11 6 3 10-1 5-4 4-6 1-6-4-2-4-3 1 1-3-2-2-8 1-4-5-18-9-13-13-6-10-7 0-3 10-3-6 4-5-2-3-3 1-2 5-5-3-3 1-8-14-9-4 3-4 4 4 2-3-3-5 3-3-2-9-4-4-4 2-3-1-19-36-3-24 2-23 8-15 8-1 1-16 8-19 3 9 4-3 1-7 4-3 5 6 15 8 0-2 0-3-12-5-7-8 0-8 8-8 10-7-6 1-17 11-5 7-11-9-6-16-12-12-1-8 7-23 3-25 4-2 5-9-2-6-1 7-3 1-7-10 1-3 7-6 4 5 2-3-6-8 2-15-3 2-2-5 4-5 10 0 7-19 6-6 10 0 5 3 6 12 12 13 9-1 1-6-5-8 9 0-1-3 3-1-5-4-3-7 6-12 7-6-7 2-2 3-9-2-4-3-9-1-3-6-6-3 5-9-3-3 5-4 8-2 5-9 3 0 9-10 15-1 0-11 4-12 16-4 17 4 9-8-2-2-8 8-4-3-20-2-5 3-5-3-1-4 2-3-2-2 3-6 0-4 46-12 4 3 1 7 6 4-2 6-6 2 4 4-1 6-6 1-7 7 4 17 7-18 3 8 2-5 5 3-3 9-1 20 14-28 2 0 1 6 3 1 4-6 8 8 3-1 6-5 4-1 3 3 0 14-7 11 13 16 16 10 4 7 11 7 5 19 9 3 3 4-1 7 4 5 1 16 6 14-1 19 2 6-3 26 2 10 3 5-6 3-9-7 1 4 8 10 9 1 10 8 2 8-4 3 3 0 3 3-4 5 3-1-1 2 4-2 15 4 1 3 7 5 0 7-2 0 3 6 3-12 6 6 2 4-4 2-3-2-1 5 6 11-3 0-4 4 13 4-1 8 7 3 0 6 4 0-2 4 4 2-2 4 1 5-7 5 7 0 1 3-2 1 4 6 3-10 4-1-4-8 2-5 5 1 2 4 2-4 3 0 3 8-3 3 4 23 3-7 11 15-2 4-12 3-8-1-14 5-10-11-8-3-6-15 0 4-5 1 8 5-1 4-1 1-3-1-5 3-6 1 4 2 3 5-3 2-3 9-8 5 4 0 4 7 2-6 10-6 16 1 9 7 4 6-6 7-4 1 0 4-10 14-4 2 3 3-2 4-12 10-9 4-1 11-2 0-4-6-3 8-13 12 0 1 25-2-7 1-8 7-9-3-5 4 7 2 4-2 8 3 5-6 10-4 2 2 5 0 1-5 2 3-2 6 3 2 0-2 6 0 7 7 6 2-13-2-3-2 5 9 10 7-1 3 13 5 14 9-1-6 7-7-2-1 7-2 5-7-2-6 7-7 0-4 5-2 9 3 2-2 3 5 6-4 1 5 5-2 0 3-9 3-10 15-14 5-2 2 1 3 4-3 12-1 3-5 9-5 7 11 8-4 2 3 6-5 2 10 10-1 0-6 2-4 5-1 18 9 6 7 0 3 4-3-3 5-10-2-6 5-4-2 1-2-2-2-6 1 6 6 3 1-3 3-3 0-9 10 1 24-10 3 3-5-5 2-1-2 3-8-12 9-1-3 6-7 3-11-17 17-5-1-16-13 5 7 11 9 6 2 5 7 7 4 23 23 8 4 1 6-2 5 0 7 8 4 3 9-2 0 2 4-3 3 7 1 9 6-4 6 4 0 1 2-9 2-4 8 3 1 9-8-2 8 2 1 0 3-3 1-2-2-1 9 5 9-2 13-3 4 6 7-3 5 5 8-2 10-7 8 0 3 25 13-12 10 11-4 2 3 0 6 5 13 4 4 9-8-5-11 12-16 1-10-2-2 8-7-1-4 3 0 3-15-7 0-4-8-1-7 3-6 0-4 4-4 3-9 4 8 0 12 4-5-2-14 1-13-2-5 2-6-2-4-2 1-4-26 2-16 18-32 3-7 0-7 4-8 10-7 13 1 8 6 1 7 9 13 10 12 42 29 22 25 8 17 4 17 0 14 8 20 4 6 0 6 5 8 2 16-2 17-6 13-8-7-9-2-1 3-3-1-5-31-1 7-7 11-6 5-1 3 9 14 6 18 0 5-4 7 1 7-3 4 3 5-1 7 12 35 4 8 8 8 0 6 4 8 7 8 11 5 13 17 10 8 6 10 17 13 6 22 4-3 3 1 0 6-10 12 1 17 5-4 3-10 3-1 4 1 6 16 1-29 3 0 1-3 4 1 3 11 2-9 0-10 6 3 3-3-5-6 1-4-7-4-3-6 4-1 7 6 0-10 5-9 9-4 12 10 2-2 0-9 4 14 5-5 1-3-5-15 5-3-4-21 1-12-3-2-6-15 10-37 6-12 5-5 3-11-2-13 3 0 0 5 3 2 12-18-3-13 3-4-4-14 6-3 1-5-4-1-1-3 1-12-4-6 3-3 5-15 0-3-4-5 6-5-6-1-1-3-1-16-5-16 3-10 0-14 4-5 4 3 3-1 4-6-9-5 12 0 5 2-2 5 14 3-1-5-3-1 1-4 10 2 13-5 5 3 10 0 1-6-6-11-8-1-6 4-17-5-2-4 2-2 10 0-1-2 4-3-6-3 0-3 4 0 0-2-12-3 1-4 3-1 14 3 9 0-2-7-7 0-3-2-1-4-4-1 2-3 10 1-1-3 2-3 8 4 4-2 7 3 4-7-10 1-4-4-3 3-5-10-12 3-2-2-1-3-6-2 4-5-4-1-6 7-3-1 1-6 6-3 3-3-3-1-11 3-2 2 1 7-6 1-4-3 6-6 1-3-11-1-4-3 0-2-9-10-3-11 8 3 4-3-10-5-2-3 2-1-7-9 10-4-4-6 6 1-5-5-3 1-3 6-5-4 0-9-2-5 4-6-1-3 1-2 6 0-15-17 1-7 5-2-1-5-1-7-4-1-2-4 5-5 3 0 0 7 1-1 4-8-5-7-16 1 1-6 18 0 13 9 10 2 1-6 11-5 1-3-4-4 2-3 8 4 5-4 27-7 5 6 3-2 6 2 13 11 18 3 5 4 21 2 3-3 8 2 6-8 19 2 8-4 17-1 2-2-3-2 8-1 2 2 0 3 14 3 12-1-10 7-5-4-13 1 3 3-4 2 0 2 8 3-1 2-13 6 11-1 14 12-3 3-59-2-2 5 8-1 75 10 5 5-2 2-11-2 1 1 8 7 9 4 6 7-8 4 3 5-4 3 3 3 18-6-3-4 4-3 19-2 10 2 13 7 7-3 5 2 11 21-7 0-2 1-6 9-4 17-8 2-1 11-11 7-11 14 17-12 3 2 6-3 11 5 4 9 3-8 6-4 4 1 16 17 0 8 5 22-5 5-1 5-8 8-10 18-14-2 3 6-1 7-7 6-1 5-5 1-10-15-16-3 10 9-2 7-18 0-14-8-3 0 0 7 4 0 4 4 5 1-4 5-7 1 0 3 2 5 11-2 4 5 9 4 3 4-2 4-10 3 7 6 6 2 7-6 3 10-3 16 4 6 12 2 4-6 2-16 4-1 3 19-8 6 5 6-3 4-1 13 11 21 13 8 3 6 6 3 6 0 1 2-2 2 3 3 12 6 7 9 19 10 27 32-2 21 5 41-1 13 2 7-1 8-4 2 3 13-2 2-10-1-1 7-4 3-11-4-10 8-4 12 3 4-5 12 2 6-5 13 5 14-19 2 0 7-6 5 0 6-5 8-1 12-3 3-19 2-5 5-8 1 1 14-16 26-5 5-3 7-12 0-5 4-3-1 2-4-10-9 2 0-1-4 0-1 3 1 6 10 2 0 0-3-14-15-5-11-16-1-8-10-3 3-2-1-1-6-4-3-2-14 4-4 2 0 6 13 1-9-4-6-5-1-2-5 3-17-6-14 1 13-8 10 2 1-5 9 2 7-3 2-12-1-4-3-1-4 2-5-3-4-10 0-3-4 17-4 0-1-17-8-1-7 1-1-2-3-8 0-9-7 15 1 4-3-41-5-9-6-3 2 4 2-3 2 9 3-3 5 3 1 10-6 9 5-31 8-16 14 6 2-4 7-2-1 2 4 8 5 5-6 8-1 2-4 2-8-9-1 2-3 5 2 3-1 0-6 9-4 5 5 10-4 0 4 2 4-13 3 12 3 8 5 4 5-14-4-3 3 5 4 9-1 10 6 11 0-9 14 2 1 6 1 6 5 3-5 11 1 1 17-3 4 35 31 8 24 8 3 4 9 8 8-1 6-12 9 4-12-16 4-4-6-13-4-3-9-6-3-8 6-1 2 2 3-4 1-4-2-6-15-3-3-6-1 1-3-4-1-6 16 27 25 3 8-2 2-7 1-13-8-16 0-10-8-9 5-10-6-5-9-2 1 2 7-3 7-6 0-3-3-4-16-3-2-5-24-12-18-4-1-23 17-3 4-6 1-5-2-20 6-7-4-7 2-6-7-3 10-13-6-7-1 3 4-3 7-11-4-4 3 16 16-3 3-11-4-2 2 21 27 28 3 36 14 6 0 4 6-8 17 2 13-7 10-11 5 0 10-1 2-6 2-4 5-7 3 1 4-5 16 5 7 0 8-5 18-10 4-12 24-14 8 2 3-3 3 0 5-6 2-3 5 2 6 4 3 0 4-7 3-5 7-14 10-52 6-13-4-16-10-12-17-14-13-9-5-11-2-6-6-11-3 23-3 10 3 6-2-3-2-28-4-11-5-11 2-14-5-5-11-15-7-3-5-7-6-4-1-2 1 0 3-3 0-4-9-15-9-6 3-19-3-3 2 22 11 4 7 1 4-4 4-6-1-7-7-13-5-9 2-7 7-7 0-13-4 6-4 13-3-1-4-15 6-60-4-6-2-6 2-13-6-16 8 36 21 9 7 2-2-13-19 2-4 3-2 11 1 6 4 34 2 21 8 20 2 13 5 11 9 11 4 13 17 14 8 4 14 5 9 21 12 7 14 9 10 10-5 5 5 73 1 4 2 12-6 19 2 1-3-2-1 4-3 4-1 14 6 14-4 32 4 0 8 8 4 5 8-4 10 3 10-11 14 4 6-3 7-5 2-5 14-4 16 2 11-6 3-6 11-3-1 0-7-2 0-2 3-1 5 4 18-5 15-20 15-4 42-12 19 0 5 8 9-6 2-6 11-10 1-5 7-19 17-7 1 1 5-11 5-3 9-12-3-4 2-1-4-3-1-6 5-4-1 0-5-15-7-14-23-2 6 6 6 17 31 7 2-2 1-10 0 2-3-7-1-5-7-5-2 4 5 0 6-14-16-6 5-11-12-2 1 1 12 10 15-3 1-17-24-4-3-3 1 3 10-14-17 2-5 6-2 0-2-3-18-4-5-1 11-8 0 7 6 0 8-8-5-6 0-15 10 9 6 3-2-1-4 9 1 2 3-3 2 1 6 9 9 0 1-6 2 1 3 8 3 2 3 0 11-14 2-3-2 4-5 0-3-5-5-3 1 1 4-6 0-1 4-9-12-5-1-5 2 20 17-4 2 4 7 14 15 0 8-14 1 6 6-3 8 1 3-4 2-3 9 3 6-11 6-3-3 6-3-8-3-2 2 3 1-5 4-10 1-5-3 3-4-9-2 6-2-17-7 1 5-6 5 6 2 4-5 3 1 4 8-1 8-4-2-6 2-8 7-17 2-7-1-18-13-9 2-8-6-8-1-2-2 2-3 6 2-2-3-17-7-8 3-8-1-1-2 2-3-5-8-4 8-15 1-5-2-5-5 10-5 0-2-11-2 0 7-5 5 1 4-2 1-8-1-16-6-7 1-14-11-25-6 0-6-4-3-13 0-4-8-11 2-10-9-29-10-18-19 1-11-2-2-6 1-7-8-1 1 10 12 1 11 6 9 6 4 0 2-5 2 6 3-5 2-17 0-1 8 7 0 6 17 12 7 10 2 7 5 3 1-5-7 8 3 9-3 0-2-9 0-5-4-10-14 2-1-3-5 5-4 19 14 7 2 6 6 8 1 10 7 15 1 16 11 7-9 4-1 6 6 3 11 11 1 5-2 5 4 8 3 3 3-7 2-3 6 4 5-11 5-3-1 0-5-2 0-5 13-15 8-1 2 9 6 1-5 10-2 1-5 3 0 5 7 3 1 1-16 3-3 6 0 4-6 5-1 7-8 17-8 13 8 4 5 3 15 6 1 15 10 2 4-2 3 2 3 7-4 15 1 10 9 6-5 6 3 3 5 15 7-4 2-15-6 3 5 14 6 11 0 2 2 1 4-7 4 2 6 5 4-2 4 3 8 0 9-3 0 6 4-2 7 5 10-3 2 6 4-2 7-4-2-1 2-2 5 4 0-1 2-6 1 4 6-6 2 0 5-4 2-22-1-6 7-10 6-2 8-9 8-11 3 7 4-4 3-28-3-8-4-10 1-32-10 0 7 6 6-1 4-7 0-7-5-11-3-13 5 1 7 10 13 15 9 0 2-6-2-1 2 1 1 8 3 25 1 8 3 1 4-1 10-5 7 1 2-4 2-12-3-9 1-1-4 5-4-5-7-3 4-7 0 4 5-2 3-8-1 2 4-11 2-5-3 1-7-2-3-4 6-11-10 1 5 4 4 0 5 4 6-2 4 1 5 6-5-1 5-4 3 2 8-9-5-10 0-1 5 1 12 4 4-15 6 9 1 13 5 3 7-1 5-3 3 4 4 3 9 11 11-9-5-4 3-3-11-8-5-1-8-5-6-4 2-9-7-5 2-3-3-21-4-13-5 8 5 11 3 10 8 7 2 1 4 11 3 5 8-2 1-2 8-6-1-3-5-5 2-6-1-2 1 5 3-2 3-9-1-5 4-1 7 5 3 11-3 6 3-8 11-7-3 0 9-5 1-2-3-3 1 2 5-2 9-4-1-4-9-5-4-5-1 4 8-13-3 22 17 0 1-18 1 8 6 4 6-6 0-18-9-13-3 14 14-10 1-3 6 12 1 4 5 13 3-10 1 6 7 11-2 4 1-2 12-4-4-7 0-9-4-2 2 5 8 12-1-14 10-8 2-18 16-10 14-6-4-6 15-10 12 6 10-4 2 5 3 6-1 6 10-4 8-10 4-18-6 9 11 4 12-3 2 1 4-9 9 6-1-2 7 1 6 6-1 2 3-4 4-8 1-4 3-12 38-12 10-7 22 2 8-11 18-3 24-5 4-14-5-5 3 11 6-3 4-11-2-4 1 13 6 8 19-3 13-8 16 4 16-5 11 2 13-8 9 2 8-5 2 2 4-4 10 2 2-1 4 4 31-4 17 2 13-3 2 2 12 5 8-2 1-2 8 5 6 0 8 3 5-1 3 2 13-2 6 2 2 7-4-8 7 1 4-6 3-2 25 2 5-2 17-6 3-15-1-4 8 4-2 19 0 0 10 10 3 4 5 1 8-1 7-5 10-1 10 11-12 5 1 15 14 6 22 5 3 4-2 8-6-1-3 4-8 8-3-3 4-1 12 4 12-7 8-5 18 3 12-2 9 2 11-6 13 1 10-4 27 16-42-3-44 10-22 0-9 2-3-4-10 4 2 32 2 7-5 6 2 6-5 20 6 9-2 2 12 7 3 10-13 14-2 6 5 4 17 2 37 10 21 2 12 7 13 6 20 3 7 7 5 0 6 4 13 3 3 1 18 8 31-4 6 2 1 2092 0 0-24-6-27-13-35-11-43-25-53-4-20-6-7-12-25-18-27-5-4-5-7 1-2-3 0-21-27-5-14-28-28-9-7-16-18-5-2-7-8-18-11-10 0-10-9-13-1 5-5-5-5-9-2-11-7-12 1-11-5-24-2-11-4-1-9-9-4-6 2-3-5-9-4-8-1-9-10-15-10-2 3 3 4 15 9-3 3-3 0-11-6-5-7-9 4-5-6 0-6-2-2 10-11-4-5-9-5-1-7 4 2 1-6-13-20-1-9-4 0-1-2 1-3 4 0 9 8 3 0-3-5 1-4 9-4 2 10 5-4-1-8 4-10-7 5-1-1 3-7-3-8 2-5 6 2-5-12 2-1 4 3 5-5-1-3-5-6 7-4-5-10 13-18 5-2 9-9-10-1 11-7 0-6-5-3 12-12-6-1-1 4-4-1-4-4-9 10-4-3 1-7 5-2-7-7 13-19-3-17-7-2-4-4-3-5 5-5-4-1 8-1 6 4 7-3 3-4 12 7 5 5 1 6 4 3 16-2-15-2-4-4-6-13-10 0 4-8-8-4 0-4 6 2 2-1 2-11 12-4 2-3-15-20-8-2 8-5-5-1 3-7 5-3-5-1 10-7-11-3 7-4 4-8-13 10-3-1-1-4-3 0-3 1-1 5-15 3-5-2-5 2 4-8-4-4 4-5 2-1 4 1 4-4 7-1-1-1-9-1-8-5-5-5 5-1 5-4-14-8 1-5-6 7-2-12-6-4-1-4-11-2-4-4-1-10 11-17 1-11 15-4-7-3-9 1-7 6-7 2-12-4-10-10 16-32-3-3-12 6 20-25-5 2-30 31 1-10-3-1-9 4 7-10-4-1-12 11-15 8-2-18 2-2 2-11 15-37 6-3-4-23 1-6 5-4 0-4-8-4 1-9-19-38 1-2 2 0 8 4 1-2-2-6 8-2 5-7-16-5 1-8 3-2 5 2 10-1-4-4-5-2-10 2 0-3 5-3-15 1-15-16-1 3-14 3-6-3-6-13-16-22-1-8-5-11-7-7-13-32-2-15-6-14 3-4-1-9 5-12 8-6 11-18 9-5 1-10 10-10 3-12 7-1 5 6 22-5 4 3 6-3 4 2 6-8 7 3 16-2 7 2 4 0 6 4 10-3 8 3 35 0 9 7 3-4 5 2 6-5 5 3 10 2 18-3 9 5-10 10-3 9-4 2-5 11 6-2 20-27 4-13 15-11 20 1 4 11 3-9 9-4 14 3 14 8 6 5 11 3 12-1-24-10-4-5 1-9 30-12 3-8 4-3 1-10 5-5 7 0 5-8 7-7 5-25 18-12 17 15 8-2 7 4 3-4 3 0 10 6 12-1 6 11 15 5 4 5 11 0 9 3-3 6 18-3-7-4 8-7 7 3 6 0 2 3-1 10 4-2 4 2-1 3 4 3 3 11-6 7 4 11-5 18 4-1 5-14 3 7 9 5-10-16-2-6 1-6 29 2 13-4 5 2 5 7 7 4-6 5 3 2-3 1 2 7 4 1 3-6 8-1 14 11 0 9-2 10-17 4-3 5 1 8 5-10 15-3 9-8-1-16-6-5 0-2 33-1 13 5 3 2-2 1 4 1 3 6-6 1-1 5-5 4-11 5-5 4 2 2 5-4 3 5 0 3 6 1-1 4-9 12 17-3 11-6 5 0-9 14-12 4 4 1-2 3 17-3-2 13 16 0 2 13 2-5 2-1 4 5 2 9 5-6-6-7 2-6 2 0 20 16-2-5 15-10 0 4 7 4 0-5 7 1 7-5 12 1 3 7 9-5 8 2 3-1-4-3 1-4 13 2 0 6 2 0 6-4 9 1-7-5 4-2-1-4 4-1 5 5 5-1-5-5 0-3 4 0-5-5 10 1-1-8 10 2 8-7 2 3 4-1 1 2-2 6 1 4 4 1 2-3 1 5 6 6 2 8 4 5-5 5 0 2 11-3 2 5 7-3 11 5 3-13-5 6-3 1 9-24 3-2 4 7 5 1 3-4-2-7-8-7-7-24 4-8 6-1 22 19 5 9 6-2 3 11 6 8 2 6-4 8-11 11-3 13-5 9 7 6 2 8 4 1 4 6-13 17 14 9 1 9 6 1 5 7 1 14 7 1 12 10 7 1-1 11 6-2 7 23-7 6 0 5-7-2-6 2 2 9 10 2-3 6-10 0-49 16 5 3-1 2-25 14-11-2-41 5-3 4 13-3 8 2 35-2 11-4 8-8 8-1 9-6 9 2 14-3 9-8 21-12 3 2 3 8-4 3 7 2 20-1-1 8 4 11 8 1-5 18 6-1 3 2 8-2 3 5-1 13-7 10-3 17 1 6 7-2 1 3 10 6 2 3 0 7 4-1 1 4-9 10 2 6 4 1 11-5 3-8 5-3 6-10 9-1 5 7 4-8 6 0 3 4 0 7 5 2 2 7-4 5-10-3 4 9-2 3-4 0-3-5-3 1-4 17 5 9 4 3 2-1 1-8 6 4 5-5 6 4-3 12 1 7-13-7 24 35-1 6-7-1 4 12 0 8-7 7-6-1-10-11 2-8-3-7-2 0 1 3-2 0-3-3-1-6-4-3-4 0 1 4-4 0-15-13-1 2 7 13-1 7 5-2 5 1 5 5 2 9 7 11-4 0-8-6-4 1 6 8-6 7-8 4-2 6-6 6-9 2-3 6 9-5 6 2 8-4 4 3 9-14 4 11 5 8 4-9 8-1 1 5-4 12 9 6 5-1 0-27 5-2-2-9 1-6 10-13 4-11 0-10 10-13 13-6 0 931zM3050 2218l-3 10-4 3 1 6-5 12-10-1-3-7-9 5-3-1-4-7-4-16-1-15 5-14-2-2-10 23-3 12-11 21-1-11-10-13-5 3-1-2-5-15-1-12-5 4-4 0 1-15-3-5-3 1 0 14-5-1-4 4 3 8-4 7-3 0 1-6-1-6-3 8-5-3-9 9-6-6-1 3 6 14 7 2-5 28-5 3-11-2-6 2-26-22-9-18-6 2-3-7-5 2-4 17 4 2 8 10 8 5 3 27 3-4 3-14 3 2 1 8 0 13-5 12-2 19-5 8-12 7-2 14 2 6 2-3 3-8 11-11 8-16 6-6 5-12 10 0 7-4 6 1 9-14 6 0 9-4 4 4 13 3 7 15-10 13-6-3-4 3-1 7 5-2 5 11-6 10-4-9-4-1-3 3 1 8 9 11 7-12 8-4 4 10 6 7-2 16-9 16 3 6-1 5-12 5-7-9-10 10-12 2-7-4 0 8-12 10-9-1-8-9-1 2 4 9-2 3-9 1-12 5-4-1-10-11-14 1-3 3 0 5-5 1-11-12-5 2-12-7-6-1-7-7-11 0-9-9-1-13-4 2 2 7-13-10-9 14-5 2-41-15-10-15 5-1 7-7 6 4 3-3-1-3 12-5 0-9-12-6-3 2 4 2 2 5-13-6-3-3-15-5-5-12-26-10-9 5-6-5-11 1-14-12 3-10 12-10-1-10 3-15-2-5-6-6-3-11-5-5-15 11-4 14-17 0-4 7 1 21-2 5-2 2-5 0-2 10-6-4-6 5-18 21-13 5-33 1-6 2-23-3-6-6-17-3-3 2 1 7-4 6-23 13-5 1-9 7-7 2-27 0-25 7-13-2-9-3-7 1-19-6-15 8-3-9-9-4-3-1-6 5-8-1-20 3-4-5 4-2 14 0-1-4-13-2-8 3-19-7-5 0 2 5 13 6-6 6-8-3-12-9-58-11-3-3-9 2-17-6-6 6-8 0-11-6-28-5-3-6 5-5 14 9 3-1 0-4-5-10-13-15-3-14 3-12-8-29 2-4 3-1-1-9 2-6 12-9 4-14-5-2 2-2 6 1-5-12 2-9 3-1-3-7 3-6 12 9-1-4-23-18-2-7-15-3-7-10-10-5-37-5-4-8-4-2-11 5-6-1-54-34-3-10-6-4-16-21-6-5-4-13 8-4 0-11 2 0 1-5-11-7 2 7-2 1-3-9-6-7 0-3 8-3 1-5-5-9-8-8-1-7-5-8 6-44-1-10 11-9 15-5 20-1 34 6 38 1 30 5 65 13 20 2 23 8 8 11 27 13 13 0 31 22 3-4 26 21 3-1-4-5 6-3 8 6 5 0-3-4 2-2 15 3 3-1-9-5-2-4 4-1 20 17 8 0 8 5 7-2 6 4 6-1 2-1-1-3-6-1-1-4 8-2-1-5-3-3-18-3-9-8-5-11 0-15-2-6-7-3-4-6-5 2-1-7-8 3-9-15-9-3-3 5-10-14-2-7-6-1 1-8-11-3-7-11-7 7-7-14-17-12-17 6-10-8-14 5-27-6-14 1-13-7-18-4-6 3-10-10-23-3-9-7 0-5 3 1-3-6-24-8-9 2-22-7-15-11-8 1-1-6-10-2-3 3-3-3-5-9 0-6 4-6-1-9-5-7-13-27-3-11-1-23 6-9 52-14 23 6 30-2 12 6 8-3-1-1 4-4 37 1 4-2 12 2 1 2-8 1 3 2 6-1 20 6 3-3-11-6-8-9-9-5 0-2 3-2 9 4 25-6-2 5 10 1 1 6 8 8 8-3 8 2 13-5-2-4-16 4-9-2-7-7 9-4-8-7-15-4-6 2-22-1-25-5-8 3-6-3-8 3-7-2-7-5-13 2-6-2-8 1-1-2 7-11 0-2-6-2 3-2 0-3-4-7 0 3-7 2-1 4 7 6-1 4-8 8-10-7 1-4-8 4-5-5-18-6-4-5-1-10 4-7 6-5 11-4 14 4 8 7 2-1-3-6 10 4 3-2-2-3-5-3-5-10-4 2 0-5 3-3 5 2 13-1-1-2-23-7-10 4-2 4-2 2-11-4-5 1 5-8-1-8-7-7-5 3-2-4-9-4-2 0-1 2-5 4 0 7-3 2-6-14 1-9 7-23 14-24 17-15 12-6 6-1 5-4 4-9 13-8 9 3 23 0 3-4 4-13 0-7-15-8-5-9 2-12 6-10 6-5 25-10 6-7 25-5 7-6 18-7 23-18 10 2 8-2 15 1 20-8 5-4 6 2 54-9 13 2 12-3 7-5 6 2 8-4 15 0 14-6 10-1 8 12 8 5 5 31-1 16-15 28-4 14-5 9 1 15-2 3-4 1-13-3-5 4-4 1-4 13 0 2 4-1 1 2-12 3-7 6-9 0 1 6-1 4 3-1 8 7 5-6 15-5 17-1-2 3 2 3 4 1 23-7-6 5-15 9 5 1 4-4 11-3 4-3 5-9-1-5-9-5 1-4 22-23 18-13 13-2 9 6 2 5 15 10 6 13 5 5 13 4 8 9 13 18 8 6 0 10 13 10-2 11-12 21-16 8 2 5-11 9-26 9-2 4 4 7 13-5-3 8-5 3-2 7-7 8 1 5 11-17 4 1 15-8-1-1-5 1-4-2-1-6 2-2 12-4 9-9 4-1 5 4-3 4-11 4 5 3-9 9 1 2 6-5 3 2 1 7 5 3 3 12 3-27 10-7-1-4 3-2 12 3-1-11 12-9 6 8 7 1-2 4-8 3-1 4 13 19 2-1-9-13-2-6 5-3 4 0 5-6 7 9 6 22 6-3 10 10 2-1-1-4-23-31 5-1 6 4 9 18 5 1 2-2-9-36-2-3-8 1-3-7 8-1 1-8 9 4 10 14 2-2-1-5 3-3 3 1-1-3-7-3-7-8-3-2-11 3 0-2 8-5-2-11-17-10-6-29 0-4 5-4 38 14 9 8 1 11 6-2 8 7-2 3-6 0-2 2 17 30-2 4 14 0 3 6-4 3 5 10 6 5-1 3-6 1-4 16 13 3-2-5 2-3 13 13-1 14-12 29 0 36-3 12 3 3 4-5 2 4-3 2 0 12-6 20 5 0 3 5-6 8 10-6 2 2-5 11-6 5 1 11-5 7 6 12-2 3-5 2 2 4 8-2 3 3 2 8-2 10 5 2 4 6 7 0 2-4-5-11 5-11 7 7 11-13 22-2-8-9-4-8 4-3 8 5 5-5-10-9 2-10-11-10 0-14 4-5-2-6 2-1-9-5 4-24-2-10 2-3 5 7 3-4 0-5-6-9 4-2 0-3-2-6 0-5 5-1 2-4-6-4-4-11 8 0 2-10-2-8-5-5 5-3-2-6 2-8-2-14 2-3 1-25 3-5-2-10 4-6-3-14 5 0-5-20 5-8 7-6 6 2 12 6-1-5-8-8-3-7 0-9 2-2 7 3-3-10 5 1 12 9 8 1 11 12 13 24 6 5 2 0 2-4-5-11 5-9 6-3 2 2 6-2 5 5 4 16 6 5 3-5 2 1 2 18 7 11 1 6 13 11 5-2 5 2 0 12 3 7 8 7-3 3 6 13-4 4 6 5 4 12-3 5 4 5 0 3-2 1-2 0-5-14-2 2 4 11-3 6 9 12-5 7-1 14 5 4-3 9 3 5-2 6-5-3-1 1 12 61-1 7-7 10-1 9 5 4 2 13 0 31 1 4 7 6 0 10 3 5 2 15 7 23-1 9-5 10 2 6 3 4-3 10 1 16-1 1-7-6-6 3-2 5 2 17-5 11-15 15 3 11 16 25 7 6 5 13 3 31 2 3 8 3 12 20 3 13 19 5 3 2 7 19 12 5 3 0 0-8-6-2-6-9 0-19 3-5 3 2 14 20-2 18 30 24 11 13 3 9 5-2 13 20 5 1 6-9 7 0 7 8-5 11-1 9 3 12 3 5 3-3 7-1 4-9 9 10 7-4 3-8 2-1 5 4 3 9-3 13 3 16-4 20 3 3 2 6zM5410 2556l-8-8-3-8 1-27-4-26 8-12 15-8 7-11 1-13-5-16 3-9-19-5-2-8-12-13-3-7-8-3 2-11-10-9 0-5-5-3-6 2-9-7-4-8 4-7-5-8-9-4-11-10-3 8-11-9 1-7-5 3 0-7-4-14-16-21-10-20-2-1-1 3 2 7-8-4-1 4-4-4-4 1 1-3-3-5-8 0-1 11-6-3-7 1 4-6 0-6 7-5-4-5 0-4 7-4-7-2-3 1 3 3-4 3 3 9-8 4 1 3-3 8-5 5 4 3-2 3-7-4 2-6 3 0 0-3-12 3-11-5-7-7-6-3 1-8-2-12 8-8-1-5-9-3 3-4 0-9-1-1-7 4 6-12-7 1 1-5-7 0-5-2-7 4-3-4-2 3-9 0-3 2 4 5 6 0 6 4 4 7 17 12 1 7-4 8-4-1-1-7-10 6-4 5-5-4-11 2-7-7-8-2-5-11-18-8-5-10 8-7 1-8-3-3-4-1-5 3 2 3-4 5 6-3 4 2-1 4-12 8-3-4-12 1 9-8-1-2 4-5 5-3 1-5-4-5 1-4-3-3-4 1-9 10-11 5 13-12-4 0-7 7-4 0 12-13-10 9-2-1 3-12 14-11-2 7 9-6 0-3-4-5-5 1-8-4-8 9-2 9-3 4 4 12 0 14-7 2-19-12-8-7-4 0-3 10 9 9-4 13-8 8-4 8-9 5-3 13-18 24-14 11-8 0-7-8-2-8 4-14-2-14-4 1-7-6-6-21 13-15 21-3 8 5 7-2 5-11 4-3-1-6 7-5 7-1 1-4-3-9 1-3-8-16-10-8-12-6-9-1-6-5-7 1-11-4-16 8-9-12-19-12-2-10 6-18 22 2-3-3 2-8-14 4-6-5-2 2-12 5 0 4 9-2-1 11-5 2 1 4-1 10-11 1-4-2-1-5 2-6-5 5-4 7-5-1-4-5-5 3-6-3 0-6 2-4 7-2 1-5 4 2 4-6-1 8 5-3 3-9-1-7-3-1-5 3-3-4-1-6 9-7-3-3-6 6-14 5 3-11-4 2-5 11-4-2-9 1-1-6 10-13 7-5 1-6-6 4-11 13-3 2-2 5-10 5 0 4-8 8 4 0 4-5 1 3 8 4-6 1 1 10-5 3-10-15-13-36-4-21-10-23-10-8-3 2-4-3-9 13-7-5-6 0 7 6 0 5-7 0 0-4-5 3-1 5-6-1 0-4-4-5-12-9 4-6 5-3-11-1-3 4 3 5-1 1-8-6 0-7-5 1-7-15-6 4-6-5 0 6 5 7-2 0-7-7-5 1-4-3 1-3-5-2 4-5-4-3 10-3 3-4-9 1 6-12 3 0 7 8 5 0-7-4-7-12-2 0-1 3-6 1-7-10-7 14 4 3 7-6 1 2-3 23-3 2 3 1 3 15-3 6-11-4 3-2-2-8 3-10-2-5-2 0-3 4 3 4 0 9-1 2-5-2-2 1 4 5 0 5-8-2-4 7 1 5 3 4 8 2 2 4 5-6 3 0 10 8 8 1 2-3-1-5 3-1 11 6 20 22 8 22 9 12 3 10-1 9-4 6 0 7-7-1-39 13-17 13-9-7-7-11-8-7-6 10-4-4 0-6-3-1-11 1-5 7-6 0-16-8-21 3-6-2-8 4-3-1-3-6-4 5-6-2-27 4-14-2-1 3 3 5 5 4 8-1 11 8 2 4 6-9 13 5 9 14 12 7 17 15 4 1 1 10-8 10-3 0 0-4-11-5-11-11-8-2-20-14-7 1-2-6 1-3-3-1-11 4-34-25-6-1-4-3-5 1-5-3-12-3-4 1-4-4-20-7-15-9-3 1 20 14 2 5 7-2 40 13 10 7 6 2 10 11 8 4 11 2 3 3-3 7 4 6-2 1-4-3-3 2 1 5-7 6-2-5-4 0-3 9-4 4 3 8-10-2-3 1 2-5-3-1-2 2-1-2 9-2-15-4-3 6-17-8-6-5-2-1 0 3-15-6-8-6-3 1-2-5-6 3-4-2-4 4-3-3-4 9-23 13-28-2-2-2-23 5-14-3-12 3-10-3-6-10 6-6-3-4-8 14-15-2-3-2-7 2-6-3-7 4-6-1-21 5-4 3 0 4 2 5 17-10 22 7 9 7-1 2-26-2-14 7-40-20-25-24-5-18 1-6-4-4 5-15 9-7 4-6-2-6-5-4-1 1 5 7-10 13-6 3-4 11 3 12-16 3-2-2-2-6 11-7-4-1-8 3-4-5 5 0-2-4-5 1-3-2 5-6-4-3-11 9 1 5-8 6 2 3 2-2 11-1 3 2 3 5 2 13-2 2-32-2-5-3-22 2 0 5 12 1 2 3-16 13-7-2 1-3-9-6-9 0-9-6 4-6 0 4 9-1 9 7 6-5-21-15-15-4-6-5-3 2-19-3-6-4-11-12-11-25-5-8-18-15-6-9-8-19 1-3 8-5 8-1-1-3 2-2-25-20-5-6 24 1 1 5 8 4 14-6 6 3 14-5 17 4 8 14 31 1 6-4 8-3 8 2 4-2 12-1 4-14 17 2 4-2-4-2-21-4-1-2-4 1-3-5-6-1-19-11-9-11 1-14-4-4-4 2-9 15-8-4-24-1-7 3-87-12-6-6-10-20 2-4-3-10 3-1 0-3-3-9-4-4 3-3 0-11 5-6 6-19-9-7 2-3-5-2-1-6-13-16 8-14-2-8 3-3-3-7 15-13 6 2 1-6 4-6-3-4-4 0-5 6-10-6 0-6-5-8 1-3-2-14 7-16-5-3-1-5 2 3 6 0-6-1-1-4 5-3 1-3-2-22 3-11 4-3 5 3 2-5-1-5 6-2-7-6-2-5 2-9-3-6 11 5 5-1 4 3 1-2-2-4 3-3-10-4-2-4 5-12 1-8-6-13 3-9 3-1 1 3 2-1-7-8 4-18 6-4-4-1 1-7 6-8 7 1 3-2-6-1-5-5 5-9 6-5 3 3 13 0-15-7-1-5 8-17 11-11 3-14 23-31 8-7 4-8 19-14 8-2 9-8 15-6 9-7 10-4 11 0 21-5 17 3 30-2 1-2 9 2 19 11-4 18-27 37-6 4-3 12-4 4-13 34-7 35-4 8 2 6-2 10-15 46-1 26 6 10-2 4 3 4 33 35 3 16-8 27 4 33 7 26 5 4 2 8 19 32 13 10 10 14 7 3 4 8 12 8 7 11 5-2 3 6 4-1 3 4 7 1 2 3 12-1 5 2 4 8 0 10 4 0 6 12-1 2-25-1-5 4 2 3 5-2-5 7-11 1-2 2-1 4 6 0 0 6-5-2-1 6-3 1-12-4-12 9-4 0-4 8-13 13 2 4-7 6-5 2-2 3-6 1-20 12-1 2 11 1 26-10 10-13 15-13 4-9 3-2 16-4 3-5 22 1 1 3 2-4 4 0-4-6 9 3 2-2-5-3 5-3 5 4 1-1 3 3 2 20-9-7-11 6 1 1 13-1 0 5-2 2 0 4 5 2 2 4-1 12 1 5 12-3 2-9-4-15-6-10-2-19 1-5 7-8-12-12 1-21-3-6 3-6 10-6 1-5-6-17-7-6-2-6 2-8-2-4-6-2-11 3 3 4-3 6-26-4-6-3-11-14-10-6 8-3 1-3-11-18-15-8-20-5-3-6 2-1 1 4 5 3-4-11 8-1 11 3-5-5 2-4 11-3 4-6-4-9 9-4-4-6-5-1-1-9-3-4 1-1 8 4-4-6-3-1 1-3 8 2 4-4 5 1-1 1 2 3 2-5 4-1 2 2 0 4 2 0 2-6 12 6 3 5 12 9 13 4 8 10 5 1 7 6 8 18 1-3 0-8-3-5 1-4-14-9-7-8 2-4-7 0-10-4-11-12 3-1 0-3-5 1-13-8 5-16 17-2 7-8-1-1-5 6-19 0-2 4-3-8 5-2-1-12-13 16 2 6-5 0-3 6 0-8-16-3-13-9-10-17 1-3 7-3 1-3-11-1-7-9-4-22 0-29-3-5 4-18 17-1 10 2 17 8 32 7 15 9 9 0 10 5 2-2-9-5-11-1-29-18-6 0-15-9-12-3 2-2-5-8-3 0 0 5-24 1 4-26 3 1 4 8 9 6 6 1-10-16 3-5 9 1 11 6 28 4 39-2 16 9-12-12-9-2-16 2-5-3-17-3-5 1-32-14-8 0-4-4 2-21 17-18 5 3 9 14 8 4 9 10 4-2-18-17-4-9-5-6 3-5 24-18 26 4 5 7 6 16 6 4-11-33-23-6 1-4 18-20 5-2 10-12 11-8 7 3 9-22 24-4 23-7 12 1 21-3 4 1 6 14 17 18 12 36 2 17 3 5 4 3 37 11 8 13-1 11 2 4-2 11 4 11 13 16 14 5 8 13-6 9-7 20 4 9-12 16-8 18-5 25-4 3 1 11-9 13 5-1 3-5 14-43 5-4 12-18 4 3 6 24-7 8-4 12-3 18 3 5-2 2-7 1 28 14 5 5-1 5-6-1-7-5-17 7 4 3-6 6 7 3 10-7 2 1 2 6-1 2 3 16-7 8 0 5 9-7 3-7-2-10 20-21 2-6-3-7-7-5-5-8 0-3 4-1 5 3 2-8 4-1-8-9 2-11 6 3 16 18 25 6-5-5-8 0-7-5-24-24 4-17 7-5 3-4-3-14 2-4 4 1 0 4 2-3 4 3-3 9 1 4 10 7 0 3 6 3-1 12-5 11 2 6 3 0-1-4 5-11 4-1 11 16-6-14-6-5 3-3-1-6 4-8-1-8 2-2 17 9 9 10 6-1 1 12 5 6-2 10 3 18-3 16-4 8 7 3 4-6 26 5 12 9 3 1 2-4-7-5-3-7-12-1-13-9-2-20-5-11 1-4 2 0 25 9 8 11 10 21 19 21 13 4 10 1-13-5-22-18-2-7 8-8 3 6 14 11 3 6 4 4 9 2 8 10 0-14-15-3-20-17-4-6-5 0-6 3-18-27-20-5-16-10 5-10 0-4-6-5-1-6 6 0 6-7 5 1 3 3-1 5 4 12 7 6 4 7 2 0 0-2-4-8-5-3-4-16 3-3 28 3 2 6 6-5 10 2 7 4 10 15 0 9 2-7-4-10 1-2 19-8 9 4 14 2-12-6-10-2-18 5-23-11-30-4-25-13-7-18 4-11-1-9 3-1 8-16 9-8 2-5 11-5 9-15 45-11 7 0 8 5 7 12 33-1 4 11 8 11 4-4-7-12 3-9 3-2 13-2 14 2 6 3 20 1 9 16 25 28-1 13-11 22-14 0-10 4-21 20-1 4 0 20-5 12-3 21 3 1 1-2 2-17 7-16 0-17 17-21 10-4 20 3 2 2 0 5-16 13-2 4 3 21 0 12 2 3-1 21-3 8-13 10 3 0 4-4 8-3 3-5 2-22-1-23-3-14 4-8 11-3 4-6 1-25 2-2 10 2 44-9 17 20-2 13 6 10-1 10-10 8-5 0-5-2-2 2 4 5-5 7-1 9-8 5-3 6-10 0-17 12-1 6 18-13 8 0 4 5-21 40 2 1 4-8 6-4 7-14 8-8 0-10 6-10 2-1 5 6 3 13-5 15-13 7-4 13 1 5 1-1 3-12 12-5 4 6-4 10 13-1 6 8 0 4-3 4-2 23-6 20 2 2 8-18 6-36-2-6-11-10-3-7-2-6 6-6-1-24 6-4 4-17 11-5 3 11-4 13 2 7 4 8 8 4-11-16 4-9 0-24 4-6 11-6 4 4 3 7 0-12 3 1 1 7-6 20 2 6-4 5 2 8-2 9 1 12 4 2 0 4-8 1-10 16 3 1 5-8 9-5 1 10 5 12-6 8 1 2 5-2 2 4-3 20 6-31-4-9-1-14 2-7-5-17 4-12 3-4 11 4 0 10 3 6 1 10 8 8-1 8 6-7-2-10 1-4 3 0 7 9-6 6 2 9-5 17 4 21 5 11 0 7-6 6-2 4 2 1 10-11-7-33 1-14 4-7-2-7 8-2 12 3 3 3 2-2 3 1 4 3-10 9-1 6 7 14 2 12-6 13 0 5 9 8-6-12 5-8 0-24-5-11 9-5 1-6-5-17-8-14 3-4 8-3 2-5-11-13 10-13-6-19 1-8 48 2 13 4 18 0 12 6 1 5 14 6 21 18-5 27 0 25-10 3-8-3-12 1-9 11-2 7 4 8-1 12-6 8 3 11-1 5-23 24 18-12 9-12 12 3-2 16-3 5 4 5 0 10-5 11-6 4-2 4 5-2 1 4 2-1 1-8 5-4 3-6 0-22 15-13 17-27 17-10 10 3 3-2-13-6-3-23 1-8 8-12 4-11 5-3 6 0 9 4 21 29-6 20 5 19-1 7-13 18-1 4 2 13-2 6-25 2-3 3 5 14-5 14 3 10-9 6-4 6 3 1 7-8 6 0 5 14 1 7-3 8 2 0 3-6 1-14-5-18-3-2 4-20-4-7 4-3 5 1-2 4 2 1 4-5 15 1 10 42-1 6 7 9 0 18 2 5-2 4 2 7 1-3 1 4-3 9 3 14 1-14 3-12-3-15 1-8-1-11-5-7-8-48 4-5-6-2-3-19 9-7 7-23 6-6 4-12 9-8 16-28 6 0 4 4 1 17-2 11-10 24-3 5-11 7 0 5 13 15-3 10 3 2 9-10-17-18 1-2 21-9 0-6 4 8-1-14 4-5 1-6 5-2-3-2 0-4 10 4-4-18 7-10 5-2 1 3 8-6 5-1 13 8 62 3 7 4 5 7-1 15 2 5-2 4 3 11-1 1-8-2-3-3-3-11-3 0-1 12 7 11 0 10-7 6-3 6-8 2-4 7-8 3-14 16 0 5-6 6-9 16 1 18-11 11-2 7 0 5 3 0 4-14 6-1 6 1 9 8 0 3-13 2-10 14-1 4 3 8-6 7 0 6-4 3-1 4 8-3 10-34 8-5 6 1 6-8-2-6-8-7-2-4-1-8 2-11 27-26 15 0-1-5-8 0-2-2 1-2 12 0 16-11 2 1 8 10-4 12 5 4 0 10-17 24-5 39-4 4-19 3-4 5-1 10 3 12-1 15 3 11 3 1-2-13 3-13-4-11 2-8 9-6 9 2 8-4 3-27 4-10 9-12 10-5 7 1 0-3 3 0-5-8 3-4 1-8 0-3-4-2 7-4-1-4 8-3 4-17-11 2 0-6-4 1-2-3 4-2-6-6 4-17-2-8 4-4 8 4 17-1 29 14 17 10 12 12 13 6 8 13 22 26-14 11-17 3-17-2-18 11-8 20 3 10-4 10-13 7-14 3-26 41-35 7-6 4-8 11-5 3 1 2 11-1 5-11 7-5 30-4 9-8 2-4 6-3 1-8 11-12 12-5 54 5 6-2 6-9 41-18 44 9 16 10 8 12 0 16-2 2-18-1-14 5-2 4 3 3-1 2-15-3-7 12-14 3-50-8-9 8-53 11-8 18-1 7 2 1 4-11 9-13 44-6 13-9 5 0 12 8-4 6-6 0-31 10-9 9-13 5 7 1 10-5 4-4 11-4 2 1-6 11-2 8-7 3-6 8-8 4-2 3 0 5 3-1 1-4 7-4 6 21 1 10 3-8-2-6-2-16 5-7 6-4 1-7 8-13 6-4 19-1 44 8-1 4-15 9 0 3 2 2-2 3-20 2-11 5-4 5 0 4-5 1 2 4 15-13 5 3 9 0 9-5 2 6-1 4 8 1 4 3-1 3-16 2-24 7 5 2 14-5 14 3 21-5 4 4 6-2-2 4-4 2-46 5-9 4-4 1-1 4 10 1 3 3-9 2 1 4-12-1-2 4-5-1-10 5-10-4-7 3-13-1-5 3 0 5 9-4 6-1 6 2-15 7-1 4 30-11 5 2 1 5-2 3 3 2 5-9 9-3 9 1 7-7 6 3 6-4 16-3 9 2 6-3-2 6 0-1-6 3 7 0 3 2-1 4-11-2-7 11-24 4-8 7 1 7-6 7 9-1 4-12 3-4 12-2 3 5-3 5-12 7-2 4 22-10 0-7 3-3 13-4 3 3 3-3 5 6 7-4 3 2 2-8 13 19 2 13 1-9-10-24 5 1 8-11 7 1 5-4 4 3-6 12 6 7 4 12 3 2-1-11-8-11 2-1 7-3 2-3 5 2-1-3 2-4 9 8-2-9 11 11-9 4-1 4 16-8-2-9-6-4 6-1 9 3 6-10 5-2 13 0-4 5-5 1 2 6-8 0-1 3 2 8-4 6-8 2-7-2-17 8 0 5-22 22-2 9 4 7 1 1 1-3-2-5 3-7 8-4 6-10-1 7 4 12-6 6 2 1 6-6 1-5-3-7 5-15 6-1 2 5 2-10 3-2 17 0 2 1-3 4-11 8 2 2-4 10 7 14-1 8-5 3-11 0-1 3 20-1 2-8-1-9-7-9 12-19 4-2 12 3 9-3 2 1 2 6 1 13 4 5-3 16 3 8 4 2-2-10 5-15-1-6 3-3 5 6 6 12 2 15 3-7-8-21 0-10 2-2 19-5 2 8-9 7 1 2 7-2 4-8 5-1 6 8 6 3-6 9 0 5 2 18 3 6-6 5-17 3-3 4 16-2 7 2 6-5 8 10 2-2-3-5-4-6-5-14-1-13 8-11 7-18-12-20-1-4 1-1 11 8 0 6 2-2 2 1 2 15-2 16 13 8 3 5 2 14 5 8 2 10 12 18 0-4-3-3-3-14-10-17 6-17-1-7-5-6-7-5 1-2 4-1 5-10 14-8 7 14 5 20-1 13 7 5 15 4 18 18 2-4-16-19-16-3-5-4 1-7-5-22 1-6 5-5 6-9-1-6-5-4-1-3 6-1 2-10 5-2 21 1 4 2-1 5-6 10-10 4-2 5 11-1-1 16-2 3-4-3 5 15 4-11 6 6 0 5 2 2-6 11 1 9 7 10 2-1-5-18 4-5-2-7 5-10 8-2 7 14-1 4 3-1 2-5-12-23 1-1 5 0 3-6 12 0 5 1 3 5 5-5 5 12-9 9-3 11 16-18 0-10 10 5 7 6 1 5-3 4 5 0 11-7 6 14 6 0 0 4-3 1 1 5-6 12-15 6 11 0 9-5 7-7 4-3 5 1 9 8 5 7 2 4-3 5 8-2 2 2 0 3-8 1-62 23-1 4 38-10 7-5 3 0-4 14-2 2-12 4-15 19 0 5 4-1 11-16 20-12 16-22 5 0 3 14-5 4-6 0-25 36-2 7 2 8 8 15 4-3-6-18 3-13 10-8 11-17 13-9 1-5-2-8 4-1 4-4 6 3 2-6 13-9 5-1 6 13 1 14-7 21 2 14 6 4-5-8-1-6 2-8 7-9 3-15-1-8-9-11-1-22 1-3 6 0 0 14 4-5 0-5-1-5-5-2 1-6 17 2 10 11 1 14-11 16 1 5 15 15 4 9 0 8-12 12-4 8 6 10-1 7-7 6-8 3 1 3 19-10 3-3 0-8-8-11 3-3 15 19 8 20 2-1-5-23-10-16 8-10 2-9 9-8-1-5 8-5 3 0 21 30 4 14 4 6 2 12 3 3 1-13-5-6-2-17-3-5-7-6-1-6-6-6-2-7 9-8 6 0 7 4 9 11 9 1 5 6 14 7-5-10-14-8-5 0-7-9-2-6 8-10-10-14-1-6 5-2 3-7 4-2 9 0 1 10 5 10 1 7 5 0 2-3-2-12 3-5 5-3 1 7 3 1 5-7 5 6-1 6-12 5-3 4 2 5 3-6 14-7 3-5 10-1 0 10-5 4 8 0 12-6 9 4-1 2 9 1 19 10 3 4 0 3 3 2-2 9-5 3 2 7-13 6-10-7-11-3-12 4-14-1-1 4 3 2 0 6-8 10 10-1 1-11 16-5 25 11 9 2 3 3-3 7-5 3-1 8-9 3-5 12 4 0 5-8 23-15 13 4-4 10-5 2-1 6-2 1-6 1-2 3 0 11-5 5-17 0-1 4-5 4-10-9-2-5-4-1-32 12 5 5-8 3-1 2 4 1 7-1 1-6 5-4 3 1 4 5 20 5-3 10-5 5-9 18-11-2-8-9-5-2-7 2 13 8 5 5 13 4 9-14 11 2 8-2 2 3 4 0 15-8 3 0-2 8 4 2 9-6-1 6 6-2-5 9 3 0 7-5 6 4-7 5-2 6-8 3-6 11-12-3-1 3-10 0-6 6-10 0-4 7-8-3-10-11-6-1-4 2-4 10 2 0 9-7 13 11 7 3 24-11 9 4 3-4 9 7-5 5 5 1 4-4 5 9 11 5 1 3-5 1-9 13-3-1-2-3-2 4-6 3-18-4-7-4-4 0 3 5 7 1 1 5 10 1 6-2 14 3 2 9-24 4 6 6 5 0 8-3 7 3 4-1 5 12 1 8-3-2-2-6-2-1-2 6 3 6-3 2-6-1-8-5-10-14-9-4-2 2 8 4 11 15 1 13-4 1-6-7-13 4 2 4-3 1-44-30-13-14-3 1 5 12 30 20 1 5 8 6-11 3-9 7 0 4-11 3 8 3 5-6 11 1 10-7 8 5 3 14-8 7-14-8-4 1 8 8-4 2 4 2 6-1 5 7 7-5 19 3-6 2-5 5-22 1-1 3 23 3 7-2-10 8 0 1 5-3-1 4 15 2 1 5 5-1-7 6 1 3 5 1 2-4 4 2-7 9 10-2 5 1 0 5-4-1-9 7-1 3 9-1-3 4 14-3 1 4-4 9 10 3-7 6 0 1 7-2 1 1 0 3-6 3 5 4-2 11 3 1 1 7 4 6-12 2 0-3-4-2 2-6-5-7-7 14-3-2-5 2-3-6 5-3-1-4 6-6-7 0-2 2-2 7-7 1-7-11-1-16-1-3-2-1-4 6 3 6-2 1 0 11-11 2 5 15-4 1-9-5-1-3-4 5-2 0 0-19 5-9-4 0-8 7-2 14-5-4-2 1-10-12-1-12-2-1-1 7-2-1 1-28-3-2 0-7-4 5 2 3-2 7 3 7-3 10 1 9 10 14 6 27-6-6-5 4 1-4-5-3-2-8-5 12-2-11-5-3 3-8-3 2-7-2-1 10-3 1-10-5 4-2-2-2-6-1 5-8 7 0 3-9-10 4-7 7-2 0 8-17 5-6 2-9 8-5 5 0-3-14-3 0 2 9-2 4-2-1 0-3-9 6-4-2-1 10-6 8-6 1-5 8 0 10-7 0-9-5-7-9-3-1 2-6 13-14-2-2 2-5-1-8 6-2-7-2-3-7 7-5 1-4-12 6 1 29-15 9-5-2 0-5-2-4-5 15-5-4 1-5-3-6 2-3 8-3 4-4-2-10 6-10 11-9 1-4-4 0-16 16-3 16-25 8-4-22-2-2-2 12-1 2-3-2-6-20 1-21 22-35 14 1 5-3-16-7-1-17-9-26 4-7 1-12 7-11 2-11-2 0-1 6-3-1-2 2-12 22-1 22 4 11 4 5-4 14-5 2-1 5-10 16-6-1 3 7-5 9-27 18-10 10-6-2-10-14 1-6-2-3 5-7 9-22-1-18-3-9 1-9-6 2 2-9-5-7 2 11-1 3 5 14 0 20-5 8-3 11-4 7-6 3-13 2-18-12 1-7 2 1-2-12-5 15-6-4-2 5-7-2-1 3 8 3 3 3 0 4-6 4-5-1-9-11 0-2 6 0-8-7 0-8-8 4-2-4 7-11-1-3-3 1-5 8-1 7-6 4-8 0 3-6-4-13-2 2 0 6-4 1-6-4 2-2-7-10-3-3 0 2-3 0 6-11 0-5-4 0-6 6-14-3-9 1 22 7-3 9-3 3-3 0 1 5-6-1-3 4 8 0 1 4-2 3-6 1-5-8-12 0-4-6-7 4-1 5-11-7-2 2 4 4 3 4-1 2-10-2-1 1 3 3-8 3 0 3 4 0 27-11 10 1 8 8 12 3 7 15-4 1-8-4-9 3 1-4-2-1-5 3 8 5 18 1 9 5 0 3-8 3-3 9-10-4 1 4-8-4 0-4-6 0-3-5-3 1-7-5 0 2-7-2 0-3-5 5-10 0-11-11 0 7-6-3-3 5 13 4 8 9 12 6 5 7 7 5 0 10 7 0 2 2 14 3 7-1 1 4 7 1 11-1 12 10 4 1 5-2-3 9-5 6 6 0 6 6 7 1 0 4-8 1-5 5-8-2 0 13-5-2-8 6-6-3-4 1-7-5 3 6 8 6-4 2-3 6-12 0-14-14-5-1-6-13 3-6-13-3-13 0-13-14-5 4 4 7-6 3-11-15-9-4 1 4 9 8 0 5-26 16-1 3 13-2 4-5 7 0 1-6 5-2 4 0 9 8 16 5 4 0-7-6 4-1-2-4 2-1 5 0 9 6 3-3 2 1-1 7 6 7 0 7-8-7-3 0-2 2 0 5 9 1 3 3-6 2-20-9 0 2 11 9 10 2-1 2-7-1-3 3 1 6 4 3 9-7 3 3 0-6 5 10-2 5 8 3 4-1-6 12 6-3 12-2 2-5 5-2 0-8 5 0 0 4 4 3-1 5-6 5-1 4 4 9 5-5 8 12 0 7-7-2-2 2 9 3-1 4-4-1-3 10 4 0 3-6 3 3 1 18 2-2 2-24 5-4 0-13 13-13 7 1-2-6 2-3 6-2 11 2 6 7-4 10 7 0 4 4-11 4-1 5 7-2 2 2-1 2-10 4 1 1 9 1 7 4 2-8 6 1 11-8 3 2-3 5 4-1 2 2 1 13-16 9 0 3-7 5 5 3 5-1 1-9 14 2 4-1 1 12 1 1 2-4 6 3-4 3-1 5 4-2 3 4 5-8 3 4 2-1 1-10 12 27-8 4 1 12 7-10 4 0 1 4 4-4 0-3-3-4 1-11 5-13 4 15-3 8 3-1 2 6-7 3-1 4 7 0 4-11 2 8 2 1 2 6 2-3 4 8-5 8 12 1 2 11 4 2 8 11 3 0 1 5 5-6-10-6-12-31-9-7-2-6 16-1 6 11 1-8 3 9 3 1 11-1-3-6 2-1 7 5 3 8 3-1-2-7 2-2 12 3 1 12 5 8-12 8 3 2 10-6 7 14 5 0-8-28 1-14 7 10 4 15 3 4 3 1 1-2-6-7 4-6 13 16 14 3-1-3-17-12-2-3 3-3-1-1-12-6 2-1-1-5-11-8 0-2 3 0 6 1 2-5 6 2 5 11 2 1-2-11 2 0 8 4 1 16 9 10-7-13 3-6 7 0 7 7-1 4 6 10-1 12-5 3-2 5 5 1 6 12 4 4 16-11 2 4 2 0 3-14 3-4 3 3 0 14 2 3 1-12 7 0-5-10 3-7 3 5 1 7 4-10 3-1-1 10 1 0 5-6 6 7 1 7-3 5-7 4 0 6 8 0 3 3 3 7-1 5-3 3-26 5-9 11 1 1 18-11 4 2-5 1 5 3-9 10 4 0 15-10 1 6 10-4 3 3-4 5-3 12 4-2 2-8 3-2 9 5 3-3 0 5 8 0-4 10 10-7 4 2-5 7-7 6 2 3 13-4 3-4 11-4 1 10 4-5 2-11 2-4 7 3 0-11 4 1 8 9-9 17-3 13 3 5-4 7 0 6 11 7 18-3 4-5 26 8 5 4 1 7-4 3 0 3 8 4-1 2 6 4 4 7 1 7 4 0 6 7 0 5-2 2-7-2-2 2 7 5 8-2 8 11-3 3-6-1-2 3 17-1-2 5 1 4-7 3-1 6-6-5-5 1-3-5-7-2-6-11-5-1-15-19-16-8-8-12-18-3-9-9-13-4 6-2-5-2-13 3 20 10 5 0 11 10 14 4 3 3-5 14 11 11 3 6-6 6 1 3 8-6-3 10 10-5 11 5 17 21-3 1-13-7-7-1 0 3 10 3 1 6-15-1 10 6 8-4 4 1 2 6-10 0 1 4 5 0 0 4 11-8 8-1-2 5 2 2 8-4 8 6 1-1-1 3-8 4 3 1 7-1 4 3 1 3-5 0 6 3 5 8-5 6 10 0 6 3-2-7 2 0 0 23-8 4-27-5-10-9 1 5 9 10-9-3-6 1-8-7 1 6 16 7 1 6 4 3 11 5 25 16 0 39-4 0-7-3-13-12 1-6-5 3 2 6-3-1-4-14 3-11-4 0-5 6-4-1-2-8 8-8-8 3-3-2-5-13-3-1 6 22-2 3-5-4 1 7-12 5-5-1-10-13 0 4-10-2-2-18-4-3-4-6-2 2 0 4 8 10-4 10 1 4 6 3 4 6-14-6-4 3-5-1 1-25-5 5-2 8 3 3-8 3-8-5-2-7-4 7-3-2-8-8-15-3 0 2 11 5 7 9 14 4 3 2-1 3 3 4-5 4-9-3-5 2-2-3-11 5-10-4-4-5-6-1-1-2 2-2-15-11-1-5-4-6-18-7-3-3-1-14-3-3 1 20 5 5 16 5 3 11 8 4 2 6 5 3-2 5-12-3 8 6 11 3 5 4-2 2-12-4 2 3-3 0-15-7-7-10-3-9-9-9-4-8-2 2 1 5 2 4 8 7 2 9-6 0-11-6-10-3-2-5 3-9-8-3-5-17-5 1 5 13 8 10-9 5-10-4 6 6-4 2-25-13-12-14-2 2 6 10-11-2-3-6-8-5 0-4-11-3-8-8-7-4-1-6-6 9-3-1-7-10-2 2-4-5-12-5 11 8 3 6 8 4 6 12 8 9 21 17 5 7 0 7-3 1-13-3-9-9-24-10-6 1-10-9 3 6-6-3-4 4-2-2-1-5-12-11-3 1 1 2 8 10-11 0-11-9-11-3 0 4-3 1-20-2 7 6 0 3-3-1-1 4-17 0-6 3 2 4 26 14 2 2-3 5 9 1 13 10 17 5 5 3 10-4 0 4-3 1 1 2 31 15 5 8 8 1 3 4-3 3 3 2 13 4 6-5 6 1 10-3 0 17 3 1 2-4-1-10 3-2 9 3 10-8 6-2 4 6-9 6-3 14 3-2 2 5 3-1 0 8 5-4-6-6 3-12 6-3 2-5 3 1 6 6-9 15 2 1-1 6 4 3 2-15 3 1 4-8 6-1 4 1 2 8 3-4 11 5 6-1-9 12 1 1 8-6 0 2 3-8 3 0 4 3-2 11 4-5 2 2 2-1 2-4 6 4 1 10 6-7 1 3 5 3 2 11 5-6 7-2-4 13 20-18 4 1 0 9 6-7 2 1-2 5 3 1 3-3 5-1 0 3 4 4 7 1 7 7 6 1 6 18 2 0 2-8 7-6 0 8 10 3 0 3-4 4-1 5-5 3 2 3 19 7 4-2-12-9 3-7 9 3-1-7 5 4 6 1 1 5 6 7-5-2-8 4 11 0 13-3 1-7 13 5-4 10-1 8 9 10 0 4-9 2-10-7-1 5 3 0 0-2 15 11 2 4-2 4 9 0 6 6 5-3 3 5 4 1 0 9-3 2-2 4-10 5-8 9-30 5-8-3-4 4-4-4 2-6-2 0-6 5-8-4-1-4-11 5-12-2 4 2 0 5-12-4-3 6-3 2-19-7 0 5-5 5-8-8 1-2-2-2-7 1-12 6-8-4-7 10-8 2-9 1 0-5-2-2-3 7-13 0-5 4-6-3-1 4-46 15-21-3-2-2 1-4-12 3-6-7-3 0-1 6-9-2-5 5-23-6-14-6-7-8-5-19-3 0 3 23-13-15-4-1 10 13-1 2-24-15-1-2 2-5 8-2-4-4 4-1 0-4-11 6-2-1 1-6 11-8 0-4-6 4-6 0-3 3-10-2 2 7-4 6-2-8-9 1-10-4 0 3 11 6 5 7-3 1-6-4-7 3-7-6-2 10-6 7-9 2-7 4-18-3-17-9-21 3-11 4-4-1 1 2-8-1 2-4 9-5-29 6 2-3 6-2 1-2-5-7 1-3-3-2-4 5 1 6-11 7-3-4 0-6 10-4 0-7 3-4-1-7 8-12-2-2-3 2-4 8-4-5 3-7-4 0-4 9 4 7-1 8-7 4-7-3 0 8 3 13-6 1 1-3-5-2-12 2-4-3 1-7-4-4-3 6-5-2-13 0-12-3-1-3 5-2-1-1-13-3 1-5 8-4-1-3-3 0-8 6 1-4-3-1-3-8-8-3 8-6-2 0-8-10 0 6-2 2-11 3-8-6 1 8-7 1 0-5-10-1 6-2 2 2 3-6 34-8 7-3 2-3-1-9 11-9 1-3-2-2 6-10 1-7-3-6 5-3-8-1-2 3 3 9-7 3-2-1 2-7-2-6-5 0 3 4-5 3 4 4-11 7-3-2-1-6 7-6-3-2-6 3-2-2-1-14-3 5-2-4-6 2 1 5 8 8-4 0-9-4-1-12-3-2 1 15-7-10-9-6-8 1 1-4-4-1-2 4 0 13 1 1 4-8 1 3 8-4 0 14 4 4-2 8-4 2 1-11-6-4-3 14-8-12-1-1-1 4-3 1-12-9 8 22-9 4-7-13-5-2 2-6 8 0-6-8 0-15 7-7 1-6-5 5-5 1-8-11 0 9 5 8-7-2 2 7-4 12 5 2 2 7-13 3-3-1 5-4 0-3-17-5-5 5-1-9-6-7 4-5-5-18-2 0-3 6-2-1-5-14-2 0 4 16 7 5-2 5-3 1-4-6-4-2-8 1-4-1 1-4-7 1-2-4 4-6-9-14-8-3-9 6-2-3 0-8-2-3-8-2 1-4-12 1-5-7 0 5-5 2 6 3 2 7-6 3-6-4-5-11 3-5-1-6 5 2 2-3-10-4-2 9-11-4 1-12 5 1 4-6 1-4-3 0-4 6-3 0-1-3 9-16-1-8 5-5 0-4-3-5-2 7-4 1-9-14-2 8 7 8 4 12-11 11-2 0-1-7-5-6 9 2 1-3-8-4 2-3-3-2-6 8-5 1-6-9-5-3-2 1 5 10 0 8 4 0 0 3-7 4 0 4-4-1-12-8-5 0 1 5 5 1 2 5 8 9 5 0-1-1 4 4-3 3-7-4 2 7-1 2-8-2 4 11 4 3-3 6 4 13-6 0-1 3 0-2-3 1-9-4 6-5-3-5 1-4-12-7 8-1 5 4 1-3-16-17 18-1-6-4-10-2-8 2 2-5 12-3-12-10-4-19-6-4-1 6 4 9-4 2-2 5-2-2 0 5 6 10-1 6-7-7 0-7-6-5-2 2 3 10-10-4 12 12-1 5-2 0-6-5 0-5-6 5-5 0-5-8-7-2-12-9 0-5 2-1 0-7 3-15 7 0-3-5-6 2-2-2 1-6-10 2-1 2 5 7-2 0-7 5 8 10 0 7-11-4-1 7-7-3-7 3 5 5 12 1 6 7 10 2 17 8 16 10-3 6-10 2-1 4 10-1 3 3-2 2-6-3 0 4 4 4 10 2-2 4 2 3-7 4 1 3-5 5 2 5-13-3 3 5-3 0-14-6-3 5-17-6-6-4-2 3 6 6-5 6-4-5-8-2-7-5-11-3-8 2-5-6-8 4-19-6 0 5 7 4-4 4 4 6 9 1 14 9-2 2-8-2-1 2 6 3-1 1-18-5-5 2 15 7-2 2 14 7-1 3-10 0 0 4-9-2-1 3-3-6-8 13-7-4-3 5 3 0-1 4-7 0-4 5-7 0-2 2 8 5 11-3 3 3-11 9-7-4-9-1-2 3 6-1 6 3-1 4-5 3-4-1-3-5-5 0-1 3-3-3-2 8-4 2-1-3-3-1 0 7 4 7 7 2-1 8-8-1-8 3 3-4-3-3-7 0-8-5-1 5-4 0-13-5-1 4-16 15-3 0-1-8-4-2-5 2 5-7-3-2-2 4-10 3 3-9-7 0-11-4 4 12-2 3-2-2-7 0-3-4-10 0-5-5 4-1 1-5-11 6-5-2-2-3 3-6-13-8-1-6-8-1-5-4 0-2 4-2-4-3-3-8-3 0 0-12-3-1-10 4 9-8-2-9 4-5-1-7 3-1-1-8-7-4-3-6-4-10 1-5 9-16 0-5 20-20 4-11 13-4 8-7 4-9-27-21 1-15 15 1 0-4-18-13 3-4 14-5-2 4 15 0 4 4 11-2 2-6 9-2 8 3 7-4 59 10 7-2 7 3 7-1 12 2 5 3 0 4 6 7 23 3 10 7 6 10-1 2 4 8-6 9-11 1-3 3 8 4 6 12 9-3 3 2 2 7-5 3 1 6 9-1 3 5 3 0 1 4 3 0 7-6-1-3-7-5-5-10-2-1-1-11-3-4 0-5-4 3-3 11-11 2 7-7-1-8 5-7-2-5 14 2-6-9 3-4-2-9 2-5-3-7-5 1 3 13-5 12-8-10-22-18-13-3-3 3-1-5-5-4-6-1-10 1-1-4-4-2-3-6 22-4 5-10 4 4 0 3 8 5 22-6 9 0 7-6 1-9-1-6-8-13 3-2 11 2 1-4 6-4 8 0 2-14 4 1-1 6 5 1 1 2-2 3 5 4 11 0 12-23 0-17 10-7-5-4 5-6 6-2 8 4 2-1 2-7 3-2 10-1 4 1 2 5 8 4 5-6 8 2 4-3-20-23-6-3-1-9-2-2-6 1-2-2-3-8 3-2-6-4-4-5-12-5-20-3-10-8-12-7-7-6-24-13-10-12 5-21 16-24 6-16 5-2-2-5 7-12 2-10 15-28 0-26 15-23zM2256 1199l-2 6-6 0-6 7-5-1-18 9-33 5-16-1-5 4-15 2-23 11-12 1-5 4-12-2-29 8-25 10-14 1-16 5-10 8-16-3-13 7-20 5-10 18-7 5-10 12-6 9 0 4-12 7-17 3-15 6-21-13-1-3 7-2-3-4-6 1-2 4 1 10-5 16-20 17-13 7-4 7-1 11-14 26-3 12-23 26-12 7-29 1-32-4-10-10 6-1 2-7-1-4-6-4-46 26-22-1-20 3-20 11-19-9-5-14 1-29 11-48 0-15-3-7 4-26-3-13-25-41-9-27-10-19 1-3 14 6 1 6 3 0 0-4-1-4-15-10-19-8-16-4-3-5 5 0 10-7 9-13 1-5-3-1 6-5 6-2 8 3-3-6 3-8 4-4 4 4 8-3 4-6-4 2 0-1 3-4 17-11-2-4 7 2 0-4 6-3 4-4 10-2 12-5 6 3 4-8-4-3-1-7 5 1 3-6 2 3 6-6-4-2 9-10 4-14-1-4 1-6 5-2 3 9 14-2 3 4 18-1 0-7 4-4-4-5 2-7-5-3-1 3-2 0-1-14 3-6 10-7 8 1 3-2 1-6 11-8 15-15 8-3 4-11 11-2 1-4 8 3 5-6 7-1 8-10 4-12 13-4 5 1 2-5 8-5 2-17-13-11 0-7 5-8 1-10-3-6 5-12-1-9 8-11 1-7 8-21-6-4-1-2 9-5-1-3-6-2 0-4 3-2 31 9 5 4 5-4 19 8 4-1 10 6 12 0 37 16 29 8 22-1 12 3 6 9 8 4 2 5 3 3 3 11-2 11 2 0 27 49 9 6 4 10 16 6 2 3-9-2-2 6-4 5-13 9-5 10 1 5 2 1 1-2 4-11 10-4 16-15 5 4 9 2 3 6-1 10-6 6 3 3-3 6-5 3-10 14 9-2 4 4 2-1 10-10 6-3 3-5 0-13 12-4 41 3 32 25 18 42 13 57 4 3 1 8 7 17 0 9 8 14 5 5 5 26zM6500 0l0 1008-6-9-2 0-1 6-13 10-6 9-11-2-6 8-7 2-1 3-26-7-5 1-10-6-55 9-38 25-15 4-9-3-10 0-8-5-14-4-23-4-5 5-1-2-6-14 3-23 5-13 9-9 14-2 8-8 9 1 11-4 10-15 24-18 26-7 20 2 13-2 9 1 48-3 7-8 17-6 12 0 14-11 14-4 4-6-2-6-5-2-3-1-4 5-3-1-2-11-3-6-1-8-3-4-4 0 1 12 3 5 2 14-13 11-6 1-6-3 8-8-4-1-10 1-4 7-19-3-1-17 9 7 21-5 5 1-3-5-8-3 13-5-7-1-6 2-2-7-3 7-6 1-3-5 1-8 9-4 5 1 6-3-6-4-20 7-5 14-13-18-2 1 4 18-10 9-8-4-2-5 5-7-5-10 12-4 5-4 20 0 9-4 0-2-2-6-6 3-7-5-14 4-4-3-1-9-4 0-2 4-1 12-3 2-9 0-1-3-18 10-7 0-3 3-9-2-25 5-1-10 1-4 49-13 11-11-1-7-4-7-14 15-21 7-3-4 1-3 9-5-7 2-4-2 4-14-6 6-4 13-8 9-8-1-5 5-4 15-8 7-7-1-2-5 3-7-3-13 1-11 4-6 11-8 1-6-7-8-13 2 0-6-5 6 2 33-6 34-4 5-4-1-4-4-3-9 6-8 0-11-3-4-10-7-1-4 8-30 12-16 12-6 1-4-3-1-1-6-4-1-17 13-13 30 0 14-5 14-37 19-1-10 3-6-2-15 15-30 7-4 14-22-5-17-6-8-2-1-5 4 4 19-7 19-25 16-9-10-2 7-35 23-3-19 3-7 0-12-3-7-5 0-4-5 1-6-4-10 0-10-6 3 2 7-1 18 3 5 11 8-7 16 0 10-3 2-9-15-19-12-12-15-10-2-18 2-29-24-5 0-4-5 2-5 10-8-1-3-15 14-1 4 1 5 17 7 18 18 27 5 24 18 13 7 3 13-1 14-2 3-12 7 1 4 5-3 5 0 10 6 2 7-8 6-16-6-4 1 0 2 8 4 3 9 18-1 8 4 11 19-11 31-5 8-7 4-1 7-5 1-6 7-13-1-2-4-6-2-9 7-13-5 0 3 19 8 3 4-8 7-10 0-12-2-32-21-3-3 4-2 1-4-22 8-4-5 0-11 2-4 10-6-5-4 2-10 1-3 13 1 0-3-13-3-3-4-3-8 21-26-1-34-5-9-5-5-9-19 0-6-2 0 1 14 7 7 3 16 7 9-2 4 0 23-18 16-26 4-4-11 3-8 6-4 1-4-9 2-2-5 3-12 1-15-2-4 4-15-8-2-3-3-2-8-6-2 2-5 7-2 3-6-2 0-2 4-12 3-4-2 1-7-6 7 2 2-4 7 0 10-5 1-1-6-5 0-9-9 4 8 4 3-4 1-2 7-6 2-10-4-1-21 5 1 9-4 6-7 17-5 6-8 6-5 5-1 3-10 8-1 0-3-11 2-3 7-8 6-7 1-6-5 1 8-7 6-7-9 2-8-2-2 11-11 0-3-4-1-2 5-6 2-8-5 7-1-3-8 0-3 7-1 1-3-8-1-6 2-1-4 4-2 2-11-6-1 1 5-2 8-8 5-6-1 3-10 5-2 2-4 0-6-7-1-7-7-12 0-2-6-4 1-1-7-7 1-5 9-3-1-6-12 0 17-5-3-5 0-5 5-8-1-8 11-3-1-3-2-3-8 10-4 2-3-4-17-4 5-3-1 0-2 16-9-1-2-4-4-4 2-3-4-9 7-6-1-2-9 2-3-1-4-4 1-2-15 7 3 6-2-2-3-8-4-28 4-6-6-16-8 0 5-6 0-5-8-4 7-4 2-10-2 5-5 1-8-4-1-3 7-3 0 1-11-3-1-5-4 19 1 5-2-1-5-7 5-14-6-14-10 8-5 6-1 2-5-4-3-35 2-4-7-3 0 1-2 6-3-1-3-3-1-17 11-5-2-2 2 1-5 4-6-2-7-3 6-3-1-2-10-3-2 2-6-9-17-4 2 3 10-4 24-27 39-4-8 3-4 5-1 1-2-8-4 6-3 3-10 9-8 2-9-3-2 7-18-1-4-4 2-8 11-2-7-5 3-6-1 1-3 5-2 1-6 16-13-2-4-4-2-17 11-1 4-17 1 8-7 10-17 7-4-1-3-5 2-3-1-2-10-3-1-8 9-5-1-6 1-5-2 3-7-2-5-10 9-17-5-2 4 3 5-3 1-2-3-5 0-1-5-3-2-4 5-2-6-4 1 0-7 11 1-1-11 3-4-8-4-6 4-7-8-6-1-8 10-12-5-10 2-12-2-6 5-7-3-4 0-7 7-4-5 2-3-5-2 2-17-8-3-7 6-5 0-6-4-4 0-1-3-9-3-4-4 4-2 1-4-6-1-2-5 1-8-6 3-2 4 3 12-8 6-2-7 2-9 4-5 0-6 6-6-6-11-6-6-14 2-4-8-1-9-5-1-5 7-5-1-3-7 5-4-1-4-4-1-12 8-1 5-9 11-2 0-4-7-6-4-2 6-4 1 0-5-2-3-2-1-4 2 1-7 3-3-6-5-5 2-8 9 1 14-3-2 1 6-2 2-5-1-2-5-1-14 2-3-1-3-11-4-4 1 0 6-2 3 2 3-2 1-4 0-3-6-9 1-1-7-4-2-15 10-2-4-4-1 0 18-2 1-8-3-5-9-4 2-1-8-3-5-7-1-4 6-11 1-8 4-2 4-9 3-7-1-4 3-8-5-8 10-3-2-1-5-8-3-2 5 2 7-12 1-5 7 0 4 5 4-1 4-1-3-6-3-3-8-4-4-21-2-4 4-7-1-5 3 6 13 4 19-1 8 3 3-1 6-8 11-4-1-11-9-11-15-1-7-10-1-4 3 7 6 5 10-1 7-3-1-2 2-8-4 1 5 4 6 9 6-6 1 3 5 7 2-1 4-3 0-12-5-8 4 9 13-7-4-7 5-4-10-5 5 0 2 3 2 0 4 9 10 0 6 3 4-15 6-2-5-3 2-13-3 0-4 3-4-5-11 2-2-1-3-5 0 7-11-7-3-6 0-10 11-10-1 4 13-2 10 4 3-2 6 6 6 0 6-6 1-10-7-7-1-3-3 0-9-6 3-7-5-9 2-1 9 5 5-7 3 2 9 14-1 6 6 0 5 2 3 23 2 15 7 4 3 0 4-17-3-11 2-4 3-5-2-54 12-5-2-13 5-10-5 4-8-3-3-16 7 1-5-13-3-2-5-12-3-16 1-12-7-4 0-5-9 1-5 23-31 1-9-5 1 5-9 32-15-1-9-9-4 2-8-7-1-7 11-25 15-13 1-3 4-7-2-31 2-13-6-2-9 4-8-2-8 0-16 6-9 0-3-9 2-3 32-8 26-4 4-6-3-2 3-11-4-2-6-3 3-7-5 1-3 6-2 3-10-5 4-15-1-1 4 3 3-16-7-7-13 0-3 4-2-3-14 7-7 4 0 9-6-12-1 0-3 47-33 5 3 3-3 40-11 7 1 29-22 42-8 5 1 18-11 7 2 1-2-5-1-1-4 6-7 0-8-15 19-66 17-7 9-42 8-3-3 21-35 39-22 31-9 19 8 15-1 0-2-4-4-10 3-4-2-18-17 2-4 17-8 2-3-3-13-14-8 1-4-2-1-4 3 0-6-4-3-10 2-9-5-5 1-2-9-4 11-11 9 6 21-9 17-30 21-2 0-5-12-23-14-5 5 18 14 4 9-19 26-54 0-3-3 2-5 6-10 4-4 4-10 6-8-5-14-1-1-4 15-11 8-1 5-26 11-3-6 8-18 1-14 9-5 0-2-6-2-8 6-5-1-3 2-3 20-25 14-8-4 4-14-1-4-3-3-5 4-4 8-5 0-2-9-3-4-9 13-9-5-9 1-1-5-10-9-1-9-13 4-6-6-6 0-8-7-7 2 0-5 5-1 5-7-6-5 2-3-2 0 0-2 4-3-3-2 0-6 9-3-4-2-15 3-2-9 5-13-1-4-4-2 0-11-3 1-1-3 0-4 23-19 8-23 13-6 6 2 10-3 4 2-7-15 1-5 9-12 3 0 1-4 11-9-1-3-2 0 1-8 18-10 4 1 0-20 8 0 5 4 5-2-8-7zM3412 1650l1 9-2 3-4 1-5 9-14 11-14-3 15 12 3 1 2-3 1 5-4 3 3 2 3-1 2 26-1 8-2 2-23 8 13 6 11-5 1 3-4 16-2 1-3-3-10 9 3 4 11-7 4 1-7 25-10 4 0-6 4-3-2-3-2 0-6 9-9 1-10 23-9 7-6 2-12 9-15-1-6-7-9-1-5-3-12 2-7-5-7-15 4-16 8-15-2-6-3 1 2 7-6 2-11 20-2 9 7 4 1 13 5 2 0 6 4 5 4 2 2 10 7 3-14 26-7 4-17 20-9-2-5 6-7-7-8-19-4 0-8 7-8-1-3-28-6-16 3-3 0-6-12-8-7-33-8-10-1-9-1-3-11-2-5-7-1-7-9-10-5-16-4-5 2-8-5-1-1-5 2-1-4-4-4-10-11-7-4 3-2-3-6 7-5-14 3-5-4-2 4-2-8-7-3-7-10 5-4 6 0 6-4 2-3-3 3-3-4-7-6-4-5 4-1-5-4 1-4-5-2-8 1-7 7 1 0-4-9 0 2-4-3-10 4 0-2-4-8-7-4-6-2 2-2-1-8-12-3 0-1-5-11-15-7-16 3-4-2-3 1-11 13-21 4-17 7-10 6 0 3-3-2-1 2-1 4 2 2-2-1-3 5 2 8-1 2 2 7-2-3 6 1 3 3-1 2 8 7 2-3 7 3 4-5-1 4 10 6 9 3-7 3 1-4 2 4 7 3 11-1 6 7 7 2-2-2-5 4 4 1 3-3 7-4-3-3 1 5 7 12 4 5 5 4-2 5 3 8-7-4-3 2-5 6 3 11-1 10 5 9-14 0-9-6-6 3-6-3-5 4-6-6-1-1-2 4-9-1-3 5-3-1-1 2 2 3-5 2 5-4 4-3-2 2 2-3 7 6 10 2 0-2-3 1-3 2 1-1 8-4 3 1 7 11-3 4 2 0-7 4-5-1-5-8-6 1-3 4 1 1-7-3 0 2-3-7-2 5-6-2-4-6 1-2-2 5-3-2-2 1-1 3-1-5-2-4 1-7 10-4-2 1-5-5-7 3-7 3 0 4-5-5-6 7-3 0-3 8-7-1 5 4-3 5 11 6-1-2 5 5 7 15 1 3-3-10-2-8-7-16-36-3 7 0 6 3 3-9 0-12 8-13 3-10-10 1-5-16-9-2-12-5-1-3-7-6-4 2 1 0-3-4-5 6-1 8-12 3-1 5 2 2-1 4-10 15 4 4-1 8 13 5 20 6 2 4 10 2 1 2-3-3-9-6-6-1-3 5-15 1-7-6-1-3-5-4 3-7-3-2-4 4-7-11-4 2-8-2-3-4 1 10-10-3-1 2-5 8-2 0-4 10 4 5-7 14 3 6 8 8 3 6 7 2 8 0-6 5-11 7-6 1-11-2 0 0 6-2-5-11 12-11-3 1-3-3-2 7-12 13-6 12 4-3 8 3 7 1-1 4 6 11 4 3 8 4 0 9 14-2 10 4 1 4-13 18-1 3 6 3-6 4-3 36-7 8-6 5-11 8-4 2 3-6 8 2 2 12-7 9 7 12 1 4 4 7 17 6 7 1 11-2 10-13 11-3 8-4 0-10-7 0 11-3 3-7-5-3 0-2 13 3 5 11-9 6 7 10 0 1 5-6 3 6 6-1 11-3 2-5-4-19 10-4-1 0 2-5 1-6 6-3 9-22 25-3 6-8 10-10 5-1 3 4 4-2 5 2 5-2 15 2 3 2-10 9-15 12-12 2 2 5-4 21 3 25 17 2 6-2 0-2 13-9 3 10 2 3 3 3 12 4 1 4 12-11 13-1 12 3 2 6-2 9-13 15-8 3 0 4-5-1-3 5 0 2 6-5 6 8 12 0 11 3 6-2 6 4 0zM3367 977l2 17 5 9-1 2-9-7 0-15-13-18-2-1 1 6-6 0 5 11-2 8-2-1-2-10-3-2-2 6-5 1 5 3-6 3 2 2 4-1 9 7-2 2-12-1-2 3 10 7-7 4 1-3-6 2 2-4-4 1-3 8 3 1 1-3 1 3-3 3 1 4 3 2 7-11 3 3-4 3-3 7 5 3 1-8 8 21-2-1-2 4 6 1 2 2-2 3 4 4 1-4 2 5-10 7-4 0-11-11 0-11-4-3 1 4-5 8 3 6 6 7 1 13-2 8-3-2-41 5-2-2 3-3-7-2 2-7-3-3-4 4 0 8-24 3-2-3 2-10 7-13-1-5-13 21 4 9-3-1-3 2-7 1-38-11-3-6 2-18-2-6 2-3-7-10 8-6 22 3 2-2-15-6-5 1-3-4 7-3 3-5-15 3-12-13-2-2 8-6 2 2-5 3 4 3 2-1 1-3 4 1 4-3-4-3-3-8-8-1 0-2 38-1 2-3-16-3 5-2 9 3 5-3-17-6 0-2 25-2-1-2-5 1-5-2 0-1 19-6 2-5-10 0 3-5 0-4 47-3 3-3-1-3-41 5 7-4-37 4-3 3-4-2-7 3-4-2-28 5-4 2-13 4-2-7-3 0-34 9-8-2-11 1-14 8-1-2 0-7-5-2 3-6-7-11 4-4 4 5 6 1-3-5 2-2 0-7 7-2 1-3-2-1 2-3 17 2 6 7 6-1 0-1-5 1 0-8-6-2 9-8-2-3-12 1-1-5 8-12 23-5 6 11 12 11-2 9 2 2 8 5 8-8 9 0 4-5-7 1-1 3-16 1 2-8-1-8-2-2-5 0-2-3-1-12 11-10 6-9-6 3-16 1-6-9-1-17 10-16 11-5 10-8-22 5-3-3-13 0-3-4 6-4 1-4-1-3-6-1 8-5-2-6 6-1 2-3-3-4 0-6 13-8 20 7 15 25-5 18 8 4 6 5 9 17 0 3-6 6 17-5-2 5-10 3 14 5 8 23 5 3-5 8 3 1 5-3 2 12 5-7 8-1 2-4 4-2 2-4 3 2 5-3-3-3-18 6-2 2-2-4 1-7-4-1 0-4-3-1 3-6-4 0-2-14-4-8 5 1 2-5 20 10 15-8-15 4-14-16-10 3-15-11-1-4 4-7 19 4-7-8 2-2 6 7 8 3 3-2-8-3-1-2 5-3-6-2-6-8 3-4-6 2-4-4-18 0-12-23-1-6 14-4 1-2-1-5 22-16 3-1 21 11 6-6 5 1 4 6-2 2-5-1 8 3 10 20 2 1 0-3 5 1 1 3-7 6 1 5 4 7 4 3-2-14 4 3 4-4 2 8 4 0-2-3 2-3-1-3-5-12-3-2 2-13 7-5 3 1 4 9 1-7 10 0 2-4-2-2 3-1-4-4-6 3-5 0-3-6 21 1 0 12 13 9-6 1-6-4 1 6 9 5 2-3 3 7 14 4 7 7-2 5 1 10-4 5-3 16 3 3 0 8 8 10 2 8 0 10-5 12-5 23 4 26-6 14-15 11 14 5 3 5 10 2 2 4zM2940 895l-2 7-4 5-4 11-12 6 1 4-6 3 7 3 1 4-9 9 1 11-6 11-5 2-6 8-5 10 5 7-5 8-7 1-5 6 0 2 3 5-1 4-44 3-17 14-13-2-4-4-11-4-7-11-1-9 5-11-3-6-1 10-3 4-5 3-5 1 1-1-1-2-3 1 1 9-5 4 3 4-27-2-6-7 0-5-12-8 16 5-2-14-2-4-9-6-8 4-3 6 2 3-6-1 2 3-5 0-18 5-3 4-1 4-13 7-16-7-7 2-6 5 0-4-5 2-7-7-7 3 4 6-2 2-18-4-1 7 1 8-2 4-10 2-7 6-5-1-5 6-4-1-6 3-4-1-8 5-4-3-18 10-36 1-14 4-34-7-22-12-12-10-18-35-7-19 0-7 3-7 15-8 17-5 9 1 5-2 15 3 10-2 5 6 3-3-6-7 8 0 8-8 19-4 5 3 10-1 27 6 14 10 7-3 5 1 8-7-1-3-3 2-1-3 3-2 7 4 8-3-3-6 2-1 3 3 1-3 7-2 9-6-1-3 5-5 6-2-1-4-7-7-8-1-5 9-7 6-7 2-6-3-2 2 3 3-6-2-2-9-12 8-7-5-17 1-4-2-1-6 11-6 1-4-4-1 4-2-2-6-5 4-1 8-8-2-1-6 5-8-3-7-8 14 1 6-3 8-10 4-12-1-1-12-8 12-13-4-11-1-2 2-12-3-3-5 7-14 18-5-3-2-10 3-2-1-1-3 17-27 2-3 12-2 18-7-1 1-6-3 0-4-3 3-22 3-3-24-6 13-1 10-11 19-7 7-5-5 1-10-6-6 0-4-7 6-1 3 3 0 6 5 1 18-5 9-11 12-35 11-5-2-5-10 3-14 5-5 2-19-3 7-11 7-2-1-8-14-1 4 3 4-3 17-6 8-6 3-3 0-9-10-3-8-10-12 12-4 5-6-16 0-1-3 9-8 3-10-13 1-4-1-11 9-6-1-6-12-5 1-21-21-4-15 6-9 5 0 4-9 21-15 7-2 39 16 4-1 11 7 6 1 31-13 18 4 4-10 10-5 6 0-1-4-20 5-18-4-5 3-12-1-10 4-55-21-1-2 2-6 33-29 57 12 4-5 8 9 37 6 4-1 2-5-1-2-44-11-3-3-24-3 0-2-2 1-21-15 1-5 4-8 6-1 8 3-1-9 3-2-1-2-7 0-1-5 10-15 4 0 4-6 22-2 10 5 4 5 8 4 11 3 18 13 5 1 5 5 9 0-1-3-5 0-8-5-1-8-10-10-24-9-4-5 1-8 6-6-1-7 28-14 25 4 10-6 8 3-5 5 16 3 11 14-2 15-2 5-4 1 0 3 2 1-3 5 3 15-7 6 3 8 6-2 8 3 9-4 7 1 6-4 6 3 3 3 9-2 5 7-1 7 4 1-1 3 7 2 7 11-8 9 1 16 1 4 12 9 9 16 4 3 0 7-3 2-17 1-8 4 2 4-6 2 3 3 9-5 2 2-4 2 4 4 6-3 21 4-3 5-5-2 5 8-2 10 3 3-9 24 1 8 2 2-3 5 2 7 14 2 9-4 19 2 4 4-1 5 11 3 8 0 53 25 5 6 2-12-5-6 3-3 7 4 0-7 5-6-3-13 7-2-7-4-1-4-4-1 2-4-2-3-14-10-2-4 3 0-14-6 4-5-3-4 4-3-2-3-5 2-2-2-4 3-6-12 5-3 17-2 7-7 9-2 3-3-2-3 3-1 5 1 2-2-5-5 1-4 5-2-1-3-6-10-1-9-7-3 2-6-8-6-5 9-7-20-11-8 6-8-1-13 3-7 3 1 12-2 7-6 12 1 5-5-1-2-6-1 7-8 0-5 6 3 1-6 6-1 8-19 10-6 2-6 8-5 9 1 5 4 5-3 3-6 4 12-4 9 7 2 2 9-3 9-7 8-3-3-5 1 0 9 5 11-1 4-5 4 5 2-5 6 4 6-6 2-3 4 1 3 3 0 10 7 2 9 3 2-3 3 4 12-2 1-2 4-3-3-2 3 0 3 6 5-2 3-15 4-3 9-5 6 3 3-8 9 8-1 9 4 8-3 7 2 7 8 3 8-2 7-9 7 2 4-3 2-6-1-4 8-4 3-5 8 0 4 3 2 3-1 15-18 20-3 8 2 3 4 4 1 1 3-6 9 1 6 5 6-5 4 3 5-2 9 1 14 1-11 5-14 8-5 7 0-2-3-10-5 0-3 6-27 17-17 15 2 27 21 6 13 4 19-2 24-3 3zM4367 978l10 13 7 2 0 5-22 17-4 6-17-7-2-12-4-4 3 10-2 4-4-3-4-9-3 7 5 9 16 5 2 7-5 6-1 4 9 7-3 5 3 12 3 0-2 9 1 3-2 2-11 1-4 7-33 5-11 6-5 9-5 7-4 1-7 12-17-1-11-5-11 1 0-7-3-5-2 4 0 4-6 8-6-2-2 1-11-4-17-23-3-14 3-10-4-3 0-5-2-2-5 2-11-5-10-10-3 4 4 10 14 11 1 5-2 22 1 19-6 9-4-1-21 6-4 7-6 3-15 2-6 3-5-4-8 6-4-1-7-13-3-16 1-7-4-5 1 5-3 9 7 22-2 6-5 6-9 1-2-2-13-35-4-3 0 6 9 25-6 11-30 8 1-15-7-9 1-3-2-3-3 5 2 16-6 10-4 0-14-8-8-10 0-6-3-1 2 16 14 15-18 4-7-10-1 8-12 4-5-3-3-9 4-5-6 3-2 12-10 7-3 0-3-3-2-10-6 10-11 2-3-1-3-6-5 7-16-2-5-16 1-12 4-16 0-12-2-2 7-4-11-2 1-9-7-15-2 2 3 12-3 5-1-8-2 1-4 17 1 14-3 11-3-2-4-24-12-11 6 12-1 14-13-7 12 15-1 18-6 5-8 0-2 8-8 2-1-2-6 5-6 0-7 3-6-13-5 8-16-9 3-6-9 6-6 0-10-11-3-12 2-5-7 3-3 9-7-3 1-8 6-5 6-17 0-10-2-2-3 2-13 30-4-2-3 5 9 24-11-1-2-15-2-4-2 4 2 3-1 9-8 2-11-8 4-7-3-3-9 1 0 5-4-2 5-6-13-8-3-5 2-24-5-6 1-5-10-15 1-8-2-1 4-5 6 1 2-3-6-7 3-4-1-1-11 4-7-7 1-3-7-6 2-8-1-9 2-10 5-8-8 0 4-17 9-23 6-3 4-7-4-6 3-8-10-19 3-14-2-13-3-4-4 0-8-6-3-8-4-1-2-7-3-3-4-26-5-7-2-10-7-5-7-13-1-11-4-5-4-1-4 2-15 15-4 0 2-3 0-3-3 0-4 9 7 6-4 2-7-4-12 3-6-6-21 3-4-3 0-6-4 0-5 10-8 3-3 6-6-3-11 0 1-14 4 4 10-5 3-5 8 0 2 5 2-4-16-9-3 4-5-6-8 4-1-5 4-3-3-1-7 4-13-4-8-8-7-14 2-4 16-2 9-18-10 12-2-3-5 3-5 0 2-6-2-2-6 1-5-8 1-3-7-1-6-13-9-3-5 3-5-2-3-3-2-5 4-1 3-6-3-3 1-6 7 5 4 9 6-4 7 5 2 1 3-3-4 0-6-5-4 1 4-2 0-5 3 3 6-3-14-7-4-6-6-1-1-13 4-3 2 1 3-3-4-4-4-1 1-2 16 3 0 3 5-7 6 1 1-4-3 0-1-4-3-2 19-3 11-6 5 3 12 0 12 13 9 2 3 4 21 1 3 11 7 0 4 7 6 0 7-11 13 4 6 12 16 18 1 6 3 0 1 7 1 8-4 12-2 16-9 15-8 9 5 11 3 1 2-4-5-1-1-3 4-6 7-4 7-18 6-9-2-5 2-2 7-1 13 7 8-6 8 5 7-6 4 1 7-11 28-8 27 10 7 11 12 5 2 2 2 5-1 5 3 4-1 4-8 3-14-5-4-7 0 6-3 3-4 0-11-7-11 3 9 10 21 0 2 3 17 3 3 5 7-5 61 19 6 11 0 5-3 0-2 7-3 3-56 6 2 3 18 2 2 3-2 2-8-3-49-8-4-6-20-8 18 11 1 5-4 3-3 6 2 1 6-5 30 7 1 2-3 2-2 6-4 1 0 2 8 2 8-9 19 4-4 9-43 2-3 3 3 2 6-2 3 3-7 3 6 5 1 6-10 9 2 15 2-3 1-11 6-6 6-17 6 1 1 3-3 3 2 2 8-7 6 2-4 7 1 9 9-17 4 1 4 6 4 0 2-16 4-2 2 2-1 7 6 1 4 8 6 6-3 13 0 11 3 1 2-7 6-6 0-3-3 1 0-2 5 0 12 11 6 2 3 6-2 29-8 5-13 0-2 7-4 2 3 2 6-5 3 4-1 2-5-1-2 3 2 2 7-2 6-8 11-1 8 21 8 4 0 4 3 3 9-2 0-10-11-26 6-9 0-7 1-2 9 5 16 20 6 2 2 6-5 5 4 6 13-19 11-8 4 2 4 9 8 6-5 10 7-2 2-10-5-6-2-7 5-7 1-6 6-2 9 5 4 9 17 14 11-2 13 9-2 6-9 9 11-3 10-10 11-4 10 2 16-2-4-3-11 0-8-7-12-2-2-6 6-6 15-7 5-10 4-2 0 8 5 0 3-3 9 1 0-1-5-1 1-3-1-3 5 0 0-7 5 0 4-4-2-3 13-2 13 5 4-4-9-1-2-9 19-8 4-12 8-4 3-7 0-3-5-2 9 1 5-4 2 1-2 4 5 2 8-3 8 10 8-1 4-3 3 2 23-22 14-9 67-1 2 4-5 23 2 1 4-1 10 2 25-12 6 4 4-1 17 7 1 8 6-2 2 2-1 4-16 14-1 4 38-12 5 3-4 2-1 3 7 6 7 3 1 12-3 3 0 3 2 3 8-2-1 13-3 12-11 5 1 4-4 4 0 10-15 12-2 6-5 1 11 7 6 1-4 3 2 4 7-6 3 2 1-6 10-13 11 0 6 3zM3515 0l7 6 1-1-2-5 274 0-2 10-4 3-2 6 6-2 9-17 2 0 2 57-1 5-8 10 0 12 3 3 5 1 3-15 5-6 6 1 3 10 1-6 3 0-2-4-4-5 3-6 3-3 12-1 13 16 1 4-3 6 6 8-5 6 5 4 2-1 2-13-2-21 3-5 3-1 6 7 12 26 8 11 9 8 6 9 3 8-10 10-3 9-4 2-4 6-4 1-2 3-31 23-1 5 0 15-5 5-9-12-3-9 0 16 5 15-2 10-10 16-6 31-4 6-11-12-8-22-1-21-2-12 6-11-2-4 3-12-2-1-1 2-3 16-8 2-2 2 3 42 7 24-8 4-1 4 1 1 2-3 9-1 2 2 7 12 1 9-4 17-8 4-17-30-10-1-1 2 4 13 12 28-4 21 0 30-4 6-9-4-10-16-7-16-15-20-8-14-9-23-3 0-2 4 3 18 5 15 9 8 11 24 9 26-4 3-4-3-4-12-9 1-8-17-5-4-9-2-8 4-8-3-2 3 8 7 10 0 2 2-2 8 6 11-3 10-11-1-13 3-14-6-19-2-12-11-4 3-3 4-4-3-4-12-6-1 1-3 6-3-3-4-7 6-5-1-5-5-1-6-11-8-6-13 1-6 4-1 0-3 14 3 3-5-4-1 1-2 4 2 26-8 9 4 0-8-4 2-40-10-7-5-5 3-2 4-10 4-3-1-9-12 6-6-2-2-7 2-12-19 2-3 9-1 17 9 4 0 1-6-22-15-14 2-3-11-5-4-10-18 15-13 13-3 7-22 4-3 20 5 4-5 9-1 10 3 17-3 20-8 34-8 6-7-2-2-14 3-12 1-12 5-21 3-8 4-23-8-3-4 5-10 18 1-2-3 1-1 4 4 6 0 9-8 7 0 13-5 1-3 0 2 0-8-24 8-4 5-13-2-10-3-3 1-4-4 6-7 7-4-2-5-13 2-9 8-5-2-5-13-2 4 6 16-3 5-12 6 6-16-2-7-2-1-7 21-6-2-1 6 2 4-12 14-4 0-5-5-2 2 2-14 12-13-10 1-15-7-1 9 2-1 3 4-6 6-17 11-2 6-9-3 1-8-2 0-3-5 2-1 2 3 2-4-5-3 1-9-4 1-1 5-14-7-1-6 4-3-4-7 3-6-1-7 5-4 35-11 15-17-1-10 2-9-3-2-1 7-7 2-1 7-3 1-3 5-17 8-25-1-11-19-4-1-1-14-8-7 4-6-2-1-4 4-2-1-1-7 3-4 5-1 1 6 4-5 6-1-3-5-13-3-4-13zM4285 0l-20 2-4-2-6 2-3-2-6 2-3-2-49 0 3 3 13-3 28 0-1 4 4 7 11 3 1 4-8 5-4-1-24 7-12-9-6-12-3 5-5-1-1 2 17 23-2 2-24 1-4-3-4 2-2 5 11 4 7-3 13 5 3 2-5 6 25-15 12 0 7-3 3-4 13 5 35-11 8-6 14-2-2 9-7 3-1 3 4 3 4-2 3 2-2 2 1 2 5 1 7 8 2 9-13 2-10 7-19-3-11 2-2-4-4 1-2-9-3-4-10-5-34 15-9 1-38 12-1 6 2 2 5-6 43-6 10-4 26-3 0 3 3 1-1 7-9 3-13 1-9 7-8 3-11 14-7 0-6-6-13 0-31 13 2 1 38-10 9 4 2 4-7 13-2 19-1 19 2 4 3-3 0-17 7-27 34-27 42-1 3 2-1 10-16 10-5 10 1 4 3-1 3-8 16-5 3-5 19-4 17 1 4 6 3-4 2 6-4 5 6 0 2 2-2 6 7 5 0 3-3 2 3 8 0 3 3 3 4-2 6 7-6 3-6 14-6 1-7 8-48 9-5 9 1 2 15-8 7 1 5 7 47 5 6 7-1 7-11 4 1 13-4 13-27-2-6 6-12-2-10 11 0 4 3 2 7-1 6 3 14-2 6 3 25-8 3 6-4 34-5-5-13-4-8 10 0 10-8 6-4 8-8 0-6-6-32 12-18-8-1 5 2-1 3 3-7 8-1 6 8 7 7 0 2 4 9 3 5 11-3 8 5 5-3 6 3 2 5-3 6 8 4 0 3 3-8 14 4 9-1 10-7 6-2 6 4 5 0 4-10 8-9 15-3 0 1-15-2-1-3 2-4 15-5 7-25 1-9 4-4 8-11 2-5-2-4 3-20-4-14-8-2-4-9-1-5-3-7-10-10-4-2-8-4-2 2-3-3-3-9-4-4-10-4-3 1 8 3 7 6 4 10 14 1 19 15 10 13-3 4 9-1 2-29 14-15-2-2 4 16 7 5 15 4 3 3-1 4-9 5-3 15-21 37 3 4 2 8-1 2 1-1 4-3 6 1 9-4 11 2 1 10-29 11-15 14-3 5 3 5 0 11 7 2 7 5 6-9 31 1 11 15-3 2-4 6-1 2 2 0 19 13-1-4-11 5-2 2-4-2-12 6-6-2-2 0-4 13-9 14 13 1 7 5 4-1 6 11 7 0 11 4 9 0 9 4 5-4 8-7 2-3 17 5 7-9 9 1 7-6 3-4-1-4-5 0-5-3-7 1-4-10 2-1 32-9 10 2 4-3 5 2 14-3 2-11-2-22 26-6-2-2 1-8 12-9 2-1 8-11 1-2 7-5 5-2-7 4-9-8-3 7-36-2-10-14-12-6-2-6 2 0-8-3-6-5 20-7 4-20 0-8-4-1-2 2-13-6-6 10-11 0-7-16 17-5 0-11-11-12-18-8-6-2 2 15 16 1 7 4 6 8 8 5 0 13 8-5 7 0 5 8 16-5 10-26 8-3-5-15-8 0-8-7-18-17-17-3-8 1-8-2-1-4 12 2 6 16 17 5 15 3 4-1 9 4 5-4 6-23-1-5-8-5-2-12-12-5-17-11-5-1 3 7 6 1 18 6 10-1 9-16 6-9-3-5-4-8-18-6-4-2 3 1 12 5 13 5 7 31 13 1 5-40 14-4-6-9 3-5-4-11-4-7 1-8-3-11 2-7-2-4-4-3-13 1-3 7-7 1-4-2-4-10-7-10-11-3 1 20 22-15 13 0 29-7-4-15-2-3-13-13 0-2-2 1-10-7-7 1-9-6-6 1 18 6 7-1 12 6 4 1 5-3 5 6 5-1 1-9-3 2 4-3 4-4-1-4-4-5-12-2 2-1 10-25-3-2-2 3-8-5-5 4-6-1-7-4-5-2-10-5-6 1-9-5-16 2-9-2-10-8 26 8 15-2 8 7 4 2 7 2 9-6 16 2 6-3 2-2-3 1-13 2-3-5-8 2-8-5-8-1 8-2 2 1 4-2 8 3 9-4 11-6-1-2-7-4 7-4-1-4-6-9-8 0-10-3-7-4 8-7-7 2-3 1-9 7-10-2-11 3-2-5-7-5-20 3-5 21-19 0-6 13-8 7-14 6-2 0-5-7 1 11-9 8 1-1 3 2 1 12-8 5 2 4-3 6 8 5-3 4 0 2-2-6-2 3-11 13-5 7 5 3 5 4 1 2-2-6-6 13-4-3-2-7 3-16-5 0 4-2-1-2-2 4-7 9-7-4-2-9 2-4-6 6-9 2-2 6 1 4-4-1-1-13 1-10 9-16-3-2-3 0-6-5-8 5-12-4-11-7-3 0-5-4 0-16-13 0-20-4-6 2-1 0-6 3-3-7-10 4 1 2 5 3 2 37-23 16 1 9 7 10 2 13 8 8 12 5 3 16 42 4 8-1 11 11-11 0-3 2 3-1 5 7 8 19 1 14 11 15 2-11-17 2-5 10 2 14-6 30 6-3-8-16-6-3-6 1-3 8-1 10-13 1-9 10-30-1-6 3-4 1-15-1-2 4-8-1-13 3-7-3-5 3-3-7-12 4-6 5-1 0-9-8 2-6 6-3 8 1 8 5 13-7 12 0 12-4 9 0 18-4 9-1 15-9 18-9 11-1-5-8 3-12-3-20 6-4-4-2-8 7-11 6-16 0-7-4-6 2 3-1 13-15 20-4-4-16-8 1-9-5-5 6-5 0-11 5 0 4-6-3-3-3 5-10 6-5-5 2-10 6-4 7 1 7-6 2 1-1 12 7-17 15 2 2-2-12-5-30 9-9 10-2-2-1-6-7 0-2-4 0-3 23-29 7 4 10-1 6-9 9-1 1-3-13 3-5 6-6 1-12-8 2-13-2-4 9 1 8-9 10 0 10 6 7-6 0-2-9 2-10-4-14 1-5 5-3 1-2-3 3-25 9-6 0-2-3-3-2 5-3 2-5-5-2-30 4-19-2-2-5 18 1 12-3 10 4 16-3 8 2 5-14 43-1 0 1-2-31 17-3-4-1-17 5-3 6-16 1-23-3-9 0 9-5 10 0 11-5 11-2 3-3-3-7 0-9 22-33 2-2-3 4-9 14-7-9-5-6 5-3 0-2-3-5-44 12-26 13-2-3-7-6 4-4-5 4-13 0-14 11-23 5 1 19-10 11-1 14-14 4-8 4 1 5-3 15 8 41-1 10 9 11 2 9 9 17 3 12 17 12 6 3-6-1-3-14-11-5-7 4-4-1-3 11 1-2-7-4-1-17 10-6-7-7-1-3-4-5 0-4-6 2-4 9-2 25 0 2-5 12-7 10-2 2 2-2 2 2 1 2-11-6-5 0-13 5-17-4-4-11 14-5 24-15 10-20-8-29 8-13-4-12 4-12-11-11-3-2-3-1-8 9-14 7 1 7-1 6 5 0 5 5 6 22 0 3-6-3-2-4 5-7-3-3-6-11-4-4-7 3-8-3-5-1-1-4 10-8 0-15-46-18-14-2-5-9-16 0-5-14-12-13-4-8 4-25-9-3-14 4-1-4-6-2-10 176 0 0 5 4 4 10 0 2 10 3 4-1 4-4-3 0 3 6 3 5-12 3-1 34 8-4-7 18-15 5 0 2-3-21 0-16 10-20-10-7 3-1-3zM6500 1223l-4 12-7 0-5 5-8 4-9-5-4 0-16 9-17-4-2-6 1-3-4-1 1-2 7-1 7-8 15-8 4-11 4-1 13-11 0-2-10 7-6-1-7-21 4-5 1-5-10 14 0 5 3 3 3 11-2 10-3 3-4 0 1-10-1-5-3 1-5 15-2 1-3 0-2-16-3-4-6-1-3 0 0 3 6 8-7 8-11 4-3 5-27 15-10 0-2-5-8 3-12-4 1-3-3-4 1-6 7-4 5-8 12 3 7-3 8 1 1-3-13-2-5 1-9-3-14 7-10 0-8-7 2-5 5-4-8-2-6-6 2-9 6-6 4 1 28-11 1-2-8-2-16 8-24 1-11-5-14-15-4-9-1-9 4-7 4-17 5-8 29-15 12-2 19-11 14-2 4-2 26 2 16 7 29 9 36-8 7-5 15-4zM2425 2725l7 5-3 3-15-2-2-2-2-18 3-10zM2372 2617l-3 9-9 4-2-2-4-15 3-3-1-3 4-2 6 7 5-2zM3293 2705l6-6 3 2-1 11-8 9-8 3-2-5 2-8-3-3 9 0zM2413 2530l-7 14-13-2 7-14 10-4 3 1zM2257 2458l14-6 3 3-5 8-15 3-7-1-7 2-2-1 10-7zM2142 2377l11 1 2 3-9 1-7 10-7 1-3-2 0-6 7-5 1-4zM2223 2343l5 5 2 12-18-1-14-6 7-5zM2984 2349l1 8-5 9-11 4-1-2 2-4 5-3 2-4-1-3-5-1-2-4 3-6 5-2 5 1 3 5zM577 1254l4-2 3 7 7 4 0 5-5 2 5 3-8 7-2 1 1-10zM3379 2312l-14-24 4 0 4 7 7-2 12 1 5 7 9-4 3-4 5 18-1 9-3 4 0 17-10-5-8-17zM703 1303l1 3-5-1-1-7 14-1-1 5 3 2-3 1-7-3zM604 1222l4-6 10-3 7 4-15 9-5-2zM298 887l-2 6 1-22-7-27 4 6 5 25zM3312 2216l-2-11 2-3 6 1 4 6-2 6 2 3 6 0 2 4-4 4-6-8zM2250 1940l20 8-32-7-12-16 3-2 13 7zM67 351l-1-8-5-6 1-17-3-8 5 3-1 23 5 3zM1192 1362l3 6 0 9-2 2-1-2-4 5-3-2-1-6-3 5-10 0zM5277 3600l4 5-2 3-7 3-17 2-3-2 1-4 20-9zM5547 3044l5 4 3 10-3 6 5 8 2-1-3 8 0 3 4 2-5 3-5-1-10-22 2-6 5 0-6-9 2-1-10 0-2-3 4-10 6-4 6 5zM6372 2306l1 9 8-5 3 0 0 5 2-3 5 1 2 5-4 5 3 2 1 5-6-2-5-5 2 12-5-1-1-9-2 5-3 2-2-5-5 6-1-5-8-5-2-6 6-1 0-3 4 4 3-7zM4556 3030l-8-5-2-5 3-3 16-3 8 4 1 2-11 3-4 6zM4559 2456l-7-5-10 0-8-3 1-3 7 2 2-1-2-4 5-2 3 1 4 5 9-2zM5162 2255l-6-10 0-6 4-2 7 3 21 16 0 23-3 1-5-3-4-10 3-3-12-4zM4823 2340l-1 6-8 11-8 1 0-4-2-1-7 2 0-11 4 1 3-9 6-2 4-9-3-3-7 0 0-2-12-4 0-2 3-3 14-2 11 5 8-1 1 17-13-1-2 10zM5111 2229l-8-9 4-13 10-1 4 3 2 7 7 1 7 5-1 3-20 6zM5602 1967l32 0-19 9-25-1-20 5-4-4 2-3 9 1 8-5zM5558 1784l5-1 8 3 0 7-11 4-2 5 6 0 0 3-7 0-2 3-11 1-1-6 3-1 7-10-2-8zM3374 1590l-6-10 7-5 0-9 13-11 2 5-2 9 4 7 0 5-7 12-6-4zM4287 348l2 9-2 5-4 2-3 4-8-10 2-5 9-7zM3802 321l1 6-3 14 0 14-5 13-3-4-1-13 3-7 4-2-2-3 0-14 5-5zM6381 893l15 0 2 4-28 6-2-7zM5744 614l2 1 0-5 2 0 7 4 12-2 8 0 5 3 7-2 4 3-4 7 5 6-3 2-4-2-3 4-2-4 4-4-3-4-4 1-3-8-2 7-4-2-7 1-5-4-4 4-11-1 0-5zM5413 4932l3-10 5 0 2-6 7 6 10 21 0 5-2 2-5 1-2-9-7-13-7 5zM6286 3062l19 11 8 6 0 5-45-21 8-3zM6439 2773l8 5-2 13 4 7-7 0-6-4-8-16zM6321 2719l0 5 12 0-2 6 6 0-5 13-20-18 0-6zM508 1256l2 16-2 10-5-5-4 1-2-10 2-3 2 3 4-13zM586 1227l1 12-3 3-3-10-6-8 2-2zM6480 3978l10 10-3 4 3 0-5 8-3 13 0 4 3 3-1 3-9-4 0 9-2 1-4-2-2-26-15-11 12-9 8-2 3 1 3-3zM2377 2754l9-14 0 5-6 16-12 12-2-1 6-7zM2364 2743l3 6 5 2-11 9-2-17 2-14zM2387 2658l-6-4-4-8 2-1 6 8 2-4-3-4 3-4 7-1 3-3-1-2 6 0 0 5-3 13-7 10 1 9-4-1-3-10zM2391 2596l3-6 8 5 1 26-3 2-1-4-9 1 1 9-7 6 1-18 6-2-3-5zM2727 2465l2 16-4 6-5 2-11-1-17-16-10-23-2 0 9-5 8-1 17 5 7 7zM2960 2440l-3 26-2 3-9-4 2 6-5 12-11-11-6 0-5-7-6-1-10-12 8-1 17-13 5-13 4 0 15 11 5 0zM3080 2445l-2 8-7-1-7 12-8-12 4-2-1-6-6 3-4 7-2-1-1-9 2-18 1-9 3-2 1-4-3-11 5-4 2-5 12 3 3 2 3 4 0 9 6 8 6 2 2 4-5 3 0 6-3 3 2 11zM3099 2384l3 13-4 19-13-10-4-16 3-7 9-13 1 4 5 5zM3034 2289l1 2-3 5-5-3-4 11-5 3-3-3-1 6-3 1-3-3 3-2 1-6-4-6 5 1 5-8-4-5-3 3-7-12 4-8 5-1 3 8 5-4 0 4 7 4 0 6zM3426 2326l-4-6-1-8 5-7 3-19 7-1 4-6 7 2 0 4 4-3 20 24-3 29-6 3-4 9-14 2-3-4 3-2 0-9 5-5-3-15 2-8-2-6-5-5-6 1 4 20-6 15-1 9-2 4-3 0-5-4 0-8zM413 1024l5 16-1 7-4 1-6-8-12 3-2-1-1-7 2-8-6-2 16-3zM3104 2071l-8-3-13-13-2-6 2-15-2-8 2-1 7 6 8-4 4 10 5 4-2 1 2 2 5 1 5 7-3 2-7-6-4 1 6 11 3 17-2 2zM5354 3997l2-1 1 5-10 13 5-3 2 1-22 14-7 9-12 3 5-11-1-5zM5652 3450l10 11-15 8-28 2-8-3-10 2-16-6 10-12 5 0 5 3 3-2 7 8 22-10zM5173 3303l-1-8 4-6 11-3 0-3 17-7 6 1 0 2-6 3-6 22zM6186 2041l5 3-7 23 0 13-5 1-1 2 3 6-4 3-13-4 7-3-4-9 5-6-1-7 5-4-6-4 0-1 7-9zM4811 2386l11 7 0 7-12 23-4-1-10-7-6-24 1-4 16-6zM5123 2262l5-1 0 4-4 5 6 2 1 5-3 1 5 3-3 1-4-3-8 4-8-11-21-5-18-11-6-22 2-9-1-8 4-8 7 5 13-2 3 2 12 19 18 13 1 8-6 3 0 3 2 3zM3855 2353l2-2 2 3-3 5-7 4-4-9 0-4-4 7 2-8-3-2-1-2 3-7-2 1 0-11-7 19-1-15 2-5 6-4 7 4 10 17 1 4zM3874 2339l-1 8-2 2-2-2 0 5-7-7 0-6-9-6-1-8 9-9 2-5 4-2 5 4-1 5 2-1-2-7 4-5 2 9-1 5 4 2zM5532 1812l-4 3-30 0 5-6 4-18 3-4 12 2 3-5-11 1-3-2 0-4 4-3 8 4 5-1 5 4-3 18zM4768 2092l-3-13 7 2-1 3 3 2 3 0 1-4-7-12 5-2 0-4 3-1 12 5 10 13-5 11-1 7-13 9-13 21-9-3-3 1-6 12-3 4-3-1-3-4 1-6 8-16 4-21 6-3zM4100 2159l-14-7-3-9-8-7 4-3 10 0 6-4-4-3 2-5 10 8 15 4 11-8 4 1 9 13 1 5 4 2-3 7-20 7-11-3-7-5zM3368 1501l1-4 13-8 6 3 2 4-3 11 2 0 5-6 5 13 0 10-6 16-8 7-13 0-7-14-3-19zM3339 1206l-3-5 2-6 8-5 1-6 5-3 2-8 8-1 6 8-7 18-7 1-9 10-3 0zM3479 1184l6 15-6 5-21-8-9-11 5-3 3 2-1-6 3-4 8-2zM3413 997l-5 0-2 2 4 5-2 3-12 7 1-4-7-5 3-4-5-10 1-3-2-6 20-14 2 3 13-7 1-11 2-5 5 2 8 10 5-1 1 2 0-1 6 11-2 4-5 3-1 4-8 11-11-15 0-6 3-5-4-2 1 3-7 8 1 16zM3527 879l4 23 6 12 1 10-1 2-19 4-7-8-2-23-4-11 3-3 10-3 7-7zM4334 730l6 3 2 8-12 22 0 6 3 6 19 11-1 3-8 2-1-7-3 2-9 1-7 8 6 3-3 9-3-5-6 1-2-8-4-1-3 3-3-4 6-7-1-10 3-4 2-10 6-8-1-6 4-6 2-10zM3188 731l-9 3-17-8 14-10 12-2 4-5 4-2 5-9 18-3 18 6-5 5zM3767 702l0 9-6 6-1 11 3 14 8 9-7 5-5-6-1 8-1 1-5-2-8-7-4-11-18-29-1-13 2-4 9-8 17-5 7 5zM2527 538l-2-2 4-7 15-8 10-1 9 4 3-2 17 4 12 18-2 14-15 11-6-7-28-11-3-4zM3156 472l2-4-3-5 0-12 5-10 29 1 4-2 22 17 11 22-2 4-9 1-8-4-5 2-5-3-4 6-8 4-18-6zM3151 354l4 4-1 11-14 16-8-2-1-7 2-7 11-13zM6339 865l15 1 8-3 1 8-12 10-6 2-8 9-5 0-6-5-7-12 4-6 5-3zM6207 943l-10-2-6-10-4-41 37 17 6 6 4 8 1 9-8 10zM5878 756l-10-2 1 5 8 5-6 1-2 7-8 3-8-5 5-5 3-12-4-2 0-3 6-4 4-7 3 3 1-6 3 0-1 4 7 12zM5891 766l-5 4-3-4-1-7 4-10-8-13 4-6 2-7-1-5 5-8 9-1-1-2-8 1-3-2 1-2 14-5 3 1-1 10 5 8-3 10 1 6 3 6 0 7 6 7-1 2-6-4 3 16-7-4 2-9-7 4-7-4 2 8zM4586 346l7-6 4 4 0 4-5 5-1 4-3 2-2 4-19 7-1-5-6-1-2 2-14-3-4-3 0-4 6-7 0-3 5-2 3 2 2-2 20 0 2-3zM5216 4293l2-10-3-2-4 10 1 7-3 0-1-2 3-21 6-10 3-3 4 4 3-4 5 3 4-1-4 13-5 5-1 6-5 4zM2309 2543l13-2 1 5-9 3-4-1zM1917 2402l3 3 10 1 3 4-7-1-18-7-3-6 7 0zM1975 2413l13 2 2 5-5 1-19-4-5-4 2-1 12 6 3-1zM2160 2485l29-14-10 13-6 0-12 3zM3169 2617l-2 12 4 3-5 5-7-18 2 2 6-6zM2277 2449l22-13 7 0-4 6-6-1-3 7-11 6-4 0zM3081 2542l-2 19-2 2-9-11 7-2 3-4 1-5zM2238 2348l9 2-3 4-11-2-3-3-1-7 9 1 2-1zM1983 2254l3-1 7 4 5 5-4 3-12-8zM1974 2236l3 8 1 5-2 1-5-17 2 0zM1965 2181l3 0 7 5-5 3zM2952 2227l-1 10-4 3-3-1-2-6 2-9 6-1zM1342 1583l-6 5-3-5-3 1 2 4-2 0-3-3 7-6zM2163 1915l8 3 6 7-16-4-2-4zM3071 2107l-3 6 0 5-2 1-5-10 2-6 5 0zM1932 1788l3 2 1 6-2-3-10-4-3-5 1-4zM1964 1787l7 4 1 3-7-3-6 2-11-3-2-3 5-3 5 4 6-2zM1933 1773l9 1 4 3 1 3-3 1-14-5-1-3zM1992 1791l5 3-7 4-12-6zM1911 1761l9 5 2 4-3 1-6-4-16-4-3-3 0-6 6-2zM1483 1204l-2-3 2-2 2 6zM2488 1486l1 5-4-1-2-7zM2497 1482l2 4-8-6zM2504 1476l2 2-2 3-7-4zM3789 3902l3 2 11-2 0 2-10 9-3-1-6 2-3-1 7-7-2-3-8 2 5-5zM3757 3904l4-6 4 3 10 1-2 3-12 4-6-2-1-2zM5290 3596l10-4-1 6-1 2-3-1-4 8-6 0-7-11 3 1 4-3zM3857 3843l1 5-11-9zM3905 3832l9 0 7 4-17 1-12-2-2-4 3-2zM3945 3647l2 3-1 4-9 2-6-12zM3939 3638l-2 3-5 0-7 3-17-11 21 5-3-5 3-1 4 1zM3857 3622l18 10-12 1 2 3-6-1-3-7-6-3 1-3zM5712 3173l3 6-2 1-4-4-3 1-3 6 6 1-4 6-3 1-7-4-9 6 0-1 23-20zM3702 3564l1 7-8-2-5-6 10-1zM4825 3345l-8-1 0-4 3-4 10-1 2 4-1 2zM5594 3095l10-1-7 7 2 3 0 6-4-2-4 4 1-5-5 4-2-7 6-2 1-2-6-8 7-2zM3883 2378l3 3 1 12-2-2 0-4-6 2-3-6 0-11 2 6 4-5 2 0zM3741 2223l8-6 8 5-15 8-2-4zM3450 1561l4 9-3 7-3-3-4-10 5-4zM4210 757l-8-1 3-7 6-3 3 2zM3788 763l-2 2-11-2 5-7zM4062 727l-8-4-3-13 6 1 7 6zM5191 4365l2 6-3 23-3-8 1-9-4-1zM5559 4540l13 2 22 9-3 2-5-1-30-9zM5455 4500l27 13-32-10 2-6-5-3-3-8 14 11zM5743 4947l1 2 1 11-5 0zM5564 4948l-6-2 1-1 9-3 4 1-1 3zM5832 4859l7 21-1 10-10-38 3 3zM5799 4773l-2 2-4-3-11-19 1-5 11 10 0 8zM5594 4807l2 1-5 1-2 6-7 1 5-9zM5579 4785l-8 9-9-1 10-12 4-1 3 2zM5763 4720l-12-19 10 6 6 5 6 17-3 1zM5446 4465l1 2-2 1-8-1 3-3-1-2 3-1zM5411 4463l4 5-8-4-2-7zM6500 3999l0 14-4 3 1-15zM5204 4453l2 3-4 1zM5174 4320l1 3-4 10-3-5zM5188 4313l2 1-5 15-1-7zM6208 3627l2 2-2 5 2 13-3 0-7-13 2-10 4-1zM6012 3634l7-4 3 7-6 5-4 0-2-5zM5908 3538l15 3-8 5-10-5 0-4zM3737 4010l3 2-1 2-4-2-2 3-4-3zM5863 3521l11 2-1 4-14-3zM3753 3983l-1 8-4-3-1-8zM6348 3073l10 1 4 3-6 4-22-6-1-3zM6152 3078l13 6 4 6-18-5-6-4zM6161 3067l23 17-9-3-23-15zM6171 3050l9 9-4 2-21-19 6 1zM6486 2818l5 18-11-8-10-11 2-4zM5299 3212l-10-3-2-6 3-4 3 0 5 7zM5278 3204l-4-4 6-4 6 2-1 9zM6044 2612l1 8-8-5 3-13 4 3zM4059 3198l2-2 5 6-3 1-5-3-3 2-1-5zM4114 3174l6 5-8 2-2-1-1-4zM5958 2548l4 0-4 9-5 2-10 11-3-2-2-3 2-3zM6097 2484l1 4-3 3-5-4-8-15 9-1zM5977 2485l-2 2-5-4-7 1-1 7-7-5 1-4 5-3 9-1 5 2zM4407 2996l3 5-8 3-1-5zM4537 2981l-3-2 3-8 3 8zM4534 2971l-3 4-2-11 7 1zM4309 2925l4 0 2 4-5 1-3-5zM2011 2420l17 0 4 3-10 1-7 4-17-6 2-3zM2040 2377l7 3 2 3-8 4-2-4-7-2 4-6zM4651 2181l7 3 0 4-3 1-5-2-4-10zM2341 2521l2 1-2 8-3 1-2-1-13-17-3-6 1-8 10 11-1-5 5 3 3-2 3 3 4 5zM2312 2482l1 11-2 5-2 1-13-21 5 4 1-1-1-8 3-3 4 3 0 7zM3713 4018l-1 3 8 3-10 14-3-1-7-11-7 0-1-5 3-5 9 1 4-4zM6500 2876l-5 0-16-9-5-5-10-6 1-5-2 0-6-7-7-4-10-9 0-7 4-7-2-3 5 0 5 3 9 14 10 9 1 7 10 5-3 4 5 0 7 5 2-3 7 6zM4554 2916l-3-1 1-7 4-1 4 5 6 1-3 5 7-1 6 5 9-7 3 3-6 17-6 2-22-12zM3772 2239l-2 7-5 4-14-14 12-9 4 0 2-10 4-2 2 1-4 5 1 5-4 4zM5147 1630l10-4 2 1 4 20-13 10-14 17-2 9-8 5-20-21 5-3 4 3 2-4-6-26 8-10 4 3zM2693 1311l6-6 11 0 10 4 4 7-4 5-23 1zM2163 581l5 0 0 6-12 20-14 10-6-1-4-8 20-6 5-9 2-8zM3964 516l0-9-7-6-14 0 9-12 14-1 6 11 7 5-10 11zM6263 1100l-6 9-5 2-12-4-10-11 17-5 16 3 3 4zM6255 845l-2 11 7 14-13 16-17-2-23-19 5-16 34-22 13 5 1 9zM6172 839l-7 4-3-1-16-14 0-4 1-3 14-11 6-2 2-5 13-10 0 16-5 11 4 10-4 7zM5992 883l4-8 7-2 7 2 2 7 0 12-9 4-13-4-1-4zM5839 689l2-7 26-5 10 3 0 7-7 8-2 0-11-10 2 7-4 7-15-1zM5704 574l-1 10-3 4-4-2-4-6-12 16-5-3 0-6-4-2-2 5-4-1 2-13 40-12 4 2 2 7zM5594 474l-26 22-3 6-15 10-4 0 27-34 3-8 5-2 7 0 1 3 5-2zM4751 462l2 2 1 4-6 10-18 2-2-2 1-5 17-14zM4636 317l10-5 4 1-6 8-36 18-9-8-7-3 7-6 7-2 2-4zM5459 4950l2-2-3-4 1-6 5 7 5-1 6 9 1 7-8 0-3-6zM5394 4808l-11-11 5-1 2-11-2-2-3 4-2-3 2-12 4-10 7 10 4 10-2 7-6-3-1 3zM5205 4304l10 2 0 6-6 7-2 9-7 5-2-1 0-4 3-7-2-3 7-2-3-4zM5415 4939l6-2 7 7-2 16-12-1-2-13zM6467 3632l4 0 4 4 3 11-2 23 3 6 0 4-10 3-2 8-5 6 0 8-7 6-2 6-5 3-6-1-8-9-2-11-11-66 10-8 14-5 11 9zM6022 3308l4-1 4 3 1 6-2 5-10 11-21 5-10-2-2 6-5 1-4-8-7 1-5-4-4-10-9-8-8-3 3-3 10-2-1-6-3-1-10 6-12-4-4 1-2 4-8 3-4-1 3-4 8-2 2-3-17 2-6-3-1-3 46-9 35 2 14 6-2 3 12 1-3 6 11-2zM5261 3438l5 1-3 17 3 5-6 11-9 11-16 11-13-7-1-3-8-1-13-8-15-13-28-17 1-5-3-1-3-7 0-8 2-7 3-3 11 12 8-8 8-6 12 2 2-4 20-3 4 3-2 4 3 1 7 0 6-6 1 5 7 1-2 2 3 1 0 4 2 4 10 6zM5329 3368l16 0-6 10-3-1 3 4-3 13-15 0-6-4-8 4-25-16-9-1-2-5-14-3 0-2-7 1 3-3-5-2 10-4-1-2-12 1-1-4 5-11 9 1 9-3 7 3 2-3-2-2 48 12 1 5 11 2zM4412 3012l6-3 8 10-2 5 15 13 18 35 5 5-1 3 5 8-10 20-8-1-5-4-7-18-17-8-8-9-7-20-1-11-6-9 0-9 1-5 4-5 4-1zM4456 2985l-1-13 27 9 6 0 4 3 2 0 3-6 4 11 26 13 6 6 3 9-1 7-7 9 2 2 25 9 2 8 5-4 22-3 3 3-4 4 3 5-4 8-5 5-12-7-14 1 2-9-5 4 0 4 4 4-14-2-6 6-2-5 4-3 0-10 8-6-4-3-10 4 3-9-7 4-7 11-6-4-5 2-7-1 2-11-6-20-6-4-4-10-9-5-10 0zM5285 2339l1 15-78 29-15-2-10-7-19-19-7-21 7-7 16-3 1-27 13 6-1 12 4 4 9-4 19 1 14 4 4-7 15-4 8 1 4 4 1 8 6 7 2 7zM4194 2528l17 16 1 25 11 35 0 21-3 12-9 16-7-1-5-6-10-4-5-7-9-21 7-11-1-12-12-6-2-6 1-6 5-7-2-13 9-22 5-6zM4764 2271l-5 4-4 10-5 0-10-4-2-9-4-4 5-11 2-25 3-5 15-8 5-11-3-11 4-14 2-4 6 2 2-2-9-7-3-4 1-4 5-9 9-7 13-3 4 3 9 15-4 8 0 13-2 3-3-4-5-1 2 13-4 10 3 6-8 22 2 9-4 7-1 11zM4910 2102l5 5 3 16-7 12-6 16 4 7 6 2-2 8 3 4-4-2-3-4-3 0-6 3-5 6-10-3-13-14-4-9 0-13-6-13 0-7 5-6 9-6 7 5 6 1 14-5 4-5zM4651 2128l-7-2-1 3 16 19 0 7-2 2-20-4-3-17-2-1-4 16-4-12-14-8-20 5-3-1-2-4 3-15 6 0 6 3 7-1 6 9 4 1-4-6 3-4-7-2-6-8 0-3 3-4 8-1 1 3 7-7 2 0 9 8 0 8 4-8 8 3 10-10 4 1-1-8 4-3 1-5 11 2 1-3 5 0 5 4 1 8 4 0 5 5-1 4-10 17-5 4-22 10zM3240 1336l-6-3-4-10 3-3 18-6 6 2 2-1-3-7 11-4 5-5 15 1 22-13 27-4 4 5 1 6-11 20-13 8-9 13-32 8-3-7-2 10-10-1-3 3-12-4-1-3 1-2 20 4-1-5zM3018 1014l2 5-2 5-11 12-6 5-18 3-4 4-20-10-14-19-1-4 8-8 7-15 3-2-4-4 6-11 20-18 15 1 2 5 6 2 3 8 3 3 2 18-2 10zM3077 897l-1 3-23-3-3-4 7-5 2-3-4 0 4-5 11 1-4-5 2-7 4-4 47-13 7 6-1 2 5 3-1 3-6 4-16 3-9 19-6 5-4 1-3-3 0 4-2 0-1-3zM3100 850l-62 14-6-4-6-1-1-9 8 0 6-6 12 1 11-7 6 0 5-5 5 2 31-5 6 6-1 9zM2316 659l-6 7 0 3-6 3-5 6-4 10-27 17 2 4-29 11-4-3-3-6-7-4 5-3-2-3-4 0-3-5-6-1-7-12 9-10 26-13 14-11 5-1 3-5 10-7 19-4 7 3 10-11 13-2 0-3 8-4 7 0 7 12-15 19-10 9zM3036 832l-6-3 4-2-10-5-1 3-15-9-2-14 2-6 6-1 2-6 7-2 3 2 15-6 14 2 8-3 38-3 7 19-3 10 2 6-5 0 0 3-4 5-9 7-22 4zM3021 733l-2-7-4 3-2-3 2-7-4-7 2-6-1-4 18-11 17 1 4 8-9 14 1 2 8-3 2-6 4-3 4 11 6 3-3 9 9 8 7-1 0 7 8 3 2 9-19 18-29-1-3-3-22-3-1-3 5-6-1-5-5-2 4-5zM3755 566l1 7-6 12-13 16-4-1-11 3 0-7-27-14-13-18-4-40 1-9 5-1 8-9 27 5 7 8 21 21 3 5 2 20zM3047 577l-4 8-10 2-8 4-6-14-6-3-6 2-2-3 2-6-6-4 3-1-5-12 4-2-6-5 0-6 3-8-3-4-2 0 2-4-2-5 2-3-4-7 6-10-7-8 3-4 1-11-8-23 2-5 9-5 11 6 5 8 17 44 0 11-4 5-2 10 13 1 0 8 11 17-3 6 3 3zM2658 328l2 13-10 7-24 6-5-3-5-11-6-3-1-3 2-1 4 5 0-5-8-21-4-25 3-1 4 4 9-2 9-9 8 0 10-4 1 4-5 5 2 5-2 0 0 6 7-1 2 20 8 6zM3358 0l2 5-4 13 3 9 0 16-8 26-4-13-14-10 2-17-10-12-4 3-14 0-4-7 3-13zM5506 4960l7-4 6 4zM5127 2319l7 12 0 38 10 17 10 8 4 19 12 23 2 19-4 26-6 7 1 4-2 9-10 3-4 13-7 3-13 17-21 7-9 0-8 9-14 4-7 7-29 6-11-7-18-27-8-4-2-8-3-6 1-6-19-32-2-38 7-59 0-10 5-23 2-5 25-25 4-1 4 5 12-2 10-15 27-2 10 4 31 0 9 8zM4367 1293l3-5 0-10-3-11-5-6 23-11 8 2 16 9 2-1 2-8 5 4 20 1 15 7 28-8 6-9 5 1 37-14 20 7 29 3 9 7 7-1 5 5 1 4 12 10-1 5 4 5 10 4 3-3 9 0 1 3-2 2 3 4 13 10 0 11 12 7 17 1-2 9 3 0-2 5 7 6-3 8 6 4 10-3 6 7-2 4 3 4-1 5-10 10-22 5-5-1-5 3-33 6-8-4-39 9-4 3-4-1-27 18-2 6-25 25-13 6-12 0-21-11-8-1-5-5-21-34 0-17-6-7 2-6-5-10-6-2-7 4-6-3-7 2-14-1-8-7-1-9-4-4-3-21 1-4 7 1 1-1-6-3-7-8zM2849 338l0 5-8 15-7 4-16 2-6 4-29-2-4 3 0 7 3 5 0 9 15 2 3-2 10 5-5 18 1 11-8 7 2 5-2 6-9 9-18 6-11-1-6 6-17-9-7 4-25 4-7 3-6-1-13-14-2-22-7 1-6-7 1-7-2-4-6-1 1-15 3-4 7-3-4-12 3-4 2-9 3 0-3-10 1-6 11-16-1-3 6-2 2 0 3 7 5-6 34-9 4 3 6-2 4 2 7-4 1 5 3 1 10-6 6 1 6-2 3 2 9 0 0 5 5 2 9-5 43 13zM3412 481l-9-3 0-15 6-10-16-9-3-7-11-8-3-1-1-2 5-3 1-9 32 5 4-6-2-4 1-3-4-4-3 1-8-10-8-4-6 1-13-5-4 1 0-5 5 3 2-3-6-10-6-4 2-6-3-8 3-6-8-4-6-11-1-10 4-2 0-5 2 2 9 1 2-4-4-11-5-2 1-3-4-7 2-11-2-5 2-4-1-6 9-9 29 6 5 5 16 9 2 7 8 4 5-1 12 16 3-2 3 1-5 19 16 11 9-8 10 3 9 9 6 4 11 13 2 6-3 7-23 22 13 9 1 6 9 12-2 5 2 5-8 20-4 2-10-2-4 5-3 0-13 10-26 8-2-9-3-1-7 6-3 0-2 2 3 4 3 0 6-5-4 4 3 0-1 2-9 2-6 6 0 4zM5822 4843l5 1 2 7-6-2zM5814 4817l2 5-2 2-2-7zM5806 4795l-2 6-3-8 2-2zM5797 4789l-3-11 6 2 3 6-3 7zM5775 4735l6 11-5-2-6-8 3-3zM5560 4778l-6 2 3-6 4-1 4 2zM5543 4739l-2 4-3-3zM5739 4678l1 8-8-16 6 5zM5614 4562l-9 0-2-4-10-3 3-1zM5534 4538l-14-3 10-3 7 4 0 2zM5520 4528l-8-3 9 2 1 2zM5451 4455l1 5-7 0-1-2zM5440 4429l-1-3 2-1 2 2zM5189 4428l-2-1 0-7zM5184 4414l5-3 2 2-3 3zM5220 4381l0-6 2 9zM5497 4222l3 3-4 3-6-1zM5224 4252l4-1-2 5zM5233 4248l-2 7-1-8 4-6zM5852 4939l2 2-1 6-6 7 3-16-1-3zM5847 4908l2 3-2 6-4-1-1-4 1-5zM5619 4922l0 2-11 1zM5453 4119l8-3 2 2-7 2zM5452 4113l-2-1 6 0 1 4zM5366 4012l-1-3 5-6 5 1-7 9zM5965 2528l3-2 1 4-6 5-9 1 3-4zM3483 2451l-5 14-14 14-7 13-3 0 2-11-4-6-11 5-4-2-2 3 1 6-5 7 0 11-3 2-6-4-3 1-6 9-7 4-12 19-19 6-34-18-6-5-6-10-4 0 4 12-6 4-20-8-4 3-20-19-6-10-4 0-16-10-6 5-13-19 4-15-9-7-3-1-2 2 0 18-2 3-7 1-4-10-5-3-3 3-3 0-11-11 0-9 5-6 0-5-12-7-2 1-2 9-9-3 6 12-7 3-6 4-3-6-15-11-1-11-10-18 13-23 9 1 5-6 1 3 1-1 4 3 6-1 10 3 7-9 11 1 6-5 1-12 5-10 8 6 3-6 9 0 0-10-10-12-4-10 3-7 9 4 3-2-13-11 0-8 4-6 7 1 7 3 7 16 6 8 6 0 1 9 5-1 2-3-11-13-9-20-6-4 8-33 6-9 8-2 8-17 7-2 17 11 2 10 15 7 2 8 7 8-3 4-6 0-3 3 7 17 7-19 3-2 4 3 8 13 2 10 14 19 3 3 5-2 6 9 14 7 24 26 4 11-7 23 2 9-2 11 3 7 6 1-2-11 2-9-2-9 7-15 2 1 7 20 2 12-3 5-1 5 3 8 7 8 1 21 5-4 5 2 4 11 2 1 5-1 18-15zM5153 3712l4 7 5 20-2 19 6 18-8-2 1 11-5 27 2 21-3 14 0 10-7 20-8 5-19-21-12-5-3-6-15-3-13-16-7-15-4-48 2-15 11-29 1-17 9-10 5 2 6-3 4 5 7-12 7-2 5 4 6 0 6 9 7 3 5 7zM4816 3629l9 2 19-1 9 5-3 7 2 9-4 6 2 2-1 6 7 11-1 12-10 13-4 9-15 11-4 6-4 8 0 14-17 21-8 22-28 35-6 4-9-10-10-4-14 6-22 27-4 1-8-32-24-21-4-5-2-8 2-8 17-21 3-17 7-12-3-29 8-21 12-12 9 4 12 12 6 0 6-4 22-25 13-5 20 0 4-3-1-6 10-9zM2902 1344l9 16-1 8-8 17 1 5-4 8-1 12-15 23-3 10-5 3-13 14-1 10-3 4-8 5-9 10-5-6-2 1 3 5-3 3 7 12-6 3-2-6-4 1 1-5-4-4 0-11-12-23-3-15-5-8 3-4-4-1-8-9 4-2 1-3-7-15 5-1-12-14 0-5-7-12-6-3-9-12-12-3-2-4 7-12 7-4 12-17 11-10 54 5 10-4 12 0 16 9 5 12 6 7 2 7zM3589 1105l2 12-1 26-1 5-6 1 5 2 1 4-4 10-4 4-34 4-6-4-9 6-16 0-6-12-3 0-2 5-9-4 1-11-15-16-8 7-1-2 5-6-4 1 0 13-4 0-2-6 4-6-2-3-9-2-2-6-1 6-10-1-1-2 3-5-5-2-9-12-1-4 6-3-1-5-5 3 5-14-5 1-4 19-3 5-5 0-3-6 1-11 3 2 1-6-11-1-4 5-2-2 2-18 8-26 4 3 1-3-2-3 3-3 13-5 3 2 5-3-1-2-5 1 0-3 3-2 5-1 3-2-2-2-13 3 0-4 8-5 6-13 2 5-3 4 9-7-14-5-7 5 0-6 3-3 5 1 2-5 5 3 2 6 8-1 1-4-6-3-2-6 3-8 18-16 5 4 4-11 8 3 4-6 5-1 4-5 28 9 23 36 11 14 6 3 2 7-8 5 7 1 10 7-4 14 7 15-3 9 1 4-8 8 6-1 5 12zM3582 514l-4 0-2 2-2 6 2 4-4 7 0 15-3 10-2 1-3-3-4 2-5-3 4 3-1 2-4-2-5 2 1-3-3-2-4 2-6-1-5-4-79-1-4-4-11-25 2-3 3-18 5-1 11-10 9-4 3 0 6-7 3 0 1 14 3 1 2-6 3 5 2 0 11-10 28 4-1 3 3 0 0-3 6 3 5-3 6 8 1-3 4 2 2-6 8-3 19 12 6 12zM2885 261l-5 5-3 12-7 13-3-3-15 1-4-9-18 5-20-12-1-7-8-13-8 3 1 8-2 2-6-3-4 11-15-3-1-16-9-12-27 3-3 6-2-3-12 4-5-2-2-3 0-12 7-4 3-9 6-2 38-14 10-1 4 3 5-1 4 4 20-7 3-3-1-5 5 0 9-8 1 2 14-5 6-5 13 2 8 18 9 7 0 9 3 3 3 10 6 1 2 7 0 14 2 1zM6386 2816l-6-4 2-17 12 8-6-6 0-4 3 1-3-7 1-5 4-2 6 5 2-7 2 1 2 14 3-5 6 0-3 16 6-2 8 3 1-9 2-1 9 8-2 1 6 8-2 4-4 2-9-6-5 2-18-6-5 9zM6245 2700l5 1 4-3 0 4-15 11-2 0-4-6-1-8 4-13 1-16-2-14 4 1 5 15 2 0-3-10 1-12 4 5 3-1 0 12 4-2 5 4 2-3 1 3-14 19 7-2 0 5zM4973 3407l-1 4-25 12-1 11-6 13-14 17-5 11-7 3 2 12-4 6-3 2-11 0-12-6-26-5-5-5-14 4-16-12-13 4-20-8-16 5-1 5-4-4-1 6-18-2-3-7-6-4-1-3 1-10 13-10 0-6-4-13-19-10-20 5-13 0-17 11-3-1-5-3-2-6 6-15 4-18-7-11-7 2-5 5-3 12-11-2-8 9-6-2-5 2-4 6-1 12-7 9 12 17-2 15 7 9-2 1 1 11-1 2-9-3-5 5-11 20-7 6-5 15-11-3-9 3-2 7-7 11-1 38-8 19-9 5-23 29-29 22-25 2-9-8-7-15-9-39 1-24-4-11 2-10-5-13-9-4-4-17-8 17-13 4-24 15-7 2-22-3-14 4-14 22-6 4-19 5-6-2-6-4-5-8-2-16 19-49 5-8 27-20 3-4 6-3 13-13 9-3 5-6-2-14-12-11-3-3 1-8-4-2-4-6-3-15 2-8-7-5-2-25-5-11 5-13 5-38 4-1 2-3-4-5 2-1-4-8 3-4 0-7-6-7-3-7 5-25-3-20-6-19 4-16-4-4-2-4 1-38 3-11-2-13 5-23 24-38 6-4 5-1 4 9-2 10 3 9 5-2 4-9 16 4 4 4 4 12-3 2 13 16 4 7-5 8-11 8-4 0-2 5 10 9 15 6 8 8 2 14 11 18 4 11 6-1 5-7 1-13-2-12 9-32 3-2 11 4 3 2 0 8 8 6 21 4 1 4-5 12 1 3 17 12 19-1-4 4 4 2 10-5 5 2 17-3 12 2 3 1 8 12 2 9 14 13 2 4 21 3 5 5 8 1 17 17 12-1 10 7 9-8 6-1 11 7 7 0 0 7 11-2 6 7 26 21 8 4 4 8 0 9 5 10 1 17 9 11 10 5 6 7-1 15-20 14-6 9-2-3-1 1 0 15 21-6 11-8 18-7 2-4-4-6 4-5 2 0-2 4 4 1 7-3 7 4 19 2 10 5 4-1 2-4-10-11 2-9-3-5 6 0 15 8 10 11 8 0 11 5 0 9 6 2-7 7-13-2 4 5 3 2 28 0 12 7 7-4 6 9zM6088 2066l1-5 10 2 4 1-1 7-27 16-6 0 4-18 3-4 2-1 3 2 3 6zM6047 2039l-1 4-17 9-6-7-7-21 1-2zM5778 2001l7-5 2 2-1 11 6 12-28 9-4-1-2-4 8-3 1-8 13-5zM4355 2170l-6-4-2-4 0-6 3-3 22 1 4 3-12 7 0 3 5 5-3 2zM5009 1567l7 7 8 4-10 13 6 13 4 3 0 6-3 2-3-1 0-4-11 0-5-3-4-12-14-11-2-6 0-4 9-12 6 2 3 2 2 13-2 8 5 5-1-8 3-16zM5011 1532l5 2 6 9-1 17-18 0-5-5 2-17zM3477 1788l3 0 2 3-4 20-8 3-4-3 1-4 6-3 2-3-6-2 0-6zM3787 1319l6 4-2 10-1 3-5-7-2 2 1 17-7 21-15 32-3 3-6 1-3-3 5 13-6 12-4 15-4 6-4 18-3 4-18 4-2 3 16 2 1 3-7 23-8 18 0 8-7 14-5 17-9 11-4 10-6 6-14 5-13-3-3-3-27-5-5-4-6 0-6-7-7 6-6-1-7 3-36 4-8-2-3 8 1 6 8-5 11 6 10 0 4-7 1 0-1 21 2 4 8 3 7 10 7 23 0 5-5 3-5 15-4 6-8 4-14 36-4 20-9 3-1 4 5 2 9-9-3 9 3 4-2 1 0 4-2 1-7-6-7 1-3-5-16 1-2 2 0-1-10 0-27 11-2-2 5-5-7 1 1-15 7-9-7 0-1-2 28-11-3-1-19 6-4-4-2-11 3-33-5-19 6 1-3-4 4-2-5-15-7-3-2-11 2-3-3-7-5-4-1-5-9-4 0-10 5 1-4-7 1-3-4 0-3-4 1-18 3-10-6-15 0-3 3-2 1-4-2-11 3-8 8-2-4-6 0-15 1-2-1-2 0-12-4-7 3-12-3-4-2-13 4-9-2-1 1-4-4-7 4-1-2-5 3-1 4 4 1-1-6-11-5-3 3-6-2-5 3-3-1-2 1-3 5-2 11-8 3 5 3-3 4 1 14 20 13 5 11-2-4-6-9-2-4-4-11-15-2-8 10-6-6-4-7 8-8-12-2-8 2-17 3-4 12-3 11-7 9-10 4 2 11-1 6-8 27-2 6 11 4 3 2-3-3-10 2-6 4-2 24-2 15 7 13 2 4 10 6-4 17 11 6 12-3 11 12-2 1-9 18-9 2 2 12-4 13 3 23 1 40 17 1-4zM2268 566l-1-16 8-20-2-1-6 7-3-6-2 0-1 9-2 4-3 1-2 22-3 1-4-3-1 5 4 7-2 1-11-5 8 18-5 17-2 1-3-9-8 9 2 8-4-3-14 8-10 0 1-10-2-4-11 11-8 2-2-2 1-8 10-17 6-6-2-3 3-7-7-1 0 3-2 0-3-5 3-11 8-8-5 0 0-2 3-4 5-2-4-16-9 5-4 4-8 15-1 9-5 13-3 2-1-2 5-6-1-5-4-1-10 3-7 10-4-10 3-2-1-8-11-16 0-3-11-3-3-3-6 12-3-1-13 3-11-7-1-10 8-1 5-4-5 1-2-3 5 0 7-4 7-10-10-5 13 0-4-3 2-4-3-4-7 2-4-1-9 9-7-2 5-2 1-3 8-5 0-5 2-1 2 3 7-10 5 4 8-6 8-14 17-7 22 5 8 6 11 3 3-1 11-11 4-8 15-9 8-12 2 1 1 5 10-1 8-6 15 1 4-4 9-3 3-5 0-7 4-3 8 1 5-5 2-4 5-1 3-8 4-2 5 3 3-6 5-1 4-7 6-1 3 1 6-6 13-4 13-17 8-4 9 4 10-5 1 2 4 0 23 10 5-2 12 2-7 2 0 3 7 0 1 8 4 4 7 1-1 5 3 1 4 9 6-2 3 4 2-1 0-8 0-2-3 0 1-5 6 4 6 11 3-2 0-3 11-7-4-4-6 2 2-4-7-2 1-7-3-8 2-1 4-1-1 3 6 1 11-6-7-6 2-1 24 3-2 3 3 3-2 2 5 2 5 12-4 1 1 4 8 10 3 1 3 10 6 12-2 3 1 6-3 0-6 6-12-1-10 6-16-2-6 8-6 1 3 7-2 16 15 22 0 5-12 8-5-3-8-12-2-3-3 2-2 5 3 17 6 5-4 29-6 2-8 9-15 5-11 0-11-6-6 5-4-5-3 0-6 5 0 13-7 23-15 9-7-1-5 3-10-7-2-6 2-7-9-4 1-4-3-16 3-7 5-3-1-5 3-3 7-4 1-8 3-2-1-5 7-7 3-11 16-14 1-6-1-4-2-1-10 8-4 1-12-8-4 13-8-5-2 7 2 11-6 19-6-3-3 1-6 7-6-4 1-8-4-5-1 2 1 4-8-1-4 5 5 6-1 4 5 3 1 6-4 19-9 9-10-3-3 1-6 9-2 10-5 2-2 6-6 0-4 7-6-10zM4348 115l11 1 9 4-1 8-2 4-18-3-2-13zM3066 157l2-13 5-15 8-9-2-5 2-5 2-1 9 9 59-4 2 5 10 11 4-2 6 5 3 12 5 2-3 4 0 9 3 2 2 9 4 7-5 24-6 8 2 1 3-2 4 2-4 8 1 6 3 0 7-11 1-17 5-1 1-3 7-1 10-9 11 3 11 24 5 5 2-4 5 6 0 5-12 22 1 4 6 1 1 5 4 2 7-5 7 1 3-5 8 1 2 11 11 9 3 8-8 13 5 4 5-3 2 8 7 0 3 5-6 8 2 2-4 11-9 9 4 8-4 21 1 3 11 2 3 17 5 6 10 23 4 4-2 14-6 7 2 18-8 9-29 3-4 7-3 0-7-7-8-2-4-6-10-5 1-8-8-26 1-9 4-1 0-4-9-13-1-15-10 3-9-12-28-15-20 7-8-10 1-9 7-7-3-4-27 3-7 4-8 0-12 8-3 7-21-11-13-21-4-20 0-12 2-4 10-10 8 0 24 17 13 2 7 6 5-8 0-6 5-4-2-4 2-2-1-2-25-3-1-2 7-8 18 3-1-8 4-3 5 1 1-6-1-6-5-4-4 9-1-6-9 6 7-12-1-2-4 2-3-4-1 6-5 5-3-1-1-4-4-1-1-2 5-8 14-10 1-5-6-10-1-9-7-3-3 7-3-2-4 2-8 19-13 12-5-1-2-6 11-17 10-20 0-5-9-7-20 6-6-4-1-3zM5968 787l4 2-5 1 4 8-2 8 4 9 0 12-3 8-8-2-5 3-3 0-4-9 6-15-4-1-6 7-5-4 12-7 1-10 4-6-2-10 4-5 1-1 2 2zM4537 2207l11-1 4 13-14 2-3-3 0-4-7 1 2 5-4 6-5-4-4-11 4-5 10-1zM4453 2140l2 6-4 5-24-6 0-3 14-7zM5852 4939l2 2-1 6-6 7-1-2 4-14-1-3zM5847 4908l2 3-2 6-4-1-1-4 1-5zM5657 4941l1 1-2 2zM5619 4922l0 2-11 1 0-2zM5822 4843l0-1 5 2 2 7-6-2zM5814 4817l2 5-2 2-2-7zM5806 4795l-2 6-3-3 0-5 2-2zM5797 4789l-4-8 1-3 6 2 3 6-3 4 0 3zM5775 4735l6 11-2-2-3 0-6-8 3-3zM5560 4778l-4 3-2-1 3-6 4-1 3 0 1 2zM5543 4739l-2 4-3-3 0-1zM5739 4678l2 4-1 4-6-10-2-6 6 5zM5614 4562l-5 0-2-1-2 1-2-4-10-3 3-1zM5534 4538l-14-3 10-3 7 4 0 2zM5217 4618l-3-1 2-2 1 2 2-3zM5520 4528l-6-1-2-2 9 2 1 2zM5451 4455l1-2 1 1-1 6-3-1-2 2-2-1-1-2 4-1 1-2zM5440 4429l-1-3 2-1 2 2zM5200 4464l4 1-1 2-2 1zM5189 4428l-2-1 0-7zM5210 4416l1-4 0 3-1 2zM5184 4414l5-3 2 2-1 2-2 1zM5216 4378l1 4-2 3zM5220 4381l-2-2 2-4 2 9zM5173 4371l-3 6 0-5 3-4zM5206 4343l-3 5 3-7zM5497 4222l3 3-4 3-6-1zM5513 4184l2 4-3-1zM5510 4182l1 3-2-2 0-2zM5236 4256l-2 4 0-2zM5224 4252l3-2 1 1-2 5zM5233 4248l-2 7-1-8 4-6 1 1zM5453 4119l8-3 2 2-7 2-3 0zM5452 4113l-2 0 0-1 6 0 1 4zM5459 4105l-1-4 1 0 2 3zM5409 4040l2 0 1 2-2 0zM5396 4003l-2 3 1-4zM5366 4012l-1-3 5-6 5 1-7 9zM5965 2528l3-2 1 4-6 5-9 1 3-4z";
  var LAKE = "M1356 2692l-27-21-11 0-33-17-9 8 4 9 7 1 0 4-14 1-11-4-2 6-8-1-3 2 0 4-10-11-4 1 11 30 1 10 15 11 2 20-4 15-10-10-8-3-2-4-5 2-2-4-4 2-3-2-17 10-11 13-7-3-14 2-26 12-9 1-3 3-14 2-10-4-16 4-13-3 0 5-7-2-2 6-13 4 2 3-2 1-5-1-5-7-4 0-7-20 6-12 14-6 6 12 1-6 2 2 6-2 4 7 8 2 16-6-1-11 7-6 30-3 4-4 15-5 34-27 10-13-4-9 5-2 1-7-24-20-11-2-29 5-4-1-5 5-42 5-7 5 5 4-4 4-14 8-3 6 2 3-6 12-12 6 4 11-5 3-7-5-4 1 0 4-8-1-4 4-1-3-16 0-6-3-2 3 3 4-4 2-8-9-2-9-82-73-7-17 3-4 6-1 30 12 5-1 5 5 16-4 17-9 6-14-1-15-6-10 9 6 13-12 13 4 28-2 31-18 6-10-2-8-20-23 0-8 3-2 0-4-19-11 37 8 13 7 3 7 12 8 9 18 39 13 14-3 10-13 1-6-7-10-4 1-2-3-11 0 0-23-13-23-91-49-2 6 3 13-18 10-3-4-7 14-4-6 3-6 1-21-45-12-9 0-16-12-2-17-36-13-4 4 2 9-7 6-4 12-9-2 0-11 6 3 0-3-6-4-10 5-10 19-4-7 2-9-2-22 2-17 6-12 12-14 15-4 1 12 18 3 2 5 10 13 10-9 5 1 11-7 5 3 10 19 28-4 23 5 6-2 22 4 16-8 1 2-4 1 1 4-4 3 3 5 8-1-1 3 4 2 15-12 4 5 7 1 9 8 15 2-8-6 8-5 2 0-3 7 15-2 0 6-8 3 5 3 9-5 23 6 27-4 26 5 3-1-1-8 9 3 9-4 4 2 2-5 12-5 17 11 27 2 14-5 19 9 16-5 8 4 12-3 6 1-1 3 8 0 2 6-7 0-1 8 13 0 3 3-5 1 3 4 16 1-7 1-5 4 3 4 15 9 6 0-3 8 3 0 3 5 10 3 2 8-32-4-22 9-6-6 3 7-2 3-7-4-7 1-1-3-13 6-19-2-9-8 4 10-10 2-8 8-12-3-2 4-6 1 3 6-5-2 0 5 10 3-5 2-7-1-3-5-4-1-9 7 1 10 9 0 2 6 8 2 9-1 12 13-5 2 0 4 6 6 15-2 9 3 2 4-3 4-2-4-9-3-5 2 2 5 16 9 7 0-3-5 3-1 12 5 12 11 26 11 3 5 17-4 6 7 27-2 24-10-1-6-8 8-7 0 11-13 22-12 21 1 11-4 11 2-7 7-7-4-2 7 12-1 1 2-16 6-6 10-8 1-6 3-2 5 2 5-9 4 17 2 20-7 2 2-7 4 3 3 6-1-1 6-6 1-6-2-9 8 5 7-9-2-6 5-2 6 2 1 2-3 2 7-8 8-9 1 5-4-10 2-5 8 5-1 8 4-9 4-2-6-5 5-2-4-4-2-15 8 3 2 0 7 10 7 6 1-3 7-7-8-8 0 4-5-11 2-6-2-4 3 3 4-4 1 0 3-8 6-1 7-6-3-9 10 5 4-2 5 7 9 17 0 6-3 6 0 2 2-25 8 1 7 15 3-5 3 1 4-8-4-2 3-5-5-12 8-9-6-19 0-1-2 5-3-6-6-5 2-7-3-4 3 5 11-11-10-3-7 6-7-6-8-9-5 10 1zM1375 2715l2 7 20 0 6-3 11 0 3-7-4-9-8-2zM1404 2451l6 4 24 0-10-12-7-1-11 5 7 0-2 2-5-2 3 5zM1758 3658l-1 4 4-1 16-18 32-14-1-5 7-5 19 4 23 0 3 2 4-2 30 8-1-6 14-12-7-6 6-4 4 8 51 13 5 10 8 3-2 1-18-9-31-5-3-5-6-3-12 10 3 5 12 1 11 7 8-2 41 16-26 13-31 1-4-7-14-3-15 4-8-6-18-5-4 2 9 5 2 8 16 1 14-5 6 3-30 7-6-1-7 7 2 2 6-4 33-6 12 4-4 2 4 5 37-10 3 2-40 15-19-3 5 3-21 6 25 5 2 2-6 3-39-6-2-2 4-8-3-3-12 2-8-4-5-5-12-1-14 8 4 3-4 2-22 5-3 4 12-1-21 9-6 6-19 3-1 6 7-3 2 4-26 7-2 5 25-3 3 2-5 7-8 3-8 8 0 5-27 5-3 3 3 1-7 6-26 12-6 8-6 1-4 7-7 3-3 9-14 2-22 10-22 4-2 1 3 3-7 1-19-6 0 6-11 3-5-4 5-7 0-7-9-9-4 2 4 6-12-6-14-2-11 6 3 1-4 3-11 0-3 1-2 6-5-2-12 4-8 10-1 15-10 5 9 4 2 6-4 9-10 10-10 5-33-2-3-7-10-5-1-5-28 6-13-2-5 3-15 0-7-10-11 2-34-4-11 2-30-8-12-11-30-7-39-39-4-12-3-2 3-7-3-4-12 0-2-5-4 0-2-7-35-14-11-8-6-14-2-19-6-7 0-16-8-5-6-12 8 4 41 55 6 2 32-5 7 3-5-18 3-6 6-1 20 11 9 15 22 8 0 8 18 23 3-3-2-3 2-4-5-3 0-3 18-2 5-7-4-5 0-5-12-12 4-2 8 1 5-5 3 2 0 5 3 1 17-1 3-4-4-5 5-8-2-3 9-6 5-10 4 1 4-9 19-6-5-4 4-7 21 0 15 6 2 5-5 2 8 6 6 1 6-3 9 5 11-3 1 4 6-4 4 1 11-5-4-4 13-1-4-8 8-8-11-5 2-17-8-8-1-7-4 0-5-10-1-11 5-3-3-4 5-2-10-13 2-8-15 1-3-2 17-16-4-3-1-6 6-16 9-10-7-6-17-2-9-6-11-2 3-6-6-9 10-1-2-4-8-1-1-3 5-8-5-3-12-27 13-14 6 3 11 18 0 3 5 6-12 5 8 1 35 25 6 10-1 13 8 13 10 9 9 4-2 3 10 15 0 8 4-1 6 8 24 2 7-7 9 7-3 4 3 3-5 1 2 4-4 2-1 4 4 1 6 8-3 2 1 2 8 0 12 22-1 4 2 8 10 5-5 1-2 5 4 5-1 4 16 12 2 4-7 1 3 7 7 1 7-3 5 9 8 6 5 1 10-6 12 9 0-5 13-5 3 2-4 6 3 2 21-2 6 4 22 3 61-29 7-9 24-6 4-3zM1166 3763l6 0 0-3-8-5-11-17-16-3-7 3-4 6 0 5 12 14 11 0 10 5zM1564 3714l20 0-6-7-25-8-3 2 3 8zM1563 3741l25 3 0 2 5 1 39-5-3-3-46 0-13-3-9 3zM1601 3785l1 4 10 0 12-13 7-1 3-4-8 0-3-6-9 0-16 8 7 3-6 5 5 2zM1661 3768l-6 0-23 14-4-3-13 19-6 1-2-4-6 2 1 4-4 1 2 4 19 0 10-5 12-1 3-7-5 3-5-10 5-3 11-1zM1657 3752l20-9 27-5-3-2-24 1-6 2-27 2-16 9-34 1-9 7 28 1-6 3 2 3 10-4 14 0 12-6 6 1zM1721 3738l-3-2-8 2-9 7-19 7-17 10 15 1 12-7 14-3zM1701 3725l-1 6 6-4 3 2-2 4 3 0 16-10 7-1 9-7-15-3zM1616 3718l-3 8 2 1 16 1 7-3 9 3 15-7 20 2 10-3-1-3-6 2-14 1-5-1-1-4 20-6 13 2 5-4-1-4-4-1-29 3-11 6-28-5-7 2 4 5zM1728 3696l-4 2 10 3 21-6 3-4-3-11 5-5 0-5-10-1-4 6 6 1-16 11zM1781 3686l15-2 11-14 7-3 8-8-32 16zM1755 3655l18-27 10-4 16-26 9-2 9-9 16-7 52-11 31 0 11 5 42 10-5 5 26 7 7 5-3 4 1 2 12 8 24 6 2 6 14 5 10 10-24 12 9 0 18-9 3 1-5 7-10 3 2 7-5 4-27 13-11 1 6-6 11-3 5-4-13 1 10-10-9 1 2-8-2-4-33-16-8-12-8 0-9-8-50-16-7 2-11-8-7 0-7 5 12 3 4 8-25-4-69 11-41 45zM2449 4757l12-14 5 10 15 1 20-7 5-7-5-7 9-10 1 4-3 5 4 4 11-5 1 3 4 1 13-3-8 9 4 11 15 7 3 8-14 23-2 0 2-12-2 0-19 19 3 5-7 4 0 5 18-1-9 12-16 9 1-6 7-6-3-3-14 12-13 3-6 12 4 0-10 17 6 2-8 16 5 8 0 8 13-9-23 33-16 10 22-29-1-2-3 3-1-11-4-8-19-1-2-4 1-4-3-1-10 11-8 2-8 13-3 2-6-6-8 5 7-12 8-3 12-10 8-11-12-7-4 6-5-1-3-4 1-3 10-5 6-9 19-3 2-5-4-5 11-6-1-4-4 0-13 10-1-6-3 0-8 8-7 2 7-11 15-9 4-10-1-6 8-11 5-2-1-6-17 11 16-23 0-4zM2454 4834l-13 13 3 6 21-7-2-9 4-4zM2694 4898l-5 6 2 5-4 15-5 7-6 3-7 14-7 3-2 9-118 0 0-5-3 1 2-13-3-8 12-6 2 1 1 8 4 2 25-38 9-5 4 2 2-5 20-9 4-9-5-5 2-9 6-5 2 6 2-2 2-6-1-6 8-5 7 0 2 2-18 35 10 7 14-11 5-29 10-8 2 2-11 20 5 28-3 4-6 2-2 7-14 16 0 6 4 1 10-15 4 2-1 3 3 3 11-13-3-7 3-6 6 11 4-1 5-6 2 3zM1826 4465l-4-12-4-2-17 9-65 1-7 4-33 11-13 6-6 8-8 3-10 10-9 16 3 3 7-7 6 3-5 12-7 6-18-15-7 6-15-8-3 2-2 18-11 12-3-3 11-33-6 0-2-5-4 0-16 16-6 11-3-2-2-8 6-8-1-5 6-3-7-1-2-8 3-3-14-12 1-12-2-3 5-5 11-2 5 3-1 2 3 6-9 9 2 5 12-3 14-8 9-1 14-7 2-10 18-12 8-14 18-16 21 1 31-15 5-6 8-1 18-13 16 2-2-11 5-2 7 3 3-3-10-3 14-13 37-18 30 6 7 5 0 11 6 10 0 9 6 0 10-6 10 1 8 8-22 18-7 3 0 3 4-1 11 6 5-2 7 1 12-2 9-8 14 1 7 7 5-1 8-6 5 5 10-1 3 2-2 4 10 2 3 5 7 0 8 8 19 3 4 5 8-2 9 4 26 27 24 2 6 4 14-3-3 5 2 3 9-1 18 6 1 1-4 4 3 2 36 11 27 0 8 5-92-12 3-2-2-3-13 0 2-3-3-3-19-4-7-7-34-3-1-5-5-2-5 1 0 5-5-2-5-5 5-4-2-4-5-2-10-1 0 5-7 11-7 5 2 6-4 2-7-7-6 3-11-2-20 8-48-9-6 3-25-1-5-9-19 6-8 0zM5556 2538l-13-4-1-10 6-1-2-2 0-9-3-2 2-9-5-16 5-11-10-29-11-1 2-7-2-4 10-2 8-5 9 7 5-6 7 2 9-3-9 7 0 6 20 1 1 8 3 2 3-2 6 12 5 0 6 7 7-2 15 0-6-5 9 2 3-3 5 4 13-8 8 3 1 5 18-5-1 5 7 0 4 5 3-6 15-1 5 2-4 19 9-10 4-17 6 0-13 26 3 2-1 4-3 3-2-6-4 2-8 10 4 2-1 4 6-7 6 2 12-3 1-2-6-4 1-6 9 1 7-5 11 7-9 21 2 0-1 4-5 2-1 6-4 3 6 14-8 5 10-1-4 7-6 1-7-13 0 9-4 2 3 7-10-4-7-7-6 8-11 1-11 30-5-6-11 1-6-12-6 1-1 5-4-9-7-4-1 2 4 2-4 5 5 1 0 10 4 5-4 5 1 8-10 4 2 19-5 6 2 11-7 19-5 5-7 1 0-6-4-3 12-10 3-14-3-2-15 8 3-15-2-22-5-2-4-7 1-11-7-7-5 2-4-8-6-2-10-16zM2761 3689l4-3 14 0 17-6 9-9 5-8-2-4 14-15 2 8 4-3 0-8 8 6 1-3-9-11 3-4 16 7-1 3 5 3-1 6 3 3 5 0 3-7-1-7-8-2-3-5 12-7 9 9 6 19 4 3 3-15-1-7 3 0 4 12 2 0 5-18 8-8 1 6 6 5 5-19 2 8 7 0 5 13-5 29-7 10-4 3-9-6-4 3 5 6-3 5-18-13-6 7 2 3-2 10 7 1-17 15 2 14 5 11 13 8 8 1 1 4-3 9-12 14-3 0 1-5-4 0-9 10-5 1 5 4 3 11 7 4-6 2-3 9-6 5-6 0 2-4-5 1-12 16-6-5-7 2-2-2 1-19 11-1 4-16-1-8 3-6-5-14-2-3-9 1 4 8 1 16-4 2-7 11-3 11 1 11-7 4 3-4-3-10 3-13-13-8-4 2-2 5-3-1 1-19-3-4-8-5-7 8-5-3 4-6-6-7 6-5 0-5-11-17 7-8 6 4 4-2-8-7-9 4-6-8zM3387 3500l-17-13 3-2 15 8 3 0 3-9-12 1-7-9 6 2 19-4 22 6 14-5 4 0 5 6 10-5 15 2 22 17 24-1 3 4 6-4 16 8-9 4 4 8 36 0 8 3-3 14-9 11-1 7 8 11-25-16-14-2-10-6-2-6-14-10-10-2-19 11-10-1-22 7-10-2-10 4-10-1-5-6 5-3-3-5-18-9-5-9-11 2-7-2 0-5 3-1 7 5zM1213 3281l6-2-19-5 3-9-3-3 4-3-3-3-10 2-2-4 4-3-2-4 4-2-11-3-1-2 13-2 1-6-23 1 0-2 6-3-3-4-21-9-8-9 11-9 0-5 4 3 5-3 0-8 17 1 15-9 8 0 3 3 5-3 14 1 1 6-4 25 13 19-3 2 2 2 14 5 3 6-2 4 3 0 2 4-4 5 5 4 0 5 6-2-5 14 4 5-2 8 2 12-35-3-18-11zM2102 4921l-1 4-5 1 0 4-12 8 2-6 4-2-6-3-10 7-10 0-13 8-4-2 8-6 2-3-3-2-14 0-11 10-8-2 1-5 9-3 6-8-3-3-14-2-5 14-3 0-1-3-13 8-3 5 5 2-19 8-4-3 4-2-8-4 12-7 8 2 2-3-4-8-16-4-2-4 19-5 8-9-3-5-8-5 2-3 8-2 8 11-4 12 7-4 9-13 30-21 9-4 25-2 6-8 10-6 3 1-3 9 10-2 10 8 1 6 6 0 1 2-22 15 3 7 14 0-13 10 0 3 5 2-4 18-8 0 9-15-8-2zM2066 4895l0-3-20 5-1-7-11 9-4 9 11-3 12 2 4-6zM3009 3780l2 1 3-8 5-2 9-11-2-4 5-4-2-3 12-8 2-7 4 1 4-16 6-5 5 0-9 13 1 7-2 8 4 7 6 2 7 6 5 18-10 3-6 12-11 5-7 7-5-5-4 3-8-3-8 3-11-5 2-7-4-8 3-2zM2636 4326l4-1-2 8 8 8 5-5 6-14 8 0 3-2 2-8-2-9-6 2-3 8-2-1 3-13-3-8 3-4-4-4 2-9 12-14 17-2-3 9 3 3 0 11 6 3-4 9-1 11 22 24-2 22 6 10 3 15-1 13-10 14 1 20-2 2-3-12-6-7-2 4 3 4 0 9-11 11-2-5 5-8 0-9-7-3-7-17-3-25-3-6-9-2-2-13-8 9-17-1-9 4zM6204 4868l5 22-2 15-8 6-15 3-2 4 9 1-10 2-4-2 0-5 10-7-3-3-3 0 2 2-9 4-15-8-20 1-6 5-33 3 7-9-17-4 5-5-11-12-1-3 4-6-6-7 13-8-5-3 12-3 2-1-1-3 14-3 7-5 4 4 12 0 18 11-3 1 0 2 5 5-5 2 9 9 13 0 13-10zM5883 4960l-1-10 3-5-5-6 10-11-5-5-7 0 2-8-6-4-1-5 6-12-5-4-5-9 4-7 3 7 8 6-5 3 13 5-1 7 12-2 0 6-9 5 4 8 13 1 8 9 32 8 4 2-5 4 10 3 4 4-12 2-7 8zM1255 3983l1 6-6 8-7 2-2 5-6 2 2 4-3 8-5-6-17 4 3 8-2 5-6 1-3-7-6-3-12-18-14-6-16 4 0-6-5-1-2-10 20-8 32 14 21-1 15-11 13 1zM2252 4344l-6 2-9-9-8 4-2 10-6 3-3 8 7-1 0 17-5 1-3 4-12 1 4-11-3-7 8-8-2-6-18 17 2 5 6-3-4 9-7 1-2-6-7 4 11-29 14-14-3-7-12-2 3-5-5-4 6-6 12-4 3 8-5 5 8 7 0 7 5-6-1-6 6-2-2-10 7-4 7-10 17-2 17-8-2 10-11 6 7 7 27-13-5 8-10 4-11 10-14 1-13-14-10 17-2 9 8-6 14 1 5 7zM1493 4488l-8 10 2 13-4 5-14 4 7 5 1 3-7 4 11 18-12 4 0 4 11 1-3 3-7 1-5-4-3-8-8 1-6-8-5 1-5-7 0-16-9-8-4-9 10 5-4-5 1-4 10-4 0-9-5-11-3 1-1 8-7-4-8-9-1-8 4-15 5-7 14-10 35-8 0 6 9 4-2 9-10-4-10 0 2-5-7 1-1 5 12 7-4 9 17 5 4-7 3-1 1 9 8-5 0 13 4 6 1-5 4 1 2 6-8 12zM5789 2906l-2-11 4-5-10 0-6-5-6-1-2-3-8-2-15 14 1 12 5 13-1 7-2 3-11 3-1 5-8-2-3 3 0 8-4-1-1 4-6 2-26-5-17-11-2-7 5-6-12 2-4-4 0-5-9-5 2-4-6 2 0-8 5-8 2 5-1 4 6 2 3-1 3-10 6 0 0 4-5 3-4 8 0 6 19 3 9-7-1-3-9-3-10 3 1-4 17-6 15-9 2-7-7 2-24-5 3-9-3-7 8-3-16-23-18-6 2-10-2-10-7-7-13-5 1-12 14 12 5 0 5 6 15 4 1-6 12 1 4 3 0 4 13 3 9 6 8-2 6 5 7-5 4 3-7 3 15-3 5 6 8 1 8 8 3 7 7 3-1 6 7 7 23 15 7 2 3 7 6 0-5 11-5 4 6 1-1 5 8 5 6-4-2 11-21-8-5 8-10 3-3-3zM863 2160l11-24 11-7 6 1 8 11-5 18-4 5-3-5-9 10-4 16-3-7-6 7-7 1-2-13zM648 3676l-6 4-14 1-9 6-18 5-10-4 12-9 6-11-5 0-20 7-6-3 24-14 16-3 11 10 7 2-6-12 0-11 7-13-1-7 4-9 4-1 4 12 7 5-1 5 3 3zM2306 4554l-7 2-21-7-27 2-9 8-10 3-6 5-6 13 0 8-3 5-7 1-7-5 1-10 9-8 6-13 15-9 14-3 41-29 9-1 6 6 3-2 22 16 1 3-6 6zM1531 2091l-1-8 9-4 12 0-1-4-9-4 5-7 9-3 2-6 8-5 3 3-9 6 11 4 1 3-8-3-3 2-6 11 4 5 5-1 1-6-4-3 4-3 3 3 1 18-5 4-5-9-3 0 1 5-15 19-5 17 6 7-2 9-13 3-3 5-7 4-12-1-3-2 26-48zM941 2084l-10 2-11-3-10 1-11-8 19-20-1-16 9 1-1-7-6 1-2-9 7 5 4-2-2-3 3-5-6 3 1-6-9-15 2-1 3 6 7 1 5 5 7 0-3 2 3 11-5 25 3 2 7 0 1 7-7 7-7-9-3-1-1 4 4 15zM967 2099l4 1-11 8-8 15-14 8-5 9-10 2-4-5-5 1-11-4 1-11-2-5 10 2 0-4 6-6-3-9-3 0 3-5 43 7zM1295 2866l9-10-4-10 7 0 3-2-5-4 4-6 0-7-8-16 6 1-5-3-1-3 10 1 2-4 36 0-5 5 6 2-4 9 5-1-1 4 6 10-5 3 4 3-6 4-2-1-1-5-5 1 1 8 10-1 2 3-18 11-1 5 5-2-3 6 8 2-1 4-3 1-13-5 0 6 10 4 1 5-2 4-5-6-9-1-13 13 8 7-5 7 20-2-3 2 5 4-3 2-5-4-9 3 9 3-4 3 10 4-3 5-18-11-7-9 0-6-7-7zM3182 3872l7-3 0-4-10 0 0-20-8-2-6-9-3 2 0 8-6 6-8 1 8-11-2-5-6-3 2-4-8-5 2-10-8-13 7 1 3 7 9-4 7 5 5-2-2-4 2-7 11 2-1 4 2 3 7-12 6 6 18-6 8 10-1-12 5-14 5-5 2 18-7 6 1 9 4 8-4 7 2 27 6 0 6 6-2 3 0 14 6 4 6 14 6-2-3-5 3-1 6 8-11 13-9 0-12-16-11-4-5-5-8 6-8 0 1 5-4 6-17-22zM2223 3391l-4-1-3-5-9-1-8 7-9-2-10 2-6 8-2 8-4-2-7-11-8-4-8-8 1-14-5 1-16-10-17-3-15 5-23 0-6-3-3-6 3-2 17 5 27-4 8 4 19-5 8 5 27-4 3-16-7-3 6-5 1-15 12-12 10-4 2 4-3 12-4 5-2 19 5 1 3-10 11-6 4 2-5 7-7 18-9-2-3 4 0 5 6 8 12 5-1-5-7-3-1-3 7-4 9 6 3 17 9 6zM2224 3382l15-3 3 13 8 2 2-10 9 2 13-7 5 5 14 3 3 4 0 8-8 1-7 8 14-2 2 6-13 5-8-2 10 15 1 6 19 1-2 3-25 14-2 5 4 17-12-12-5-9-5-1-5 7-3-1 4-11-2-7-10-9 0-7 4-5 12-2 0-8-10 1-10-7-5 11-5 0 4-11-2-5 1-3-2-5-7-1zM2485 4289l-9 1-9 4-2 5-17 8 12-21 2-8 7-6-1-3 11-15-26-12 1-7-7-4-2-16-4-5-19 4 34-26 6-10 0-5 3-4-13-4-5 5 3 5-2 5-14 9-10-3 0-9-3-1 9-7 2 2-2 8 7-3 4-6-2-4 10-10-1-4 5-8-4-5 17 1 5 4-12 14 4 2 9-4 4 2-3 7 4 2-10 19-1 10 12-8 11-1 2 2-30 17-2 2 1 5 10 0 7-5 4-6 10-6 2 1-5 5 2 3 10-2 10-5 8-10 6 4 3-2 1-11-2-4-8-1 8-6 9 2-2 3 4 5 1 12-2 3-10 8-7 2-5 6-7-2-6 2-2 11-3 2-7 0-5-6-4 0-17 16 1 7 10-5-1 7 4 3 19 0 7-7-4-4 2-3 12-11 4 2 6 21-2 3-10 1-8 7-9 17-5-4-5 8 6 2 1 5zM3408 3342l-14-2 8-8 6-11-2-6 17 5-3-11 22 16 14-9-8-6-6 4-10-1 9-3 3-5 9 2 5 4 16-1 10 8-5 3-5-3-3 5-6-4 1 9-10 0-8 5 12 22-7 7 5 4-4 8-8 0-5-6 1-6-7 0 2-6 7-1 3-2-1-1-17-7-4 4-3-1 3-11-8 0-3-5-2 3-1 4 8 8-2 10-4-7-5-2zM1728 2871l-7-9 5-1 22 18-3 3-13-5-9 24 8 1 5-5 2 4-2 4-7 2-1 3 19 11 4 8 13-1 4 4-24 3-2 4 2 6 17 2 10-4 8 1 9 4-3 3 7 12 17-10 12 13 8 4 3-2-1 7-15-1-2-7-5-3-5 8-9-2-5 4 15 5 3 4 6-1 6 9 19 13 3 9 7 8 14 0 9-5 4 8 11-1 9 4 1 10-6 0-2-9-4 0-14 16 2 12 9 1-3 3-10 1 3 19-7 1 5-3-6-20 5-5-5-13 6-8-1-2-3-1-4 4-4 0 0-8-11 4-4-9-3 5-3 0-3-6 3-8-1-4-4 0-9-9-3 0 3 14-6 2-1-17-5-8-5-2-5 1-11-6-14-1 6-4-2-2-8 1-12 6-6-3-9-19 8-7-10-4-13-12 14-10-2-7-17-8-6-6-5 1-7-3 19-14zM2198 3267l-3-3 12-6 9 0 3-3-5-3 13-8 14 2-15 8 6 4-3 2-7-3-3 4-14 0zM2146 3242l-5-1 6-5 0-10 8 7-2-7 2-4-5-5-1-4 2-1 13 11 2 8-6-10-2 1 1 10 9 1-3 9 3 9-1 9-3-2 1-6-9-14-3-2-4 2 2 4-3 3-8 2 6-3zM2127 3205l0-5 7 1 6 8-4 3-7-5-2 13 11 26-8 9-8-5 3-3 7 2 2-4-11-10 3-6-5-11 3-3zM4655 1788l2 3-2 2-3-3-7 5-8-2-8 9-2-4-5 3-9 1-3-7-5-2-1-10 13 2 2-4 7 0 4-7 12 3-4 1 2 3 21-2 3 2-11 5zM2749 2174l-4-10 8-5 3 13 12-3 12 4-5 7-8-3-2 7 8 1 9-7 6-1-5 12-13 12-8-5-7-1 3-6 0-6zM3218 2790l-4 11-8 6-3 16-5-10-6-4 2-2-4-12 2-2 3 1 0-14 4-17 3-3-2 8 2 5 5-8 3 1 2 24 0-3 13-7-4 14-2-6zM1872 3111l2 11 10 7 5 16 4-2 1 8-5 5-4-2-8 4-5-4 8-6 2-9-21-24-6-25 4 1 6 16zM2711 3849l-16 0-9 6-3-2 8-7-3-6 11-17 1-8-17-14 9 1-1-9-8 0 1-5 18-13-2 6 6 5 0 14-4 10 9 14-4 5-5 0-2 6zM2605 4025l6-17 1 7 4 5-1 9-6 6-16 7-9 24-11 13-2-2-1-10 7-19 20-20zM2459 4692l6 1 0 8-11 11-3 10-8-10-10-2-1-6 13-12-3-9 21 2zM4054 2921l-2 9-5 1-8 7-9 21-1-17 7-14zM4071 2915l-6 14-3 5-4-1 3-15-2-5 8 0-3-16 2-6 7 16 6 0 5-11 32 24-5 4-8 0-4-9-10-7zM2764 3916l10-11-2-6-8-4 6-8 4-11-1-5-9-12 3-5-4-3 3-4 11-2 5-5-2 14 8 2 6 14-8 12 5 1 13-15 21-3 3 12-1 6-19 33-2-1 3-16-9-1-8 12-7 0-19 10-12 18-7-2zM2830 3887l13-19 3-1 0 4 3 2 15-6 9 4 19 19-7 0-11 9-6 0-14-14-5 6 4 3-4 16-10-17-13 1zM2919 3876l10 1-6-9 1-5-4-12 4 0 6 4-2-7 14-16 7 0 1-8 11 6 2 13-4 11-7 0-10 12-3-2-1 7 5 6-2 2-16 2-4 7 8 10 16 4-2 4 3 2 9-5 7 0-4 9 3 2 5-5 3 1 1 8-4 6 4 2 8-6 5 1 4-3 0-12 5 0 5 5 10-4-5-5-15-3 3-19 8 0 5 8-2 11 18 8-13 9-7 11 2 10-2 17-4 0-3-4-11 10-12-9-10-15-22-10 4-4-2-14-1 6-9 4-2-3-4 6-8 2-1-7 7-12 0-5-9-7 0-5zM2492 3671l-3-1 0-3 4-6 6-2-2-5 9-7 1-15 5-4 6 16-2 14-15 16-3-5zM2260 3763l16 1 5-2 7 8 6-1 7 2 9-9 10-1 11 5 1 5-12 4-5 5 2 2-2 6-5 4 2 7 3 1 8-6 3 5 14 1 11 18-3 7 5 2 6-3-8 7 1 4-7 10-10-3-7 4-1 4 9 3 1 4-7 0-10 7-3-4-6-4 4-2-2-5 6-4 2-9-7-5 8-4 8 2 9-7-3-3-10 5-5-5-1-7-6-3-7 2-4-6-7 0 5-18-5-1-4-7-32-11zM2836 3406l-3-5-9-3 4-5 36 3-1 5-29 12zM1341 3369l-3-3 6-12 11 5 5 21-6 2 6 20 6 3 5-4 6 2 13-14-3-3-5 5-1-9-3-4 3-3 6 3 5-1 4-4 2-8-8-24-13-10-2-4 9-4 12 7 1 23 5 3 2 14 7-8-1-8 3-3 11 0-6 7 3 5-3 5 6 0-3 6-6 3-10 10-8-2-10 21-11 6-18-4 2 15-16-1 9-7-13-1-2-3 13-12-2-2-7 2 3-18-3 0-3-4-1-5zM2519 2072l-5-5 3-2 34 5 4-3 12 11 11 0 5 5 0 9 4-1 4-7 4 2 5 8-15 6-25-11-3-6-8 0zM1840 2773l-1-6 7-9 4 14 2 5 3 0-3-16 4-15 37 30-1 10-7 16-2 22 4-1 4-3 1-16 2-3 5 2-1-18 4-9-5-6-6-17-7-7-5-21-4-1-2 8-2-1 0-15 4 2 11-3 10 13 11-5 10 6 0-7 4-2 7 11 2 6-5 0-2 3 2 25-10 14-19 44-15 14-5-16 3-18-5-2-2-9-2 5-15-13-7-1zM4524 1931l-11-8-1-11 19 5 1-8 8-1-2-5 5-5 4 4-5-1 2 4 10 0 5-5-7-4 3-2 5 2 3 8-8 6 1 3 8-4 8 8 6-13 11-3 3 2-4 4 6 2 7 10 3-1-1-3 1-3 3 1 6 6 7 1 5 11 10 7-2 2-19-15-2-1-3 4-27-14 1 7-7-5-8 6 5 7-9 6-4 0-4-11-3-2-11 6-7-3 0-3-4-2-2 4 4 8zM2259 1794l4-1 2-8 3-1 7 2 8 0-2 4 8 6 2 5-7 4-2 17-8 1 0-8-5-5 3-2-4-9-7 2zM1066 2097l6 13-11 10-7-8-12 8-6 0-3 2 5 6-2 5-7-10 2-10-7-8-1-6 6-12 23-7-2 7 4 7 1-3zM3307 3010l-8 2-1-5-7 19-5-5-6-2-2-5 6 3-1-10-8-12-5 22-15 15-2 7-6-4-1-8-7-4 3-6 5 1-6-6-2-4 3-2 5 1 1 5 2-7 4 2 6-6 4 3-1 10 3 0 4-11-3-5 5-12-8-8-1-8 11 12 8-25 6-4 1-5 4 0 1-4 3 5-7 12 3 1 0 5 3 0-6 16 0 15 6-4 6 14 6-11 1 8 4-6 2 3 3-19 4-4 2 3-1 12-6 11 3 13 5 6-4 1-7-8 0-5zM3805 3766l5 5-2 2-3-1-22-19-11-3-2 0 6 10 6 4-6 2-19-17 3-3-2-5-7 8-6-3-5-7-3 14-6 1 0 11 4 7 6 3 2 5 11 5 0 3-9-6-18-2-3-9 4-4-1-4-10 2-2-5 2-1-4-2 9-13-16-13-2-19 22 18 3 0 0-4 17 9 2 2-1 5 3 3 2-6 9-5 15 3 3 5-2 3 13 8 11 1zM3534 3931l3 0 0 3-8 7 0 9-6-3-6 5 7 9-1 3-6 3-5-4-2 2-3-3-2 3-5-1 7 13 0 5-6-6 1 6-10-1-7 2-7-9-9-3-2 2 12 13 1 5-4 4-11 0-3-14 3-2-3-4-2-12 4-18-6-1-1-3 0-6 5-7 11 3 11-2 5 4-20 4 2 21 3-1 12 4 5-1-5-3 2-12 12 8-5-12 8-2-5-5 5-7 11-1 6-9 10-4 1 2-8 6 3-2 2 3-6 10 6 5zM5648 2971l-8-2-1-3 17-10 6-9 6 0 4 4-5 8 10 11 2 16-10 2-12 13-3-4 1-7-8-7zM5724 4032l9 6 3 17 11 4 1 4-7-3-1 3 12 13-11 0 2-4-8-7-11-1-2 12-6 8-16-1-1-2 8-5-1-5-9-5 1-2 7-1-4-5-11 0 0-5 8 1 5-3 5-16 7 1 2-2-4-6 0-9zM3253 3706l-2-10 6-26 6-9 2-8 3-1 5 16 7 1 4 5-11 5-4-5-3 7 9 12 6 22-1 3-9-5-6-9-6 3-1 9-7 0-4 16-1-14zM1332 3073l8-2 10-8 7 5 4-4 8 3 9-6 3 1-7 15-5-6-5 5-1 4 5 4-1 4-5-2-7 11-20 2-11 5-3-1 12-14 8-1 0-6-5-4-14 3-8-2zM6317 4858l4 5-5 7 5 0-3 6 1 5-16 5-1 11-6 12-2-2 1-7-5-6 8-8-9-1-2-3 7-8-5-4-10 0-4-5 4-9 10-6-9-4 6-5-3-10 6 0-3-9 4-4-2-4 7-3 5 3-3 19-4 9 6 13zM2056 3226l-3 3-1 6-23 5-1 2 5 7-5 6-6-7-8 4-23-8-7 3 0 5-12 1-2 2-10-7 18 0 7-16-3-5-9-2-16-11-6-16-6-2-1-4 9 1 4 4 9 0 10-5 0 5-5 3-1 4 6 7 21 12-4-14 3-3 10 6-1-7 6 1 5-10 5 8-5 5 5 4-4 8 1 2 6-2 4 7 11-6 11 5-1-6-5-4-6-16 1-3 5 5 4-4-6-7 1-7 12 12-2 5 4 6 1 9 7 1 2-7 5 7 9-3 5 3 14-1-15 6-9-2zM955 2983l-8-1-35-18 13-14 9-3 7-10 10-3 6-7 6 13-3 35-2 7zM1822 3349l23 2 5 5 3-1 9-10-13-1 13-6 5-6 7-1 4-10 13-16 13 5 5 18 7 0 3 6 9 6 3 5 6 1-1 5-5 4 2 5 13 7 34-9 8-12-4-11 3-10 24-12 14-15 25 18 4 8-6 0-8-7-25 8-12 8 0 13-4 7-26 17-31 0-18-4-13 1-13 5-3-1 7-6 20-9-4-7 3-3-8-4-9 8-15-2-6 5 3 11-2 4-7-3-12 2-19 9-6-5 0-7-15-3zM1353 3123l6-2-1 10-9 9 10 2-5 5-6 1-2 4 7 8-7 3-12 9-10 15-10 0 5-6 6-2 2-3-3-6 3-4 10-1 0-2-2-3-11-1-1-7-16-4 1-9 11-8 4-10-13 7-2-3 7-5-6 0 1-4 11-6 12 1 16-5-7 10zM1039 3837l3 8-4 10-8 11-11 7-9-2-3-10-5 0-3-6-31-12-7 0-5-5-7 1 5-6 9 2 55-20 13 7zM2371 4379l23-24-1-7 7 0 8-8 1-3-6-3-1-5-4-3 1-6 7-9-1-5 11-8 4 15-13 4-2 6 6 1 8-5-1 12 12-5 5 1-1 17-4 7 3 26-5 8 12-1-2 14 3 6-9-2-3-9-7 11 0 12-4-1-4-19-3-6 1-3 9 0 1-12-24 1-5-3-8 0-27 22-3 0 5-8zM5719 3934l-9-5 1-5 7-2 1-7-9-1 7-6 7 6 2-5-4-3 2-2 18 8 4 5 21-2 12 4 17-2 12-8 10 1 8-14-3-6 2-1 24 12 1-4-6-5 8-11 0-7-5-4 6-6 0-14-1-4-6 1 9-10 4 21-1 17 8 2 0 3-5 3 5 12 1-9 9-7 4 13 8 7 7 2 4-2 5-9 10 8-14 11-3-5-2 4-6-4-8 4-5-6-6 2 2-6-13 12-13 6-5-1 2-6-9-1-5-5-17 17-2-5-4 6-10 3-7-3-11 7-3-5-7-1-13 7-3 0-3-5-8 3-10-1-5 5-7-4-2 4zM3634 2386l7-28-5 2 5-14-3-3 2-8-6-7 4-3-4-5 38 10-7 13-6 2 2 5-5 19 6-4-1 6-5 2-5 12 3-2 0 19-3 2 1-5-2 0-5 5-3-6 5-9-1-6-4 3zM2770 2885l-7-4-1-5 16-18 6 5 2 10-2 11 10-2 6 7 6-4 6 23 1 19 4 3 3-9 0-9 2 1 0 27 8 1 1 4-3 5-8 0-3 4 2 2 11-1 7 8 3 0 2-9 3-1 9 6-1 12-7 1-6 5-4-10-7 4-5-4-5 11-6 1-2-17 4 3 3-2-8-10 0-14-5-6-8 5-1-15-5-5-8-1-2-4 10-5-2-11-7-8zM1995 3787l-12 12-11 19-9 6-3-1 1-6-6 0-5 11-20 19-4 6 3 2 10-3 3 2-11 10 1 6 15-11 15 1 5-4-1-8 5-4 2 5 6-6 2-6-2-9 11 17 13 7-2 4 3 4-7-5-8 0-11 10-8 1-15 16-6 34-6 6-8 1-16 11 12-17-4-3 15-13-6-3 10-8 3-8-17 5-9-5-7 1-3-4 8-11-3-8-26 18 5-6-4-6 11-8 10-19 7-3 8-18 4 0-5 16-5 6 1 2 3-1 12-8 6-11 28-29 4-1-5 5 3 2 19-19 23-9-2-2 8-6 25-3-22 8-9 9-13 3zM3273 4187l-4 3 2 6 13-4 3 2-3 8-13 10-7-12-4-21-14-10 4-2-4-5 1-6-7-11 1-5-9 1-3-3-4-14 2-14-6-5 0-3 3 0-1-4-7-2 5-5 6-2 1-10 5-4-2-3-37 11 8-8-3-3-8 1 10-19-6-16 7 6 8-10 5 4 8-1-4 9 1 16 9 6 12 4 1 8 9 7 0 23-7 16 1 3 7-3 9 10-7 9 9 13-8-1-1 6 5 4 2 7 8 4 6 8zM2330 3980l-1-5 3-1 8 6-5 4 1 1 12-2 18 3 20-3 11-10 13-1 2-6-6-8 3-9-2-4 7-18 4-3 8 2-7 15 3 16-5 20 23 5 1 5 7-7 6 3-4 11-10 3-4-9-30-5 4-6-9 5-10 1-4 6-10 1-8 14 1 4-12 12-11 25-6-2-12 10 2 7-6 5 0-7-6-3 1-3 6 0-1-6 10-7 1-11 3-6 8 1-1-7-15 2 3-13-3 2-7-2 11-12-3-6-6-2zM3125 3411l22-16 6-1 12 6-4-20 7 0 9-6 4 2 4 9 3 0 9-10 10-3 9 4 4-4 27-11 18-1 19 21 3-2-6-16 3-5 4 14 8-2 6 9 0 3-5-1-4 11 9 15 0 6-5 0-2-14-11-11-21-11-4 3 7 3 6 7-19-1-6-3 8-7-9-3-4 1-3-3-7 12-3 2-7-7-7-1-4 7 0 13-12-17-11 8-7-5-10 7 0 30 9 10 18 2 6 4-32-2-10-13-5-4-4 2-3-7 10 34-5 4-5-6-4 2-18-6-7-8-17 6-6-11 4-14-6-11-4 3-3 14-7-1-16-8-8-9-21-2-6-14-6-5-11-4-7 3-8 8-1 4-9 6-17-7-8 4-13-11-7 0-6-5 2-4 36-3 10-5 3 2-3 6-9 7 0 4 5-2 3 6 6-2 7-18 9 1 7-2 11 4 6 9 6 4 21-6 10 7 23 0 7 4 11 17 5 3zM2142 3530l-4-3-2 5-7 3-3-3 8-8-3-2-16-3 0-12-12-9 8-1 12 9 6-4 10 4 2-4-18-16-16 0-9-6 17-15-2-4 4-6-4-7-6-2 5-5 18 1 1 12-3 6 6 7 0 15 10 16 4-1-1-6 3 1 5 7 2 13 14 12-3 4-15-6-1 12-4 4zM2620 4247l-3 2 5 2-3 4-7-2-13 11 1 10-10 25 2 7 8 7-1 4-12 9-6-4-5 3-2-4 5-6-2-7-7 3-5-2 4-2 1-6 6-4 3-12-3-8 11-32 10-11 11-2 2-7 9-4 3-13 8 1 3-6-1-3 11-10 5 9-3 12-5 1-3 13-8 7-2 10zM2690 3900l1 4-10 14-16 1-12 9-6 7 0 2 4-2 0 8-9 6-22 28 4-16 13-24 2-13 27-7 11-16-3-3-13-3-5-8-7 10-9 6-8 9-4 1-5-11 8-2 3-9 5-3-3-2 8-4 10-1 2-8 4-2 8 6 2 9 9-3 4 7-1 4 7 2zM948 2242l-9 0 1-9-7-7-3 0-2-8-5-8 13-10 9-1 3-15 9-7 6 2 2 9 3 0-10 6 5 7 4 40-4 7-1 22-4-9 1-11-14 7zM3296 3094l-4 1 0-3 12-9 2-15 4-11 6-2 2 1-7 11-4 16-6 9 5 10-2 12-3 3-6-2 3-2 2-6-2-14zM4054 2921l-2 9-5 1-8 7-9 21-1-17 7-14zM4071 2915l-6 14-3 5-4-1 3-15-2-5 8 0-3-16 2-6 7 16 6 0 5-11 32 24-5 4-8 0-4-9-10-7zM3312 3634l-9-9 5-4 1-6 11 7-5 5 8 3 23 1 0-3 12 3 2-4-5 0 4-3 10 5 1-5 15 2 10-8 17 5-7 3-9-4-4 2 1 6-7 2-10-2-8 7-5-1-11 5-11-7-4 6zM1993 2930l-10-14 3-1 8 6 5-1 0-16 7 10 6-3 2-9-7-12 19-18 0 5 4 0-4 5-5 0-2 10 9 20 13 5 4 12-5 4-5-7-3 1 2 10 5 5 7 1 16-8 10 0-11 5-7 9-1 12 5 5 17 4-5 17 1 5 4 1 5-6 8 2 0 4-10 1-1 11 6 10 15 3-8 11 1 5-5 2 8 5-2 4 8 7-3 4 12 10 4 9 11-1 1 3-8 5-2 8 5 12 6 6-1 5 4 1 3-3 3 1 3-5 10 9-4 5 3 13-3-4-5-1-4-6-14-7-5 11 0 7 3 6 12 10-17-7-4 4-7-7-1 12-10 6-3-3 0 14 16 3-5 7-2-3-8-1-11-16 1-4 7-1 12-8-4-7 18-26 0-13-5-2 7-2-2-10-6-2-4-15-18-14-1-8-6-8-11-8-2-11-7 3-2 4 6 25-3 12 4 7 0 17-6-2-4-9-10 1-5-3-1-2 4-1 13 0-1-29-3-4-11-5-10-11 6-1 7 10 6 0 5-13 10-7-3-5 6-3-9-8 0-4 4-2-6-4 2-8-1-7-14-2-3-3 0-6-6 3-15-3-2-4 2-1 11 4 1-8-2-8-6-3-7-19-4 4-6-3-8 4-2 10zM3203 3534l0-10 5-3 1-4 9 0 3 2-1 7 3 4 19-3 1 2-2 3 20 12 4-3 26 0-3 3-5-1-30 16 0 15 4 6-2 3 2 4-2 4-5-8-2 3 4 5-2 3-15-16 0-10-5-5-1 10-5-15-8 1-5-17-9-4-7 4 1-10zM3139 3523l5-1-3-12 3-3 12 6 4-7 10 1 8 12 3-9-4-7 4-3 3 10-1 9-9 10-6-1 0 5 3 19 5-2 6-11 3 6 10 7-5 9-5 3-4 12 4 8 0 7-12-26-5 2-1 6-7 1-5-3-4-16-13-13zM3073 3597l1-12-3-9 6-7 8 4-1 9 5 8 15-5-5-10-5 5-3-3 5-17-3-2 1-3 4 1 3 4 5-3 6 1 7 7 3-9 1 2 3 8 3 2 3 16-7-2-3-9-2-3-2 1 0 11 7 26-2 6-11 5-2-15-9 2-11-3-3 2-7 13-11-16zM2829 4189l-1 13 4 4 1 10-2 4-9 3-4 7-17 3-22 14-14 2-22 10-4-2 1-3-6-4 12-5 4-8 5-2 2 3 4 0 2-5 13-7 2 8 8-4 4 2 4-6-3-5 5-14-11 3-6-5-8 0 5-9 1-10-9-15 8-8 4-10 4 3 0 14 4 20 2-2 3 3 9-9 5 2 7-3-2 6-4 0-9 10 5 12 8-14 4 14 4-6 0-12 7-12-1-5 13-8-1-13 5-15 2 1 3 22-2 12 1 8-2 2-7-6zM2781 4533l4-4-3-3-10 2-1-18-4-2 4-5 6 1 3 7-1 5 3 3 5-2 4-8-3-3 2-5 8 12-6 5-8 18-3 0zM3263 4385l-4 4 2 5-7 4-4-5-1-9-19-20-17-13 0-2 8-3 4-6 6 5-1 5 10 4 1 10 10 10 5 2 8-3-1 3 5 8-3 3zM2923 4474l-3 4 7 5-9 28 6 6-14 13-2-14-10-4-6-6 3-15-6-7 3-4 10 15 0 7 6-2 2-13-4-3-2-14 8-4 3-6 7-17-3-7 4-7 13-6 3 6 6-7-4-10 10-23 8-9 3-21 2-1 1 5 4-4-2-13 5-9-8-7-3-22-6-6 1-3 6 3 7 14 5 2 2 6 6 2 2 6 8-11-10-5 3-7 4-1 5 9 6-2 1-3-6-6 2-5 5 2 2-2 0-11 6-9 6-4-4-5 3-4 8 2 3-5-3-3 19-5 14 1 6 5 7 0 6-4-5-2 2-3 11-7 3 1-1 7-8 13-14-1-6 10-18-9-10 18-19 7 3 6-3 8 7 2-5 11 4 2 5-6 5 1 3 9-1 9-3 1-5-9-11 8 2-9-5-1-12 15 7-1-12 22 2 6-9 3 0 3 13 4 1-9 14-5 5 9-5 10 0 12 16 24-1 5-7 2-9-1 1-3-6 1-2-3 3-5-4-4-8 0-3-3 3-10-17-8-5-5-4-1-3 3-3 12 2 5 4 3 14-3-2 4 3 5-6 0-7 6 0 7 3 6-6 5-6 16 1 6 4-2-1 7 3 7-8 13 4 3 8-9 7 11 7-3 6 3-7 11-1 13-7 21-8 5-5-1 4-8-2-11 9-9-3-13-16-2-6-3-1-6-10 0-11-11zM2942 4447l-13 13 1 5 9 3 4-5 8 7 3-16-5-6zM2235 3532l-12 15 1 21-25 24-3 7-19 16-35 18-26 10-5 0 7-5-5-5 10 1 15-9 3 3 13-15 2-7 9-4 22-23 9-13-2-1-8 4 1-7 7-6 7-1 1-5 13-8 5-8-1-4 6 0 1 6 6-5zM5942 4152l1-4-3-1-6 7 0 6-3 0-4-10 10-3 4-6-17-1-6 5-9 2-10 6-12 11-6 0-8-6-1 13-6-10-7-4-4 9 5 10-10-7-15-1 2-4 12-3-14-2 10-5-1-7-4-3 1-2 16-3 3 13 8-3-6-3 1-9 17 5 11-2-16-6 2-3-7-7 1-2 9 5 1 4 24 11 9 0 8-5 29-1-3 6 13 9 14-6 3 6 25-3-6 8-19 5-16 0-15-9-5 3zM5926 4721l18-8-10-5-10 0 4-3-4-4 5-2 15 4 5-4-4-3 6-5 9 4 7-7 10-4-1-7-20 5-2-4-5-1 14-7-17 0 12-8 14 0-2 6 11-4 3 4 8-3 1-4-3-6 4-7 8 2-4-8 2-2-4-3 2-4 7 1 3-3-12-7 5-4-9-4-9 3-1-4 13-1 2-2-6-6 15 9 10-8 1-7 9 2 4-2 13-16-3-2-7 3-2-3 8-2 10-10-4 17 11 4-8 7-10 0-2 3 10 1-1 4-35 12-3 5 28-6 4 2-7 3-6 10-12 10-1 2 3 3-7 1-6 6 4 2 13-3-7 3 2 4 9-4 30 3-2 3 6 2-1 4-13 0 1-4-10-3-16 1-2 8-19 2-17 16-12 4 7 1-1 4-17 2 0 4 3 2-2 4-7 0-9 13-5 2zM2885 3071l-5 1-1-3 12-5 16 9 17-5-6 14 15 7 3-1-2-16-3-9 2-2 6 8 2 18 4 3 12-6 23 4 4 5 3-3 11 5 7-3-8-16 7-16 6-6-5-18 2-1 6 3 7 11-2 36 4 4 5-6 4 5 4-2 9-14 1 13 3 3 28 10 4-2 4-8 7-5 10 0-3-18 2-4 10 6 6-17-2 21 5-2 14-21 0-5 4-6 4 6-1 18 10 12 4 0 1-11 4-4 2 16 8-7 4 4-3 18-5 10-3-4-1-15-9 12-3-3-7-20-5-3-5 5-4-8-9 13-9 4 2 8-2 5-14 3-16 11-6-6-10 9-2 9-5 3-3 0 1-7-4 1-5 12 5 4-1 3-10-4-3-6 7-14-3-14-3-2-17 0-6 7-13 0-9 15-5-2 2-5-6-5 2-3-1-4-7 0-2 13-3 0-8-7-6-15-5 5-7 0-2 2-6-1-6 19-3-18-10-3-9-7-4-1-11 11-3-1 8-17-1-4-10-2-6 5-1-3 3-1zM597 1741l-3 8-23 1 1-13 7-7 16 2 3 4zM5884 4399l5 4 0 12-9 15 15 7-1 6-7 3 8 4-3 6 13 5-9 4 30 16-2 5-6-5-8-1 7 9-11 11 14 3-4 3-24-6 3-3-1-3 4-3 12 2 4-3-14-1-2-4-13 4 2-9-9-2 5-3 18 1-33-10 1-5-4-4 12-3-5-8 9-3-4-8-6 0 2-6-3-2-7-1 7-3 1-5 9-1 2-4-1-8zM4977 2078l-3 2 1-20 6-4 2-6-5-3-5 8-3-13 5 2 12-6-5-32 8 19 3-12 3 33 6-7 8-1-24 20-1 3 4 2-5 4-2 11-3-7zM4640 1856l-2 4-19 7-10-5-3-6 5-2 6-11 2 1 1 11 9-7 3 6zM4636 1987l-1 6 3 0-1 6-7-3-2 2 4 5 2 17-11-9-15-4-11-13 8-7 9-3 8 8 1 4 2-3 4 0 5-7zM4531 1843l11 8-12 16 2 2-4 1 0 9-3 5 1-9-11 0 7-8-10-5-5 1 7-5 0-8 13 4-1-6zM3648 2234l-10 1 16-22-5-12 5 4 9-3 10-13 6 0 0 4-4 1-9 14-8 3 3 12zM3605 2250l3 5-2 10-8 11-9 2 3-10 10-14-7 5-2-2 4-16-5-4 1-4 6-3 1-3-3-3 9 4-4 5 3 6-5 9zM3576 1849l-1 3 3-2-3 8 1 9-2 4-3-4 3-8-7 8-9-3 2-3-4-2 0-3 8-15-2-6 15 10zM3258 1608l-12 2-3-3-4-5 5-7 8 2-1 5 4 4 8 0 5-6 9 2 13 22-1 6-12 1 0-20-2-2zM2721 1656l-1-8 3-4 14 4-5 7-9 1 9 13-4 4-12 4zM2708 1857l9 4-2 4-9-8-13 0-4-4-1 8-16 18 6 9 5 1-9 19 12 14 0 15-16-7 4-7-2-7-13-10-1-7 2-4 3 4 4-1 6-8-8-14 11-22 9-7-6-7 8-2 3-7 3 0 3 17-7 0 4 4 12 1zM2519 1917l-5-5 8-11 3-1-1 8 2 1 7-11 15-7 2 16-10 17-5-2 0-6zM2182 2028l-24-10-4-5 7 1 7-4 4-11-5-6 2-2 10 5 14 17 5-1-6 6-20-7 16 10 1 3zM2235 2198l-11-4 16-6 19 17 28-14 2 3-27 22 5 5-10-3-5-4 1-11-12-7zM2301 2261l-15-11-12 1-3-7-17-16 14 3 18 11 4-3 6-10 2 3 7-1 9 4-5 8-5 1 1 5 7 6-1 3zM2382 2091l0-6 5 1 7 17 10 12 3 14 6 6 16 0 14-4 4 5-3 2-37 4-5-19-14-22-1-7zM2438 2220l7 0 12 26-13-7-6-7-8-1-2-15zM2517 2174l1 5-34-9-15-10 27 9 19-4zM2491 2123l9 11-4 0-6-8-3 2 3 7-14-8-10-1 10-13 5 5 9-8 3 10zM2452 2068l-5-5-9-17 7 4 11 15 20 12 12-3 7 1 1-3-5-7 13 3 2 5-9 8-16 4-24-10zM2539 2152l4 0-8 7-8-10-3-9-11-5-1-8-6 1 11-4 7 9 4 1 0 4 4 0 1 7 5 1zM2570 2209l-4-2 0-12-13-21 3-12-3-11-2-2-7 1 1-5 6-5 2 7 4 0 6 7 7-4 4 8 0 7-7 7-10-2 1 5 11 12 2 8-4 3 10 8zM2862 2196l-6-13 11-1 4 4 2 6 7 6 6 18-3 1-2-5-4 0-2-4-4 2-3-9-5 8zM1762 2248l-1 8-11 7 1 5-6 3-4-10-8-3-3-3 9-2-9-10 0-5 6 2 3-2-2-6 4-5 2 7 7 5 4 10zM1083 1833l0-4 10-7 13 3-6 11-3 0 1 6-3 3-7 0zM987 1916l11-13 1-10 8-6 3 9-9 9-1 8-6 2-6 10-3-3zM798 2492l-3 2-2 10-2-4-1-18-8-5-6-10 0-4 7-2 3-8-3-13 5-3 4 4 6 17-1 18 3 16zM721 2469l9 15-7 2-11-27-10-9 0-40-6-21 5 3 7 22-1 31 15 12zM732 2045l-8 14-15 4-8 6 29-31 3 1zM2739 2956l-7-5 9-15-2-8 12-4 11 3-5 4 4 5 0 6-7 1-6 10zM2732 3252l12 7 5-3 6 2 4 8-7 2-4-7-6 9-5-3-21 1 0-4 3-3 3 1 1-6zM2227 3072l-6 9-8-2 0 4-8-2 1-7-6-5-6 3 3 4-3 1-11-4-1-6 3-4-3-4 2-1 0-8 4 0 10 7 12-3 0 16 10 1 5-3zM2365 3357l1 4-5 2-1 5-7 1 2 7-5 3-2-6-6-5 7-13-6-4-6 8-3-5 6-8-12-1-3-14 3 0 7 11 10-3 17-11-6 11-10 5 1 2 7-1zM1921 3126l-7-1 9-11 0-7 9-7-1-5 8-4 13 2-1-7-5-3 4-7 1-6 3 2 3-3 3 4-2 4 2 8 12 9-9 4 0 3 8-2-6 6 0 13 6 0 2-6 2-1 7 10-12 11-3-1-8-9-9 1-2-2 1-2 6-1-1-8-3-3-8 3 0 5-3 2-12-1-3 3 5 1zM1942 2900l-13 2-12-3-6-5-1-3 5 0 4-6-2-10-8-11 14-5 2 1 0 5 6-3 8 3 2 8-7 1-2 8 6-4 6 10-10 2 1 4 7 2zM1667 2454l0 15-2-2-3-24-17-22-8-22-14-13-9-3-10 1 15-8 22 19 11 13-3 8 1 8 13 11zM1486 3087l-2 5-8 7-4 8-6 4-4-2-3 11-18 16 6-14 7-4 8-26 15-8 1 7zM1331 2996l-1-3-18-16 5-1 6 7 11 3 0-7 6-2-2-6 5-3 4-16 6-2 22 6 1 7-21 0-8 10-2 8 4 5-4 1 1 5 6 4 8-4 1 7 9 3-6 1-11 8 1 3-5 3 13-4-11 13-22 2 8-5-7-2-1-3 8 1 6-2 5-11 8-2-3-3-16 0-3 3 2 5-2 4-4 2-2-8-5-4zM1916 4320l-1 14-3 3-7-10-23 1-28-9-4-3 3-4-2-8-12-12 0-11 5-2 1 10 5 3 3-9 7 1 7-2 7 16 8 4 5-8 2 3 1-2 11 11 10 3-4 9zM1937 3286l7 2 10 9-13 13-9-9-6-11-24-2-11-11-12 1-23-6-7 1-22-9-2-5 12 3 14-3 21 10 17 4 5-13-4-12 1-9-6-9 4-4 10 11 1 12 6 10 0 18 8 3 11-3zM1159 3062l-4-3-4-16 6 2 4-10 2 2 2-4 6 7 2-6 3 1 8 8 11 25 10 6 5 8-4 5-7-2 3-9-10 1zM1055 3761l0 12-10 5-9-1-7-9-5 2-2-10-10-9-12-23 2-7 7-1 7 2 6 11 32 24zM831 3984l1 4-3 2-7-6-1-6-5 2-10-3-4-9 1-5-11-3-9-6 4-5-9-14-13 0 1-7 3-2 14 6 24 4 8-2 2 6 14-1-1 5-5 1-3 12 3 9 6 7-1 5 3 4zM1025 2815l-2 6-12 6-14-11-5-10 4-4 7 1zM1238 2194l20 9-12 17-6-6-12 0-13-8-2-4 5-1-9-1-3-7 8-2 12 9zM3169 3159l-1 6-6 4-12-8 1-12-4-2-1-20 6-7 4 13 13 12-2 8zM2972 2963l-7-7 8 0 1-15 3-4 4 0 2 18-4 26-2 2-3-2zM3873 2903l-8 0 3-4 16-7 3 2-5 9 2 12 13 8-4 24-3-3 1-7-4-5 3-8-11-2-3-18zM4011 2901l3 23-5 17-3 5-4 1 8-26 0-8-12-3 7-8-7-11 5 2 4-10 7 10 8-4 4-9 10 2-10 12-13 4zM4204 2893l-5-3-4-14-15-20-3 7-4 1-9-17 8 4 1-5 10 3 3 6 9 4-4 8 3 5 10 2 3-5 3 15-3 15zM4119 2941l4-8-4-5 7 1 13 14 3 13-4 2-4-1-1-13-3-4-4-1-4 10zM3693 3355l-1-3-10 12-3-9-12-2-2-4 4-9 14 6 3-4-7-9 2-1 15 14 3-8 3 0 2 20 4 2-8 0zM3581 3750l10 3 0 4-10-4 2 5-3 3-10-5 3 4 1 12-14 3 2-5-4-6 3 0 2-6-9-6-2 1 1 3-8-2 3-8 8-4-14-7-7-8 3-10 7 4 22 2 6 11-5 5-4 0 2 5 8 8 4-4zM3096 3466l6 2 4 7-3 1-10-6-4 2-3 4-1 9-9 7-3 9-4 3-5 9-5 1 0-32 3-3 13-3 9-8zM3348 3548l19 6-2 3-16 4-5 18-10 7-9-13 9-4 0-5 6-3-1-5-4-8-17-7-4-6 18-15 5 1 4 5 2 5-3 5 2 2 16-2 7 2-8 8-11-7-3 2zM3400 3266l-1-7 11-10-1-26 3-4 2 23 3 7-1 7 10 14-4 2-12-9-7 4zM3443 3273l1-9 10 4 6-2 4 11 7 6 11-3 3 2-2 6 5 3-12 6-5-11 0 8-2 0-9-6-4 1-1-5-5-1 1-7zM3385 3413l-3-4 4-13 5 3 13-5 15 12-9 2-5 8 6 4 0 20-5-2 0-4-6-1 0-3 6-3-3-8-5-2-5 2 3 4 4-1-3 4-9 1-3-4zM3254 3163l5 2-11 7-1 27-4-5-5-1-6-9-2-28 5-4 0 13 4 4 2 10 5-13zM3096 3198l-4-3 6-19-3-4 14-12 1 9-10 17 4 5 9-2-2 11-11 6-3-1 2-5zM3048 3254l5-6-2-24 5 12 6-3 11 7-7 13 0 9-4-2 0-11-3 1-2 6-6 5zM2794 3264l-1-25 11 2 2-3 3 1 11-3 0 5-14 4 4 1 2 6-6 14-8 5zM3528 4139l5 5-6 5 0 4-10-1-13-6-3-4 14-4-8-5-2-4-13-9-1-8-8-14-13-11 0-5 5-3-4-4 4-3-7-4-1-3 5-3-7-12-14-8 12-15 8 0 16 13-7 2-20-4-1 5 13 6 4 8 8-1 4 17-7 2 6 6-4 7 2 3 9 7 11 14 0 7 24 15zM3456 3743l-1 2-6-4-3 12-4 1-1 10 5 11-3 12-5 3-9-6 0 7 3 7-19-7 12 18 12 3 4 4-5 6-5 1 3 5-3 4 0 7-4 1-4 5 11 16-15-5-1-28-10-11-1-10-9-9 6-6-1-13 21 1 8-5-2-5 2-8-11-4-3-4 2-6 5 5 6-2 8-15 6-6 14 4zM3004 3554l2-23-3-4 6-15-3-8 9-11 8-3 8 2-3 11 3 3 8-10 3 1-9 17 6 0 2 6 3-4 2-15 4-2 2 6-3 10 4 4 0 16-5 2-4 6-7 0-2-5 2-8-5-6-6 7 0 14-8 17-8-9-5 3-2 0zM2705 4750l-2-5-5-2-11 3-8-7 3-5 3-16 6-6 6-13 1-11-7-8 4-8 3 0 7 26-11 25 5 5 7 1 20 23-1 4-5 2zM2614 4685l-7 1-9 8-2-9-5-1 11-8 7 0 18-12 12-5 4 1-14 10-3 7-11 13-2 0zM2503 4003l3 0 1 4-12 12-3-7-6-2-13 5-11 10 0 4 7 0-4 5 1 12 6 1-6 8 7 2 20-6 4 1-19 13 7 6 2 6-7 3 1-6-12-2-2-3-13 4 1 8-10 2 5 11-3 4-7 1 1-8-11-7 6-4 2-8 6-1-3-4 12-4 7-19-5-7-8-1-11-6-13 0 2-5 27-7 6-7 7 1 23-10 9 3zM6481 4801l2 6-8 5 4 8-1 9-13 3 4-4 0-3-4-1-24 5 9-7-1-5-6-3 9-3-16 1 14-6 5 1-1-4-6-3-8 6-10 0-5 6-2-1 1-7-6-2 2-4-5 0 1-4-6-2 13-6 22-21 5-1 14 11 2 5-4 4-7-6-15 5 1 6 14-2-7 8 28-12 10 6-16-2-5 4 8 6-6 6 1 3 4 0 5-6zM6141 4736l12-1-1 5-10 4 4 2-1 4-10-3-15 6-21-3 4-3-3-2 10 0 2-1-5-2 3-1 7-1 21 4 5-5zM5829 4385l-4-4-2 3-5-5-3 0-6 3 2 3-24 7-9-1-4-7-5 3-1 5 6 10-18 2 10-7-3-2-8 4-9-4-1 6-6 1-4-4 4-9-21 6 0-3 8-3-6-4-6 0 3-4 14 3-3-2 4-9-2-5 6-3 3 1-3 7 11-1-1 5-6 5 7 2 4 5 6-3 4 1 6-2-5-4-7 0-2-4 19 1 4 5 5-2 0 7 3 2 21-10 3-2-1-5 20-5 2-10 6 2 5 9 14 0-2 5 9 8-1 4 17 4 7 7-22-7-6 3-5-4-4-13-17-4-4 2 6 14-1 2zM5945 3984l-20 9 4 18-7-7-2-6-7 20 5 10-11-6 4-8-20-1 7 8-2 2-9-10-18-5-5-8 12 9 0-12 11 10 0-9 7-7 4 0 6-9 4-1 3 7-2-14 6-7 6 2 1 13 21-1 4 0zM39 4535l-17-13-4-10-18-1 0-4 13-5 13 7 2 8 15 10 7 13 4 13-4 6-2-1zM2265 3754l-7 2-5-6-1-6-17-2 6-9 13 3 15-15-7-2 1-10-7-3 8-4-13-7-2-6 13 4 10 0 8-4 15 4-1 8-7 3-7 10 3 4 17-13 18 7-5 4-12 1-10 7-15 2-6 7 5 1 0 3-14 2 5 2-4 8z";
  var RIVER = "M3297 3370l6-4 19 8 9 11 14 6 8 18 3 37 19 30M2863 3398l8-9 23 9 35-8 9-9M3577 3528l24 6 22 12M2510 3628l7-24 34-50-9-4 1-4 11-8 17-25 6 3 8-2 22-17 13-18-1-5 24-33 3-15 21-12 37 2 7-3 14 10 21 7 0 24 8 7 7-4 10 2 25-3 11-10 10 0 11-13 6-20M2346 3810l17-3 11 4 14-10 10 2 13 8 20-8 55 15 14-7 1-11-10-15-19-3 15-10-7-17 7-8-9-22 18-21-2-6-11-1 6-27M3411 3623l9 1 2-3-8-16 8 1 2-7 8-2 0-22 19-26 0-15M3268 3652l8-18 14 1-3-10 6-5M3227 3772l4-20 16-20M2771 3746l-12 2-10 18-7 5-32 1-8 3M2781 3840l8-13 17-4 11-12M2683 3853l-15 8-7 10M2892 3890l15 6 5-4M2826 3885l5 1M3009 3914l8 6 47 12 22-3 8-8 2 5 14 11 13 2 11-4 4 3 15-7 3 8 8-15-9-22 4-19-11-21 0-11M2620 3977l-14 18 3 16M2573 4079l-6 25-30 20-9 14-2 17 4 14M1565 4467l8-16 13-12-11-7-11-18M1235 4953l1-6-7-6 20-8 4-8 19 8 3-6 6 2 0-7 6 4 4-3 13 13 30-3 9 6 3-2 5 6 9-5 14 1 40-16 6-13 6-46-9-36 4-43 12-26 21-20 34-47 5-21-1-16 3-8 14-13-2-17 9-19-6-9 3-8-7-3 4-33 10-8 25 9 10-2 13 4 2-11M2251 4544l-2-11 6-9-3-2-50-16M2442 4685l-16-11-8-18 11-8-3-5 6-9-5-7 3-7-5-3-13 2-11-8-17-3-9-10-16-1-9-10-23 3-37-8 6-5 28-6 20-16-14-5-7 4-8-4M2462 4743l0-13-11-9M8 1557l19-9 6 12 8 1 19-8 4-8 3 6 6 2 11-10 15-1 2 7 3-1 11-15-11-2 1-5 23-9-10-10 6-3 7-30 11-4 13-17-3-7-12-10 4-29-22-18 1-8 8-5-3-6-24-1-6-6-17-4-14-17 0-13-16-7-2-7-13-1-5 7-1-14-8 3-9-11-10-4-3 2M1748 2879l5-13-10-8-4-25 13-40 13-8 10-13 1-22-5-26 4-53-22-42-17-11-19-25-11-8-2-10-5-3-36-4 0-31 4-8 30-21 4-9-4-10 2-9 41 19 8 0 7-6-8-16 1-6 5-15 8-5 5-11 7-3 3-11 8-3 9-17 10-6 30-7M1866 3080l-6 12M1944 3192l-20 4-17-13 0-11-11-2-6-6-11 2-2-7M3318 3056l19 17 22 2 25-19 32-42 13-35-2-19M3164 3099l1 8 5 5 16-14 12 4 8-3 3 8 7-18 7-1 8-10 23 14 5 9 9-4 15 5 9-7M2255 3241l19-6 11-12 8-18 15-6 6-16 15-7 9-32-1-25 30-31 11 1 15 14 19 49 40 11 1 11 54 27 11 11 15 7 18-1 8 4 38-14 10 3 10-4 11 2 10-5 11 1 35-13 0-4 9-5 29-13 2-11 11-11 0-6 20-10 36 8 12-4 26 4 7-12 9-7-6-23 40-29M2234 3244l10-4M2167 3257l28 7M2 3602l1 12 14 19 6-3 23 4-5 12 13 12 2 11 16 28 13 5 12-2 10 6 5 0 3-7 8 7 20-9 20-16 11 2-1-11 5-5 33-15 12 11-1 15 7 10-5 9 9 6-11 17 9-1 23-16 5-8 17-9 11-23 21-24 1-10 11-9 12-9 37-3 19-8 5-32-2-7 14-35 13-14 7-1 11 6 7-4 0-10-13-5-4-16 14-5 5 7 11 1 5-3 0-9 14-6-4-11 25 3 1-8 3 7 14 9 11-1 9-9 24-10 12 6 63 3 20 9 18-4 17 4 28-18 5-20 23-2 10-5 4-9-2-14M1276 4405l9-3 10 6 9-4 13 3 1-12 9 3 28-3 5-7-2-8 19-1 34-36 22-9 13 5 7 15 18 5 12 16 26-4-1 14-11 3-11 10 4 12 11 2 14-5 4 7 11 3 7 14 10-12 17-5M46 4555l-4 6 5 12 19 3 45-16 19 3 12-5 22-1 13 6 12-4 5 12 9 4 1 5 12 1 4 14 11 3 6 16 15 8 12 15 34 16 19 0 15 9 19-3 24 9 5-3 11-1 10 4 33-6 8 14 15 7 1 5-10 10 2 25-9 5-3 8 10 6 1 18 14 18 28 15 13 0M504 4793l35 18 19 0 14-7 4-6 12 1 61-17 15-22 12-4 20-21 12-23-4-8 5-8-8-17 12-4-10-8 7-17-3-10 8-2 21-35 8-3-8-14 19 2 15-19 1-7-5-4-1-6 11-15 17-13 0-8-6-7 8-3 12 4 5-3 2-8-14-12 0-3 11-14-4-11 7-2 5 7 4-3-2-8-8-3-1-3 15-6-6-25 17-21 14 1 14-6 22 10 3 6 9 1 9-8-3-15 8-9-12-3 3-8 11 4 15-3-5 12 5 4 13-13 17-2 8-6 31 5 7-7 13 5 5 15 7 7 13-5 4 1 24 30 28 1 20 11 20-6 11 0 24-15 28-2 18-9 23 5 22-5M904 2626l-12-1-23 10-7-1-15-5-23-17-8-1-19-19-27-1-6-11-31-13-33 8M620 1358l-8 2-16-5-20 14-12 43 1 13-4 13M560 1364l4-10-1-27 9 1 6-5 3-9-5-4 6-4 0-11M560 1364l-15 5-11-6 0-16-28-14M561 1438l-10-3-3-7 13-44-1-20M1064 3673l2-19-27-29-4-12-16-7-20 24-12 6-28-6-16 3-16-2-21-7-20-12-13-1-9-17-27-28-19-41-18-7-13-30 0-18 17-21 4-12-2-7-14-15-17-7-6-8-14-4-3-12-13-17-1-12-14-11-11-28-19-14-17-27-21-14-17-2-19-16-11-22-5-20 1-8 27-22 10-17 10-5 6-7 12-22 5-23 16-25 9-33-1-15-10-33 16-59 7-41-3-15 7-24-4-12-1-17-11-2-1-3 2-21 5-11 13-13 3-19-4-15-9-12 7-28-3-20 6-16 11-6 5-10-12-14 7-23-2-9-13-17-25-13-7-14-13-6-2-25 2-21-3-15-8-23-16-25-19-17-16-44-4-34-12-15-4-14-36-28-9-15-1-12 9-8-5-41 13-24 5-17 20-11 38-1 7-14-11-22 3-29-9-65-14-16-11-27 10-37 30-49 1-21-21-29 3-32-5-5-11 1-28-22-15 4-67-21-22 0-21-7-9-14-7-33-2-13 8-24-2-5-8 0-4-5 5-26-4-30 22-31 0-15 10-28 31-35 4-1 4 5 7-15 11 6 12-8 11-1 4-12 14-7 0-11 13-29M1564 4414l6-16 1-13 10-14-12-14 20-10-5-10 2-23 19-39-7-21 4-42-8-24-5-2-11-18-28-6-4-47-5-21-9-11-10-3-8-12 4-2 20 11 6-13-3-14 9-7-5-7-21-11-8-16-1-13 5-13-11-13 8-3 2-7-7-2-15 10-5-1-5-10 7-36 23-15 1-5-8-11 12-15-8-6 2-5 8-1-1-6-12 2-9-13-16-8-8 4-10-1M1265 3301l8 15 11-1 16 7 5-10 9 0 15-12 18 1-12 18 7 18 6 4 2 14M1356 3423l1 3M155 2331l18-11 26 5 13-7 5-6 7-38 22-22 34-22 13-22 14-12 34-24 8-1 4-15 8-8 0-18 14-8 12-16-3-6-9-1-5-20-7-6-6-20 1-12-8-21-9-11-4-34-10-24 1-7 18-27-16-23 20-39 19-22 7 0 8-17 4-14-5-23 7-8-4-20 10-11-2-11 14-37 10-11M131 2379l-15-6-16 16-6 1-8-6-6 3M80 2386l-15-6-31-28-26-10M6121 4720l13-1 7-5 27 3 5-10 11 5 8-3 12-13 20-13 17-5 3-8 16-5 12-18 49-45 15-7 6-10 0-33 5-8 11-7 9-21 36-8 27-19 9-18 12-12 4-12 10-8 21-31 0-33 7-22 6-2M5543 2534l-57 1-53 19-23 2M3473 4957l29-23 23-27 52-26 1-6";
  var DEEP = "M6500 0l0 3542-44 23-17-3-33 27-15 4-49-19-33 13-15-2-41-29-5 8-7-2-19 6-19-25-45-34-5-87-16-24 9-17 12 1 7-6 4-12-4-10 20-10 14-1 7-16 26 19 31-13 2 15-6 6 11 11 7-5 2-13 18 3 6-28 28-3 16-14 15 11 18-2 20 7 31-31 14 7 4 11-26 19-8 24-9-1 4 13 23 16 7-21 32 27 28-2 0-196-40-30-30 4-15-10-202-68-15-17 11-8 77 38 15-8 37-1 28 9 46 0 9 7 79 23 0-376-5 13-19-18-13-22 3-13-7-6-12 11-7-1-38-57-12-9-17 15-26-1-20 11-40-27-12 7-43-19-85 3-22-6-22-26 4-19-6-11-46-24-23-48-5-5-18 1-7-16 22-19-24-27 7-6 63 39 28 28 10-1 40 16 11-10 10 2 38 40 17-7 41 20 12-7 37 22 93-30 2-40 17-5 19-20 1-35-10-22 13-41-29-49 2-43 6-3-6-22 6-11-4-50-9-26-44-68-73-84-84-71-26-1-27 14-18-5-13 9-19-11-20 3-35-22 6 59 23 43-3 10-14 1-28-28-9-44-15-27-72-22-25-2-35-43-20 6-21-10-6-23 14 3-8-16 3-18-19-21-14 15 0 37-15 9-1 22-11 16 14 28 7-2 5 11-2 5-10-1 9 44-36-11-40-45-6 22-13-12-6 9-21-11-21 5-29-42 3-30 12-1 7-16 14-5 53-1 2-32 8-12-11-23 5-18-30-40-9-3-5-29-15-20-3 7-42-43-19 3-9-6-5-10 9-1 2-5-8-15-20 0-12-11-89-31-24 11-9-11 7-11-4-11-15-9-8 11-24-6-16-27-9 22-24 18-6 17-8 7-7-10-1-21-17-52-8-7-1 18-13 13-17-29-8-5-36 10-6 13-15 8-10 28 6 21 34 25 64-24 2-7 11 11 3 12-52 22-39 65-6-20 6-35-6-14-36-15-13 17-16-27 12-71-6-15-8-2-20 16-6-3-12 6-18-21-28 0-19-27-53 62-4 14-23-7-9 8-17-10-16 2-17 15-4-37 24-15 19 10 13-33-5-14-8 4-8-3-36-40-20-15-4 2-14-17-5 7-29-20-19 5 6 13 31 29 3 19-5 16-27-7-12-29-22-15-107 5-13-6 0-11 30-5 13-12 18-32-5-13-31-16-19-27-16 0-17-17-49-22-63-20-184 34 39 100 10 9 19 0-4 12-36-13-37-107-102 26-11 16-21 9-82 92 0 45-11-10-6 10-2 45-7 1-4 28-9 6-2 11 3 11 14-3 33 76-4 6-26-2-17-35-10-3-22-29-4-34 13-41 8-56 13-33 57-76 0-24-29-8-126 20-21 19-23-1-15 21-33 26-10 22-7 1-8 14-45 46-2 17-12-156 4-20 8-7-4-16-14-2-7-85 5 5 29-10 30 5 11 13 10-13 55 5 37-12 4 5 19-4 1-7 12 2 12-9 2 7 31-8 5-8 24 6 5-16 9 9 71-26 21 8-16-71 7 4 19 55 27 3 6-7 43 8 22-29 59-18 8-23 2-30 28-13 6-13-35-58 1-28-17-41-11-9-16 5-15-36-26 3-8-8-24 0-10-8-73 1-13 20-10 1-5-10-50 13-45 17-22 25-18-6-10 16-13-22-67-4-12-14-22-7-14-12-2-11 4-43 16 8 29-1 7-10 24-1 22 17 102-20 6 4 16-55 10 2 19-9 9 8 24-9 5 3 10-13 0-11 22 22 4 34 16 10 20-3 32-17 16 6 7-8 19 55 25 9 21 19 24-18 13 2 4-13 9 3 7-18 28-13 0-17-9-16-32-22-10-22-10 3-4-11 0-10 12-18-1-20-13-9 5-16 9-9-5-37 9-8 11 5 5 12-5 9 1 14 36 63 11 36 7-5-3-22 12 7 8-8 14 6 3-4-2-19-16-27 13-6-1-14-28-41-9-35 1 26-16-12-16-43-1 17-10-8-12 8-15-21-11 3-21-31-13-2-4-20 16-11 1-11-12-19-14-1-4-15 10-9-5-12-9-1-4-12 7-15 36-12 2-17 5-6 5 4 8-27-6-36 8-3 5-41-17-12-4-13 22-12 4-48-8-16-4 9-11-41 10-10 2-12 7-3 1-10 10 7-13-35-13-7zM4491 0l-9 0 6 49-3 5-6-2 1 16-15 29 1 11-18 9-1 10-6 3 3 27-8-2 14 51-1 34 15 22 19 60-8 17 3 16 14 20 9-9 17 15 5-7 14 0 29 16 28-28 16-1 8 16-5 21 15 25 6 8 9 0 27 34 10 2 16 49 27 23 5-9 21 19 8 1 5-7-7-21 3-6 28 40 11-5 27 16 60-17 15 7 10-4 12 6 62-33 7 3 0-23 11-2 0-18 22-7 12 5 1-24 15 9 8-2-1-28 39 1 19 14 10 1-3-17-12-3-18-24-3-2-7 16-15-25-8-1-12-37 5-3 14 9-2-10 17 1 16 18 3-19 10-2 0-11 9 14-2 20 8 16 68-22 23 10 10-15 34 54 7-30 42-29 10 5 10-2 10 9 9 25 8 5 0-9 6 0 22 23 2 9-17-4 11 19 13 2 22 22-4-27 26 31 0-6 12-7 5 3 29 49 8-5-3-31 30 42 6-7 25 17 21-6 8 4 10 14-2 20 15 35 30 4 9-4 12 12 13 52 7 8 19 6 20 28-19 0 6 13 33 31-11-35 29 13 11-1 24 38 21 17 18 34-1 6-12 3-11-22-40-14-30-8 1 12-8 2-19-8 18 52-10 20 7 29-18-10-6 2 3 24 9 11 24-4-4-22 44 0 5-17-27-32 40 29-14-29 25 13-16-27 15 2 21 32 25 19 7-8-16-30 9-9-1-16 24-4 13 5-3-13 17 9 11-5 10 13-14 15 8 33 12 11 6-5 18 12 11-2 8 22-11 8-17-6-25 19-29-1 70 56 43 44-1-14 6-11-23-31 20-1 9-16 7-1 10 9-5 8 11 27 30 19 11-10 11 2 23-9 12-25 23-19 15 1 7-43 13 7 2 18 8 10 27 8 19-3 8-9-3-45 16 0 8-12 21 8-11-18 9-3 31 22 26 9 21-13 3 10-17 12 17 23-10 2-21-9-16 5-49 46-29 10-13 12-7 35-17-1 15 38-15 6 2 25-13-2-13 10-9-1 0 35-7-1 25 68-10 19 22 32-8 6-23-14 14 26 10 53 11 10 10-4 17-40-18-37 2-3 50 56 30 18-1-27 16-8 7-12 7 1 3-9 12 4 27-13 39 6 7 11-25 18-6 26-26 15-18-13 5 21-11 11 23 25 3 9-5 7 6 7 23 2 38 27 12 2 19-7 5-15-16-52 8-16-3-23 31 28 30 13 0-317-14 2-12 11-28-3-1 8-6 2-52-21-73 23-6-9 47-27 48-8 33 13 14-1 11-7 13 1 16-21 10 8 0 502-7 13-10 1-15 110 10 19 22 8 0-1675zM6500 2612l-22 15 4 16 18 17zM6384 1638l-7 4-2 12 16 36 30 41 23 10-1-63-36-32zM6297 1645l-8-24-29-39-53-29-10 30 6 24 38 47 36 9 16-7zM5521 912l-23-25-25-49-18-22-12-2-23 22-8 47 6 22 13 19 45 13 16-4 27 8 6-21zM5612 743l10-14-28-41 4-4 16 12 1-5-26-33-7-24-18-19-16-31-11-6-3 8 7 19-16-8-8 13 16 27 30 31-12 2 2 12-7-3 7 22 17 26 13 1 19 16zM5255 644l-20-28-27-61-29-12-6 0 0 12-9 0 3 21-14-15-2 8-20-1-19-30-4 13-27-25-5 8-13 1-4 9-12 1-10 11-1 19-11 2 9 17 13 4 9-5-2-14 25 27 16-23 18 14 1-16 17 33 15-6 24 23 17 0 17 10 12-7-12-36 29 27 20 30 4 0zM4993 669l-53-10-1 3 3 14 13 14 32 7 14-10zM4660 709l-15-10-14 9 9 27 19-4zM5297 460l-14-18-3 7-15-9-16 2-4 6 24 26 57 19 5-3-3-7zM5154 519l-16-11-17 17 8 14 19-8 18 8zM5411 511l2-8 9-1-18-22-6-2-16 10 14 20zM4567 455l-18 10-3 12-8-1 1 14 14 21 23 4 17 12 18-15 0-8zM3432 0l-139 3 3 16 13 8 13 57 29 0 10 25 17-5 8 5 5 48 11 13 17-2 11-26 12 1-1 26 5 4 9-13 6 6 5-7 6 37 8 10-1 31 6 21-2 12-8 1-5 19-16-1-17-21-19-1-9-21-3-36-21-18-11 42-17-6-11 16-17-3-22 30-13-27-10-2-5-15-8 0-3-27-12-6-1-46-15-5-10-23-67-7-7-16-34 6-9-13-8 10 6-36-15 39 3-32-13 19 2-21-8-1-4-10-5 24 1 11 4-9 3 2-3 19-6-2-10 17-14 47-21 2 0 19 7 12-10 47-26-2-3-6 2-16 17-16 3-14-3-6-13-4-5-9-7 6-6 33-44-10-5-7-22 11-5-18-27-6-3-12-29-19-37 17-5-13-8 3-13-31-11 2-6-7-10 7-4-7-5 4-6-27-22 47 10 11-4 14-20 19 6-43-24 5-14 52-29-14-7-19 2-9 7-7 21 6 8-17-2-6-13 2-13-10-12 18-4-2-18 32-17 0-23 17-6 31-46 9-7-10 3-22-20 25 9 37-17 29-5-4 3-34-12 8-11-3-11 39-10-21-10 7-8-3-13 11-10-10-18-4-27 35 5-28-18-3-21 33-19-13-29 24-19 3-13 38-6-1-9-16 15-22 4-21-15-4-10 32-20 24-21 1-17 16-10-1-17 28-15-2-27 23-5-5 2-11-4 1-39 42 8 10-9 25 4 32-5 29 28-5 0 41 5 7 11-1 22-25 5 2-6 56 10 10 4 18-6 27 9 4 13-5 18-19 4 1 4 19-10 36 9-8 12-29 11 5 9 27-22 46 2 11 6 3 6-5 11-36 14-12 17 3 5 6-22 32-2 17 8 2 15-10 9 3 10-29 25-3-14 27-7 1-23 28-13-5-5 18 32-5-12 29 11 11 31-20 7 7-9 33 20 16 29-5 4 4 7 12-10 18 2 15 12 2 17-22 17 14-2 10-18 12 0 13 31 35 22 68 10 9 5 18 19 12-2 27 15-6 22-1 3-12-6-14 4-9 15 4 2 28 41-41 25-6 2 11 5 2 21-10 12 9 11-3 4 7 11-14 7 13 13-7 16 1 17-20 7 13 8 3 21-7 10 22 38-5 18 14 31-3 43 30 17-18 6 17 12-9 1 17 31-15 9 22 10-4 3 27 19-18-7 31 2 5 10-8 6 38-16-8-10 4-8-28-17 40 3 7 35 20 9 14-4 13-25-14-58-7-39 22-10-17 12-21-2-10-12 19-28 0-20 17-65-25-7-23-91-17-19 22-52-20-28 44-11-22-12-4-13 7-24-12-25 20-10 30 4 11 18 12 15-28-4 26 11 19 17 1 20 16 20-23 13-3 13 8-1 11-18 10-2 14 36-8 14-16 8 8 8-4-2 13-14 12-4 12 3 6 14-2 5 10-4 44-20-2-3-6-11 8-14-11-4-32-5-5-21-2-6-28-27 18-10 25-14 13-10-4-10 8-6-18-37-11-8-21 4-23 15-8 1-21-8-3-14 12-9-3-22 8 5-14 20-10 0-22 13-16 2-11-24-4-16-17-12 7-6-7-10 2-9-20-15 14-2-16-14 4-9-7-3-27-9 2 1-28-16-23 0-45-24-11-1-40-42-36-9-29-28 17-13-6-16 5-62-40-2-13-9-10 1-23-12-6 1-5 14-15 29 1 7 9 9-19-16-19 1-17-13-11-4-23-9 3-32 37-11 7-27-7 5-34-45 30-11-3-10-19-25 19-8-2-29-28-16 9-20-16-32 7-27 14-25 27-21 5-22 27-26 7-27 15-30 43-17 39-28 14-9 28-5 3-1-17-12 1-37 45-15 4-3 10 16-9 39 18 9 36 20-5 8 2 4 8-9 17-16 8-74-13-9 5-17 27-15 9-14 42 1 14 11 12-2 36 12 7 1 23 16 24 11 0 1 25 13 2 7 10 25-9 14 29-20 64 15 8 11 22 3 28 11 3-1 8 23-6 47 25 3 13 20 4 19 23 23-8 18 38 18-3 4 14 25 17 2 9 8-10 4-22 4-2 8 8 23-26-13 51 13-9 3 7 7-3-8 32 12 5 11 34 8 3 3 19 14 0 0 17 12 26 0 13-7 8-17-5-1-6-8 11 0 6 13 2-2 28 12-7 5 16 19-16-10-28 5-8 19 12 14 17-19 43-16 6-15-12-18 16-20-2-13 19-11 55 7 41-9 27 6 5 20-12 6 6-5 14-10-4-14 24 1 14 19 8-11 17-14-12-9 2 8-37-21-22-22-7-32 15-9-27-23-6-13-22 15-35-10 3-19 21-11-36-14 0-57-45-19-61-80-69-10-20-17 0-4-5-32-90-10-5 1-12-9-17-5-21 11-26-11 9-10-26-19 8 0-13-8 2-13-10-29 40-14 5 5-23-16 3-14 12-24 41-26 2 0-12-7-4-2-11 2-15 18-32-10-13 5-28-8-17 9-36 34-45 37-63 0-33-7-5-2-24-52-50-1-12-15-5-5-16-19 7-4-22-32-24-42 12-16-6-10 4-179-62-24 0-41-26-15 1-8-6-78 10-18-8-25 6-2-8-21 6-18-14-36-4-49-31-33 11 1-8-4 1-16 23-35 18-23-14-10-20 13-51-10-10 3-11-17-17-4-26-8-9 1-14-10-3-3-27-10-10 0-13-16-19 2-12-8-13 6-13-60-81 0-15-11-5 1-17-18-18-9-33-10-13 7-26-11-5-19-39 2-23-17-21-1-27-19-6-27-88 6-18-67-137-12-9 6-18-11-17 5-20-7-2-25-49-1-22 17-37zM2288 192l-3-4-26 16-16-1-7 10 2 8 37-2zM1551 1691l-26-8-5 15 2 22 61 39 9-14-3-15zM2454 1296l-4 15 7 11-10 39 15-9 8-18-5-39-5-4zM3549 284l5-1 3 6 4 26 8 0 23 36-17 42 8 38-4 12-30-7-5-58-13-1 5-30-19-23 1-11 13-8-2-15-34-76 2-30 48 5-1 11-14 1-4 21zM3728 444l-12 12 2 36-25-5-10-20-27-11 9-23 12 2 13 15 8-10 27-10-1-35zM3101 379l6 17 22-1 3 10-32 54-25-23 0-39-8-12 4-14 10-9zM3617 449l-27-2-4-12 5-10 23 3zM3648 462l-6 38-5 6-8-26-6 2-2-16 5-1 3-27 17 12zM3350 535l-28-21 2-23 12 3 3 16 13 5zM2605 393l-31 29-5-29 12-26 7 0-2 26 6-2 8-24 11 11zM2638 412l-2 23-11 0-11 12-9-9 7-25-1-17 23 8zM3125 554l0 20 5 5-3 11-31 11-1-12 9-19 18-20zM3164 599l11 17 7-4 7 6 14-9 12 12 7-5 40 3-2 39 13 0 24-14 13 3-3 39-9 0-5-16-9 4-34-4-9-20-18-7-13 19-58 20-13-7-13-17-19 14-9-13 9-41 11 7 11-3 12 17 7-37zM3013 610l14 12 12-4 1 12-14 7-19-6-2-13zM3081 675l-3 4-34-14 4-26 7-11 12 27 14 5zM2917 714l-3 5-17-4-3 4-2 13 7 4-7 20 6 9-5 14-7-19-8 4-8 14-16-2-5-24 11-16 3-16-4-17-8 4 2-14 23 11 15-36 9-7 4 23 15 12zM2321 604l-5 9-7-3-17 9-12-3 14-29 5 8 21-15zM2362 650l7 18-3 12-25 6 1-16-9-1 6-14 6-7 13 6zM2235 652l-6 5-3-8-22 20-9-1-1-23 6-13 39 1zM2300 730l-6-2-7-17 12-8 13-22 14 0-1 16-11 7zM3392 1048l4 25-3 35 2 4 5-5 4 17-3 6-29 14-5-7 3-37 4-2 7 8 4-7 0-24-6-11 5-26-2-62 3-8 2 5zM3379 1259l9 21 14-5 7 12 5-8-1 21-16 16-13 0-8-15-10 0-7-19-7-1 5-23 15 1 3-6zM3037 1304l-10 16-15-9-15 8 2-21 14-25 25-1 6-5zM2969 1457l24 3-3 24-21-13-22 2-5-28-26-9 27-39 16 19zM2907 1604l-2 12-6 3-8-15-15-3 3-16 20-4zM1885 1549l10 28 20 4-4 17-80-8 7-16 25-17 14 1zM2281 2413l-13 29-12 3 6-45 26-6 2 15zM2256 2403l-26 46-27-5-13 18-47 9-12-9-12 8-7-8-14 13-13-10-13 1-18-16-18 18-10-10 2-16 8-7 10 1 4 7 11-7 18 8 18-9 8 8 11-8 28 5 43-22 7 5 0 18 15-32 31 0 15-10zM3052 300l-13 54-28 9-10-50-7 31-12-5-6 15 2 11 14 10 0 20-34-23-21 28-2 12 6 9 18-16 12 4-18 55 22 14 1 8-8 18-4-6-10 9-5-14-4 1-3 13 9 8 0 9-15 16-9 23-6 0 5-33-16-6-16-26-14 1-5 6-2 17 15 13-4 32 17 12-14 57-30-11 1-43-11-13-18 20-6-17-36-9-12 36-15 7-11-8-5-34-22 43-3 2-1-9-10 7-25 34 8-38-8-8-2-17-7-2-11 7-5 13-1 46 16 11 2 10 17 18 1 18-9 26 7-2 3 13 10-4-11 19-6-1-16 24-9 5-5-11 9-29-4-35-28 7-5-6 13-62-11 8-4-7-23 32-16-32-22-20-10 19-5 0 5-19 8 0 7-14 29 6 10-16 3-8-6-1 0-8 10-19 3-26 4-6 13-3 16-34-7-21-15-11 4-16 11-1 4 13 19 11-2 11 15 26 8 2 29-23 4 6 14-7 7 3 22-14-9 45-8-7-35-3-9 29 4 7 10-17 23 3 2 11 17 13 37-47 21-6 10-46 14 4 1 23 7-5 9-38-8-10-2-17-19-10 2-16 4-6 8 4 8-33 6-1 4-10 4-33 5-4 14 6 18-40 19 10 27-22 0 34 8 2-5 17-14 10 3 23 12 2 36-26 2-22-6-6 5-14 22 11 10 15 12-32 6-1zM2929 299l-14-5-7 21-17 9-3 12 7 2 1 13 10-16 20-17zM3604 558l20-31 11-8 6 3 2-6 3 5 12 89-5 11-28-10 0 14 11 17-1 10-6 2-19-22-2-43-9-3-7-10 4-14zM3376 566l5 20 14-1 12 12-1 14-7 8-7-12-10 4-12-15-14 36-6-24 2 40 8 6 1 9-4 12-12 5-12-7-5-11 2-13 7 8 5-5 3-65 11-32 4 14 6-20 8-6zM2960 714l-6 18 7 6 0 10 7 8 16-4 6 12-5 40-2-14-10 3 2-18-6 21-26 1-20-34 0-23 10-21 10-6 6 12 8-26 4 4zM2923 1526l27 12-4-39 13-2 14 6 4 34-10 19-4 37 11 34-7 16-33 8-10 22-10 0-14-6-1-13 21-18 6-66-45-15-4-19 3-16 9 3 5-7 3-30 11-13 32 9-4 16-13 0-6 8zM3818 1472l-2 29 5 6 6 71-15-10-6 5-1 18 10 4 4 11-11 10-6 35-12-31-7 4-2 13 9 10 0 42 10 61-9 57 4 31-13 6-1 47-7 20-7 1-12-13-5 11-10 1-8 16-26 15-6-12 2-33-11-3-2-10 5-35-13-26 8-59-10-36 18-141 2-4 8 5 6-11 9 8-2-34 12-22 3 5 4-27 13 20 22 10 10-7 3-15-5-32-18-45 13-60 12-23 14-5 3-8zM3793 1186l7 85-92 4-53-38-18-3-2-4 6-31 11-10 25 13 14 16 32 5 8 9 25-14-8-31 2-8 15 8zM3829 367l-5 27 3 13 3 3 25-14 8 25-75 18-14 18-13 6-9 18-10 1-14-38-4-49 10-6 5 9 11 5 4-6 11 10 4-11 29-23 8-23 2-73 9 6 16-49 4 1 4 29-20 52zM4563 280l16 22-14 26-30 1-20-14-2-23 5-12 28-7zM5713 660l26 6 4 12-8 5-23-2-6-14zM4633 1396l21-3-1 8-28 4-17 21-16 0-12 33-4 5-9-2-13 24-22 12-13-6-12 5-22-11 0-13 51-30 16-21 26-19 47-11zM6149 855l25-10 38 40 1 7-27-20-1 9-7 3-16-2-10-11zM5436 1573l1 32 7 24-18 24-7-9 2-21-12-24 11-14 5-26zM6253 1065l16-6 19 13 7 10-23 13-33-22-1-10zM6224 1245l17-10 11 7 9 17-4 5-25 1zM4163 2195l-7 4-14-4-5-17 8-9 14 8zM4139 2225l27 0 42 22 10 22-6 38-26-41-8 5-11-25-17 13-16-11-5-17 6-9zM4214 2363l15-9 6 3 9 16 0 15-9-5-24 2-10-31 3-4zM5878 1937l17 16 0 7-24 3-5 21-16-9-13 5-6-12 9-6 2-13 19-15zM6221 1979l9 17-17 3-1 33-6 4-39-5-6-8 6-7-4-17 39-31zM4008 3108l8-2 9 9 8 2 1 12-35 9-11-17 2-19 6-4zM4680 4173l37-5-1 16-64 18-12-8 5-14zM4447 4307l-13 15-18-9-33 14 3 10 17 1 18 8 15-8 13 8 69 4 5 9-4 18-6 6-23-2-13 7-20-2-29 10-30-8-8 8 0 10 5 6 32 0 16 10 19-16 25-6 19 8 17 46-9 30 7 44-3 9-10-1-11 35-6 0-12-14-1-28-15-4-13 8-17-37-37-1-32 34-13 5-13-3-17-26 4-34 14-36 12-6 14 3 11-10-1-10-9-9-31 0-6-9 10-14 1-17 26-17 3-10-3-9-11-7-58 16-5-7 3-10 17-17 137-20 5 8zM3808 561l5 15 6-2-1 17-9-5-4 6-10-13-7 31-10-5-4-36-6-7 4-29-15-20 7-24 42 27zM4295 542l-3 31-6-18-7-4-10 7-3-8 6-21 9-6 8 4zM4800 3068l-2 29 5 15 8-7 5 10 11 3-1-12-16-21 20-8 18 18 21 6 12 19 11-3 14 19 11 1 20-12 30 6 12 19 39 14 7 12 5 36 11 15 7-29 17 7 12-4 16 26 22-3 16 12 35 6 3 23-35-2-6 5 4 30-15 14 2 17 14 16 44-3 6-8 16 12 17-14 0 21 16 35-6 4-37-6-44 9-13 23-20-11-12 8-8 19 1 24 15 7 12 25 24 7-4 25 5 11 8-7 15 7 22-7 27 4 8-8 17 6 57-25 8-14-1-12-9-30-15-24 3-8 32 20 21-7 21 7 26 0 37-16 4-7-2-14-37-36-21 9-32-33-11-2-8-9-23 1-14-6-56 17 0-8 18-32-9-20-34-28 0-14 20 7 41-13 37 5 21 14 21 6 14-16 19 10 34-6 9-32 8 4 14 23 27 18 6-9-3-24-48-18-6-23 10 1 36 24 5-8 9 0 45 9 11 8 10-21 17 11 30-3 10-11 4-25 25 35 11-16 21 27 14-6 20 10 21-5 25 22 27-6 28 26 40 20 45 13 50 56 48 15 5 8-1 14 18 28-11 12 2 10 22 14 23 28 4 3 10-6 18 16 7-3-2-20 6 1 6 12-4 11 2 22-8 2-20-18-14 0-11-7-18 25-56-17-9 4-9-8-24 4-74-16-34-16-41 5-31-23-21 2-7-8-5-22-22-15-26 4-22-9-41 3-28-12-82 6-13 16-13-1-8 14-3 18 4 15 32 20 19-7 55 33 23 26 6 15-12-3-22-25-10-4-11 9-6 36-7 9-86 10-27-13-162 33-39 30-102 33-8 13-58 10-22-6-25 7-16-13-12 3-10-9-21-1-17-18-58-34-35 3-2-18 162-37 40-47 19-12 3-35 15-4 6-13 17-1 3-25-5-12-12-5-26 2-8 7-25-24-17-7-14-36-45 1-45-34-16 4-21-17-29 1-67-62-12 3-24-23-28 1-18-18-34-4-29-28-31-15-30 0-23-23-30-14-7-15 9-42 28 13 15 18 22 5 16 13 6-6 53 22 12-15 1-21-26-25-11-40-36-27 2-20 20 12 18 1 18 19 16 2 7 31 10 10 20 1 19 12 11-16 0-26 16-9 15 13 16-9 15 32 31-4 5-8 6 14-6 1zM4756 3067l-18-16-19-2 0 12 11 10 25 5zM5417 3308l10-14-2-11-4-7-7 9-7-1-9-20-19 18-13 4 11 22 17-23 8 3 10 23zM5488 3243l19 23 13-3 3-6-4-20-15-12zM4951 3835l1 12-17 37-1 29-15 5-11 23-18-4 2-22-8-10-17-5-9 6-1 9 15 6 3 16-13 37-7 53-45-30-10 13-11 2-18 32-18-33-15 12-22-1-2 46 6 21 13 19-3 14-19-26-34 6-11-30-19-3 4-7-13-9-12-22-11 1-8-11-5-23 13-1 13-14 37 9 2 28 21 1 7-12 12-2 3-33 42-11 21-17 14-21 25-16 29-43 31 9 4-7-11-11 5-14-4-28 16-8 47-57 12-7 5 18-7 49zM4453 4001l14 20 12 4 7 15 17 3 8 24 35 40 8 1 4-11 9-6 30 7 5 16-4 31-22-19-13 1-10-8-9 16-9 5-65 3-14 30-9-4-27 28-6-3-6-27-11-8-8 28-13-2-6 14-21 6-20-47-12 7-4-27-22-10 1-16 9-6 17 9 14-23 26-22-5-15-19-7-1-15 31-14 9-11 15 8 17-14 5 5 29-12zM4766 195l23 2 22 21-3 3-15-16-1 13-14-9 16 33-21 9-22-46 7-6 11 14-6-14zM4714 264l21-11 7 14-44 21-4-6 10-13 1-11zM3827 1578l-6-71 22-10 8 23-9 11-7 42z";
  var ABYSS = "M5363 719l14 2 19 51-11 13-45 3-2-5 13-10-6-15-11-11-17 8-4-11 23-42zM4675 1251l-35-14-27-24 1-7 37-9zM5151 751l9-9 59 15 36 70 47 54 27 12 39 4 11 16 70 44 8-5 34 10 22 29 52 37 28 10 79 8 22 10 15-2 39 55 16 35 43 51 21 55-1 44 48 99 73 52 12-3 21 11 27 1 12-8 31 4 40-16 42 23 18 92 52 122 31 49 43 35 91 35 49-10 23 7 32 35 23 11 5 72-40 37-35-20-39-11-19 12-34-29-22-4-31 28-69-36-23 13-35-15-30 6-27-12-18 9-8 24-34-32-21-3-23-17-9-1-8 10 15 41-6 7-38-16-24-24-18-7 18-34-10-21-56-66-116-106-54-67-7 2-16 24-162-62-34-44-11 7-26-18-55-9-28-18-15 8-48-18-17 9-71-25-50 11-12-6-12 6-18-10-15 2-26-36-31-25-26 10-32-79-24-16-24-47-30-19-21-53-8-32 1-46-15-33 5-26-18-39 5-36-5-50 13-29 2-23 8-4 8-21 11-5 6-20 64-43 1-13 31-9 28 15 66-33 27 14 19 0zM5598 1511l7-4 26 17 5-6-8-18-32-24-30 4 6 21zM2629 0l7 8-19-5-17 33-20-11-16 18-8-9-19 5-18 19-40-18-26 22-13-17-26 15-75 23-50 14-6-4-24 5-8 8-15-2-40 30-27 6-11 21 8 10-48-7-19 14-20 4-24 22-15 3-53 55-11 25 1 22-26 34-26 9-12-5-24 19-36 7-27 22-15-5-86 44-78 94-28 51-97 136-5 18-22 23-22 45-39 37-15 26-21 12-25 40-110 26-56 38-21-2-41 22-44 7-113-21-10 6-82-23-10-19-47 3-37-20-33 8-19-10-40 43-48 0-8-14-52-41-12-26-33-17-6-21-13-5-7-22-65-73-6-30-37-31-4-20-13-15 4-18-21-52 6-14-12-5 2-14-96-133-3-15-25-11-13-42 2-15-81-182 4-22-8-12 6-29-8-11 7-19-17-17 11-22 1-26z";

  // src/chart-season.js
  var SHEET = "chart-ice.webp";
  var W = 1300;
  var H = 992;
  var ICE = [[1, 1], [155, 1], [177, 0.82], [200, 0.3], [218, 0], [256, 0], [276, 0.35], [306, 1], [366, 1]];
  var SNOW = [[1, 1], [130, 1], [158, 0.6], [188, 0], [246, 0], [272, 0.5], [296, 1], [366, 1]];
  var DARK = [[1, 1], [38, 1], [70, 0.45], [119, 0], [225, 0], [272, 0.3], [309, 1], [366, 1]];
  var TINT = {
    noir: { ice: [[30, 44, 56], [122, 142, 156], 0.84], snow: [[50, 58, 67], [146, 154, 158], 0.88] },
    ivory: { ice: [[176, 198, 208], [250, 252, 250], 0.92], snow: [[186, 194, 198], [255, 254, 250], 0.92] }
  };
  var GRADE = 32;
  var between = (list, day) => {
    const i = Math.max(1, list.findIndex((p) => p[0] >= day)), [a, b] = [list[i - 1], list[i]];
    return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (day - a[0]) / (b[0] - a[0])));
  };
  function seasonOf(t) {
    if (!t) return { ice: 0, snow: 0, dark: 0 };
    const day = (Date.UTC(t.y, t.m - 1, t.d) - Date.UTC(t.y, 0, 0)) / 864e5;
    const grade = (list) => Math.round(between(list, day) * GRADE) / GRADE;
    return { ice: grade(ICE), snow: grade(SNOW), dark: grade(DARK) };
  }
  var frame = 'x="' + EXTENT.x0 + '" y="' + EXTENT.y0 + '" width="' + (EXTENT.x1 - EXTENT.x0) + '" height="' + (EXTENT.y1 - EXTENT.y0) + '" preserveAspectRatio="none"';
  var iceHtml = '<image class="exp-m-ice" ' + frame + "/>";
  var snowHtml = '<image class="exp-m-snow" ' + frame + "/>";
  var nightHtml = '<radialGradient id="exp-m-dusk" gradientUnits="userSpaceOnUse" r="620"><stop offset="0"/><stop offset=".22"/><stop offset="1"/></radialGradient>';
  var nightRect = '<rect class="exp-m-night" fill="url(#exp-m-dusk)" ' + frame + "/>";
  var sheet = null;
  function loadSheet() {
    if (!sheet) sheet = new Promise((resolve, reject) => {
      const img = new window.Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const cv = doc.createElement("canvas");
        cv.width = W;
        cv.height = H;
        const cx = cv.getContext("2d", { willReadFrequently: true });
        const read = (x, y, w, h7) => {
          cx.drawImage(img, x, y, w, h7, 0, 0, W, H);
          const px = cx.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H);
          for (let i = 0; i < out.length; i++) out[i] = px[i * 4];
          return out;
        };
        resolve({ ice: { tone: read(0, 0, W, H), order: read(0, H * 2, W / 2, H / 2) }, snow: { tone: read(0, H, W, H), order: read(W / 2, H * 2, W / 2, H / 2) } });
      };
      img.onerror = () => {
        sheet = null;
        reject(new Error(SHEET + " 加载失败"));
      };
      img.src = ASSET_BASE + SHEET;
    });
    return sheet;
  }
  function compose({ tone, order }, amount, floor, [low, high, alpha]) {
    const cv = doc.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const cx = cv.getContext("2d"), out = cx.createImageData(W, H), px = out.data;
    const line = floor + amount * (296 - floor), soft = 16;
    for (let i = 0, j = 0; i < order.length; i++, j += 4) {
      const v = tone[i], t = (line - order[i] - (v - 158) * 0.3) / soft;
      if (t <= 0) continue;
      const f = v / 255;
      px[j] = low[0] + (high[0] - low[0]) * f;
      px[j + 1] = low[1] + (high[1] - low[1]) * f;
      px[j + 2] = low[2] + (high[2] - low[2]) * f;
      px[j + 3] = 255 * alpha * (t < 1 ? t : 1);
    }
    cx.putImageData(out, 0, 0);
    return new Promise((resolve) => cv.toBlob(resolve, "image/webp", 0.86));
  }
  var PERENNIAL = { ice: 14, snow: 0 };
  var shown = { ice: { key: "", url: "" }, snow: { key: "", url: "" } };
  async function lay(root4, name, amount, theme) {
    const key = theme + amount, now = shown[name], el = root4.querySelector(".exp-m-" + name);
    if (now.key !== key) {
      now.key = key;
      const blob = amount || PERENNIAL[name] ? await compose((await loadSheet())[name], amount, PERENNIAL[name], TINT[theme][name]) : null;
      if (now.key !== key) return;
      if (now.url) window.URL.revokeObjectURL(now.url);
      now.url = blob ? window.URL.createObjectURL(blob) : "";
    }
    if (now.url) {
      if (el.getAttribute("href") !== now.url) el.setAttribute("href", now.url);
      el.classList.add("exp-laid");
    } else {
      el.classList.remove("exp-laid");
      el.removeAttribute("href");
    }
  }
  function layLight(root4, at2) {
    const g = root4.querySelector("#exp-m-dusk");
    if (g && at2) {
      g.setAttribute("cx", at2[0]);
      g.setAttribute("cy", at2[1]);
    }
  }
  function laySeason(root4, t, theme) {
    const s = seasonOf(t), look = TINT[theme] ? theme : "noir";
    root4.style.setProperty("--ice", s.ice);
    root4.style.setProperty("--dark", s.dark);
    for (const name of ["ice", "snow"]) lay(root4, name, s[name], look).catch((e) => {
      shown[name].key = "";
      console.warn("[航海日志] 海图冰雪未能绘制", e);
    });
  }

  // src/chart-wake.js
  function legsBetween(from, to) {
    const queue = [[from, []]], seen2 = /* @__PURE__ */ new Set([from]);
    while (queue.length) {
      const [key, legs] = queue.shift();
      if (key === to) return legs;
      ROUTES.forEach(([a, b], i) => {
        const next = a === key ? b : b === key ? a : "";
        if (!next || seen2.has(next)) return;
        seen2.add(next);
        queue.push([next, legs.concat([[i, b === key]])]);
      });
    }
    return [];
  }
  var memo = { key: "", wake: null };
  function wakeOf(D) {
    const key = D.海域 + "|" + D.时间;
    if (memo.key === key) return memo.wake;
    const turn2 = recentTurns(20, 40).find((x) => x.P.海域 && x.D.海域 && x.P.海域 !== x.D.海域);
    const legs = turn2 && turn2.D.海域 === D.海域 ? legsBetween(turn2.P.海域, turn2.D.海域) : [];
    memo = { key, wake: legs.length ? { from: turn2.P.海域, to: turn2.D.海域, iso: turn2.D.t ? turn2.D.t.iso : "", legs } : null };
    return memo.wake;
  }

  // src/pan-zoom.js
  var clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function bindPanZoom(box, { hold: hold2 = () => {
  }, pan, zoom, drop = () => {
  } }) {
    const pts = /* @__PURE__ */ new Map();
    let start2 = null, drag = false;
    const local = (e) => {
      const r = box.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const spread = () => {
      const [a, b] = [...pts.values()];
      return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
    };
    const done = (e) => {
      const held = pts.delete(e.pointerId);
      if (pts.size) return;
      box.classList.remove("exp-drag");
      if (held && drag) drop();
    };
    box.addEventListener("wheel", (e) => {
      e.preventDefault();
      hold2();
      const [x, y] = local(e);
      zoom(x, y, Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 25e-4)));
    }, { passive: false });
    box.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      hold2();
      pts.set(e.pointerId, local(e));
      if (pts.size === 1) {
        start2 = local(e);
        drag = false;
      }
    });
    box.addEventListener("pointermove", (e) => {
      const was = pts.get(e.pointerId);
      if (!was) return;
      if (e.pointerType === "mouse" && !e.buttons) {
        done(e);
        return;
      }
      const p = local(e);
      if (pts.size === 2) {
        const a = spread();
        pts.set(e.pointerId, p);
        const b = spread();
        drag = true;
        pan(b.x - a.x, b.y - a.y);
        zoom(b.x, b.y, a.d / b.d);
        return;
      }
      if (!drag) {
        if (Math.hypot(p[0] - start2[0], p[1] - start2[1]) < 5) return;
        drag = true;
        box.classList.add("exp-drag");
        try {
          box.setPointerCapture(e.pointerId);
        } catch (err) {
        }
      }
      pts.set(e.pointerId, p);
      pan(p[0] - was[0], p[1] - was[1]);
    });
    box.addEventListener("pointerup", done);
    box.addEventListener("pointercancel", done);
    box.addEventListener("click", (e) => {
      if (drag) {
        drag = false;
        e.stopPropagation();
      }
    }, true);
  }

  // src/chart.js
  var h2 = escapeHtml;
  var E = EXTENT;
  var EW = E.x1 - E.x0;
  var EH = E.y1 - E.y0;
  var clampTo = (v, a, b) => Math.max(a, Math.min(b, v));
  var at = Object.fromEntries(SITES.map((s) => [s.key, project(s.lat, s.lon)]));
  var K_MIN = 0.3;
  var view = { x: 0, y: 0, k: 1, w: 0, h: 0, pad: 0, head: [0, 0, 0, 0], moved: false };
  var root3 = null;
  var here = "";
  var site = "";
  var drawn2 = {};
  var tween = 0;
  var degMin = (v) => {
    const m = Math.round(Math.abs(v) * 60);
    return Math.floor(m / 60) + "°" + String(m % 60).padStart(2, "0") + "′";
  };
  var coordText = (s) => "北纬" + degMin(s.lat) + "　" + (s.lon < 0 ? "西" : "东") + "经" + degMin(s.lon);
  function gratPath(dLon, dLat) {
    const p = (n) => n.toFixed(1);
    let d = "";
    for (let lon = -180; lon <= 0; lon += dLon) {
      const [x1, y1] = project(80, lon), [x2, y2] = project(55, lon);
      d += "M" + p(x1) + " " + p(y1) + "L" + p(x2) + " " + p(y2);
    }
    for (let lat = 55; lat <= 80; lat += dLat) {
      const r = radiusOf(lat), [x1, y1] = project(lat, -160), [x2, y2] = project(lat, -30);
      d += "M" + p(x1) + " " + p(y1) + "A" + p(r) + " " + p(r) + " 0 0 0 " + p(x2) + " " + p(y2);
    }
    return d;
  }
  function samples(points) {
    const p = points.map(([lat, lon]) => project(lat, lon)), out = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c, n = 14;
      const q = [b, [b[0] + (c[0] - a[0]) / 8, b[1] + (c[1] - a[1]) / 8], [c[0] - (e[0] - b[0]) / 8, c[1] - (e[1] - b[1]) / 8], c];
      for (let j = 1; j <= n; j++) {
        const t = j / n, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        out.push([0, 1].map((k2) => w.reduce((sum, v, m) => sum + v * q[m][k2], 0)));
      }
    }
    return out;
  }
  function routePath(points) {
    const p = points.map(([lat, lon]) => project(lat, lon)), f = (n) => n.toFixed(1);
    let d = "M" + f(p[0][0]) + " " + f(p[0][1]);
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
      d += "C" + [b[0] + (c[0] - a[0]) / 8, b[1] + (c[1] - a[1]) / 8, c[0] - (e[0] - b[0]) / 8, c[1] - (e[1] - b[1]) / 8, c[0], c[1]].map(f).join(" ");
    }
    return d;
  }
  var routePoints = ROUTES.map(([a, b, via]) => {
    const p = (key) => {
      const s = SITES.find((x) => x.key === key);
      return [s.lat, s.lon];
    };
    return [p(a), ...via, p(b)];
  });
  var routeShape = routePoints.map(routePath);
  var TINT2 = { noir: "chart-noir.webp", ivory: "chart-ivory.webp" };
  var FRAME = "translate(" + E.x0 + " " + E.y0 + ") scale(" + GRID + ")";
  var baseHtml = () => '<svg class="exp-map-base" preserveAspectRatio="none" aria-hidden="true"><defs><clipPath id="exp-m-clip"><path transform="' + FRAME + '" d="' + LAND + '"/></clipPath>' + nightHtml + '</defs><g transform="' + FRAME + '"><path class="exp-m-deep" d="' + DEEP + '"/><path class="exp-m-deep" d="' + ABYSS + '"/><path class="exp-m-shoal" d="' + LAND + '"/><path class="exp-m-shoal exp-m-shoal2" d="' + LAND + '"/></g>' + iceHtml + '<g transform="' + FRAME + '"><path class="exp-m-land" d="' + LAND + '"/></g><g clip-path="url(#exp-m-clip)"><image class="exp-m-tint" x="' + E.x0 + '" y="' + E.y0 + '" width="' + EW + '" height="' + EH + '" preserveAspectRatio="none"/>' + snowHtml + '</g><g transform="' + FRAME + '"><path class="exp-m-river" d="' + RIVER + '"/><path class="exp-m-lake" d="' + LAKE + '"/><path class="exp-m-coast" d="' + LAND + '"/></g><path class="exp-m-grat exp-m-fine" d="' + gratPath(2, 1) + '"/><path class="exp-m-grat" d="' + gratPath(10, 5) + '"/>' + nightRect + '<g class="exp-m-routes"></g><path class="exp-route exp-wake"/></svg>';
  var moment = null;
  function tintChart(theme) {
    if (root3 && moment) laySeason(root3, moment, theme);
    const el = root3 && root3.querySelector(".exp-m-tint"), url = ASSET_BASE + (TINT2[theme] || TINT2.noir);
    if (el && el.getAttribute("href") !== url) el.setAttribute("href", url);
  }
  var overHtml = () => '<svg class="exp-map-over" role="img" aria-label="海图"><g class="exp-m-edge"></g><g class="exp-m-lands">' + LANDS.map((l) => '<text class="exp-m-l' + l.size + '" text-anchor="middle">' + l.name + "</text>").join("") + '</g><g class="exp-m-sites">' + SITES.map((s) => '<g class="exp-node" data-site="' + s.key + '"><circle class="exp-pulse" r="9"/><circle class="exp-ring" r="11"/><circle class="exp-dot" r="4"/><text>' + s.key + '</text><circle class="exp-hit" r="16"/></g>').join("") + '</g><circle class="exp-lead" r="3.4"/></svg>';
  var SPOT = {
    e: [14, 0.36, "start"],
    w: [-14, 0.36, "end"],
    n: [0, -0.95, "middle"],
    s: [0, 1.75, "middle"],
    ne: [10, -0.4, "start"],
    nw: [-10, -0.4, "end"],
    se: [10, 1.15, "start"],
    sw: [-10, 1.15, "end"]
  };
  var toPx = ([x, y]) => [(x - view.x) / view.k + view.w / 2, (y - view.y) / view.k + view.h / 2];
  var maxK = () => Math.min(EW / view.w, EH / view.h);
  function settle2() {
    view.k = clampTo(view.k, K_MIN, maxK());
    const hw = view.w * view.k / 2, hh = view.h * view.k / 2;
    view.x = clampTo(view.x, E.x0 + hw, E.x1 - hw);
    view.y = clampTo(view.y, E.y0 + hh, E.y1 - hh + view.pad * view.k);
  }
  function homeView() {
    const all = Object.values(at), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k2 = Math.max((x1 - x0) / Math.max(120, view.w - 150), (y1 - y0) / Math.max(120, view.h - 190));
    const c = at[here];
    return k2 > 3.2 && c ? { x: c[0], y: c[1], k: 2 } : { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - 20 * k2, k: k2 };
  }
  var hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  function place() {
    if (!root3 || !view.w) return;
    settle2();
    const q = (sel) => root3.querySelector(sel);
    const { x, y, k: k2, w, h: vh } = view;
    q(".exp-map-base").setAttribute("viewBox", [x - w * k2 / 2, y - vh * k2 / 2, w * k2, vh * k2].join(" "));
    const close = k2 < 1.1;
    root3.classList.toggle("exp-close", close);
    const over = q(".exp-map-over");
    const fs = parseFloat(root3.ownerDocument.defaultView.getComputedStyle(over.querySelector(".exp-node text")).fontSize) || 16;
    const nodes = SITES.map((s, i) => ({ s, p: toPx(at[s.key]), el: over.querySelectorAll(".exp-node")[i] }));
    const boxes = nodes.map((n) => [n.p[0] - 7, n.p[1] - 7, n.p[0] + 7, n.p[1] + 7]);
    boxes.push(view.head, [w - 60, 0, w, 130]);
    if (card.box) boxes.push(card.box);
    const rank = (n) => n.s.key === site ? 0 : n.s.key === here ? 1 : n.el.classList.contains("exp-known") ? 2 : 3;
    nodes.forEach((n) => n.el.setAttribute("transform", "translate(" + n.p[0].toFixed(1) + " " + n.p[1].toFixed(1) + ")"));
    nodes.slice().sort((a, b) => rank(a) - rank(b)).forEach((n) => {
      const len = n.s.key.length * fs * 1.16, own = boxes[nodes.indexOf(n)];
      const inside = n.p[0] > 0 && n.p[0] < w && n.p[1] > 0 && n.p[1] < vh;
      const spot = [n.s.la, "e", "w", "n", "s", "ne", "nw", "se", "sw"].find((dir) => {
        const [dx, dy, anchor] = SPOT[dir];
        const left2 = n.p[0] + dx - (anchor === "end" ? len : anchor === "middle" ? len / 2 : 0), base = n.p[1] + dy * fs;
        const box = [left2 - 2, base - fs * 0.95, left2 + len + 2, base + fs * 0.25];
        if (boxes.some((b) => b !== own && hit(b, box)) || inside && (box[0] < 4 || box[2] > w - 4 || box[1] < 4 || box[3] > vh - 4)) return false;
        boxes.push(box);
        const t = n.el.querySelector("text");
        t.setAttribute("x", dx);
        t.setAttribute("y", (dy * fs).toFixed(1));
        t.setAttribute("text-anchor", anchor);
        return true;
      });
      n.el.classList.toggle("exp-mute", !spot);
    });
    over.querySelectorAll(".exp-m-lands text").forEach((t, i) => {
      const l = LANDS[i], [px, py] = toPx(project(l.lat, l.lon)), half = l.name.length * fs * (l.size === 1 ? 0.95 : 0.7);
      const box = [px - half, py - fs, px + half, py + fs * 0.4];
      const ok = px > half && px < w - half && py > 20 && py < vh - 30 && !boxes.some((b) => hit(b, box));
      t.style.display = ok ? "" : "none";
      if (ok) {
        t.setAttribute("x", px.toFixed(1));
        t.setAttribute("y", py.toFixed(1));
        boxes.push(box);
      }
    });
    let edge = "";
    const tick = (x0, y0, text) => {
      const box = [x0, y0 - 12, x0 + 40, y0 + 3];
      if (!boxes.some((b) => hit(b, box))) edge += '<text x="' + x0.toFixed(1) + '" y="' + y0.toFixed(1) + '">' + text + "</text>";
    };
    const bottom = y + vh * k2 / 2, left = x - w * k2 / 2, r0 = radiusOf(90 - 1e-9);
    for (let lon = -180; lon <= 0; lon += close ? 2 : 10) {
      const [ax, ay] = project(60, lon);
      if (ay <= r0) continue;
      const px = (ax / ay * bottom - left) / k2;
      if (px > 46 && px < w - 70) tick(px + 6, vh - 10, Math.abs(lon) + "°W");
    }
    for (let lat = 55; lat <= 80; lat += close ? 1 : 5) {
      const r = radiusOf(lat), yy = Math.sqrt(Math.max(0, r * r - left * left)), py = (yy - (y - vh * k2 / 2)) / k2;
      if (yy && py > 110 && py < vh - 34) tick(10, py - 5, lat + "°N");
    }
    q(".exp-m-edge").innerHTML = edge;
    const nm = [10, 20, 50, 100, 200, 500].find((n) => n * 1.852 / k2 >= 70) || 500;
    q(".exp-map-scale i").style.width = (nm * 1.852 / k2).toFixed(1) + "px";
    q(".exp-map-scale span").textContent = nm + " 海里";
    const max = maxK();
    q('[data-zoom="in"]').disabled = k2 <= K_MIN * 1.001;
    q('[data-zoom="out"]').disabled = k2 >= max * 0.999;
  }
  function measure() {
    if (!root3) return;
    const r = root3.querySelector(".exp-map-view").getBoundingClientRect();
    if (!r.width || !r.height) return;
    view.w = r.width;
    view.h = r.height;
    const t = root3.querySelector(".exp-map-head .exp-eyebrow").getBoundingClientRect(), b = root3.querySelector(".exp-map-head .exp-title").getBoundingClientRect();
    view.head = t.width ? [t.left - r.left - 6, t.top - r.top, Math.max(t.right, b.right) - r.left + 6, b.bottom - r.top] : [0, 0, 0, 0];
    if (!view.moved) Object.assign(view, homeView());
    measureCard();
    view.pad = site && isSheet() ? card.h : 0;
    place();
  }
  var card = { w: 0, h: 0, box: null };
  var EDGE = 18;
  var SHEET2 = 720;
  var isSheet = () => view.w < SHEET2;
  function measureCard() {
    const el = root3 && root3.querySelector(".exp-pop:not(.exp-out)");
    card.box = null;
    if (!el || !view.w) return;
    el.classList.toggle("exp-sheet", isSheet());
    el.style.maxHeight = Math.round(isSheet() ? view.h * 0.68 : view.h - EDGE * 2) + "px";
    card.w = el.offsetWidth;
    card.h = el.offsetHeight;
    if (!isSheet()) card.box = [view.w - EDGE - card.w, view.h - EDGE - card.h, view.w - EDGE, view.h - EDGE];
  }
  function reveal() {
    if (!view.w || !at[site]) return;
    const [gx, gy] = at[site], [px, py] = toPx(at[site]), k2 = view.k;
    if (isSheet()) {
      view.pad = card.h;
      const room = view.h - card.h;
      if (px > 40 && px < view.w - 40 && py > 90 && py < room - 40) return;
      glide({ x: gx, y: gy + (view.h / 2 - Math.max(room / 2 + 20, 60)) * k2, k: k2 });
      return;
    }
    const b = card.box, gap = 46;
    if (px < b[0] - 14 || py < b[1] - 14) return;
    const left = px - (b[0] - gap), up = py - (b[1] - gap);
    const roomX = (E.x1 - view.w * k2 / 2 - view.x) / k2, roomY = (E.y1 - view.h * k2 / 2 - view.y) / k2;
    const goLeft = left <= roomX && (left <= up || up > roomY);
    glide({ x: view.x + (goLeft ? left * k2 : 0), y: view.y + (goLeft ? 0 : up * k2), k: k2 });
  }
  function zoomAt(px, py, k2) {
    const next = clampTo(k2, K_MIN, maxK()), gx = view.x + (px - view.w / 2) * view.k, gy = view.y + (py - view.h / 2) * view.k;
    view.x = gx - (px - view.w / 2) * next;
    view.y = gy - (py - view.h / 2) * next;
    view.k = next;
    view.moved = true;
    place();
  }
  function glide(to) {
    const win2 = root3.ownerDocument.defaultView, from = { x: view.x, y: view.y, k: view.k, pad: view.pad }, pad = to.pad == null ? view.pad : to.pad, t0 = win2.performance.now(), id = ++tween;
    const step = (now) => {
      if (id !== tween || !root3) return;
      const t = clampTo((now - t0) / 420, 0, 1), e = 1 - Math.pow(1 - t, 3);
      view.k = from.k * Math.pow(to.k / from.k, e);
      view.pad = from.pad + (pad - from.pad) * e;
      view.x = from.x + (to.x - from.x) * e;
      view.y = from.y + (to.y - from.y) * e;
      place();
      if (t < 1) win2.requestAnimationFrame(step);
    };
    win2.requestAnimationFrame(step);
  }
  function zoomChart(how) {
    if (!root3 || !view.w) return;
    if (how === "home") {
      view.moved = false;
      glide(homeView());
      return;
    }
    view.moved = true;
    glide({ x: view.x, y: view.y, k: clampTo(view.k * (how === "in" ? 0.55 : 1 / 0.55), K_MIN, maxK()) });
  }
  function bind(box) {
    bindPanZoom(box, {
      hold: () => {
        tween++;
      },
      pan: (dx, dy) => {
        view.x -= dx * view.k;
        view.y -= dy * view.k;
        view.moved = true;
        place();
      },
      zoom: (x, y, by) => zoomAt(x, y, view.k * by)
    });
  }
  var WAKE_WAIT = 500;
  var wakeMs = (points) => clampTo(700 + 3 * points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0), 1e3, 2600);
  var wake = null;
  var sailing = 0;
  function trail(share) {
    if (!root3) return;
    const p = wake.points, far = share * (p.length - 1), n = Math.floor(far), f = far - n;
    const tip = n + 1 < p.length ? [p[n][0] + (p[n + 1][0] - p[n][0]) * f, p[n][1] + (p[n + 1][1] - p[n][1]) * f] : p[n];
    root3.querySelector(".exp-wake").setAttribute("d", share > 0 ? "M" + p.slice(0, n + 1).concat([tip]).map((q) => q[0].toFixed(1) + " " + q[1].toFixed(1)).join("L") : "");
    const lead = root3.querySelector(".exp-lead"), [x, y] = toPx(tip);
    lead.setAttribute("cx", x.toFixed(1));
    lead.setAttribute("cy", y.toFixed(1));
  }
  function setSail(D) {
    const next = wakeOf(D), key = next ? [chatKey(), next.from, next.to, next.iso].join("|") : "";
    if (wake ? wake.key === key : !key) return;
    const id = ++sailing, view0 = root3.ownerDocument.defaultView;
    const legs = (on) => root3.querySelectorAll(".exp-m-routes path").forEach((el, i) => el.classList.toggle("exp-leg", on && next.legs.some((l) => l[0] === i)));
    legs(false);
    root3.classList.remove("exp-sailing");
    if (!next) {
      wake = null;
      root3.querySelector(".exp-wake").setAttribute("d", "");
      return;
    }
    const points = [];
    next.legs.forEach(([i, back]) => {
      const p = samples(back ? routePoints[i].slice().reverse() : routePoints[i]);
      points.push(...points.length ? p.slice(1) : p);
    });
    wake = { key, points };
    const calm = view0.matchMedia && view0.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm || getPref("wake", "") === key) {
      trail(1);
      return;
    }
    setPref("wake", key);
    trail(0);
    root3.classList.add("exp-sailing");
    legs(true);
    const ms = wakeMs(points);
    let t0 = 0;
    const step = (now) => {
      if (id !== sailing || !root3) return;
      t0 = t0 || now;
      const t = clampTo((now - t0 - WAKE_WAIT) / ms, 0, 1);
      trail(t * t * (3 - 2 * t));
      if (t < 1) view0.requestAnimationFrame(step);
      else {
        root3.classList.remove("exp-sailing");
        legs(false);
      }
    };
    view0.requestAnimationFrame(step);
  }
  var linked = (a, b) => ROUTES.some(([x, y]) => x === a && y === b || x === b && y === a);
  function siteHtml(D) {
    const s = SITES.find((x) => x.key === site);
    if (!s) return "";
    const state = D.海域 === s.key ? "当前所在" : D.已测绘.includes(s.key) ? "已测绘" : "未测绘";
    const near = s.key !== D.海域 && linked(D.海域, s.key), close = near || s.key === D.海域;
    const offered = s.acts.filter((a) => a !== "测绘" || !D.已测绘.includes(s.key));
    const acts = offered.filter((a) => close || !SITE_REACH[a] || SITE_REACH[a].includes(D.海域));
    const blind = near && s.key === "西北航道" && !D.已测绘.includes(D.海域);
    if (near && !blind) acts.push("推进");
    const notes = [
      !acts.length && offered.length ? "相隔太远" : "",
      blind ? "须先测绘当前海峡" : "",
      acts.includes("出猎") ? "猎队　" + D.狩猎境界 : ""
    ].filter(Boolean);
    return '<div class="exp-site" data-x="' + s.key + '" role="dialog" aria-label="' + s.key + '">' + art("scene/" + s.key, "16 / 9", s.key, "", true) + '<button class="exp-site-x" data-site-close title="收起"></button><div class="exp-site-cap"><div class="exp-eyebrow">' + h2(EN[s.key]) + "</div><h3>" + s.key + '</h3></div><div class="exp-site-body"><div class="exp-site-at"><span>' + coordText(s) + "</span><span>" + state + "</span></div><p>" + s.note + "</p>" + (acts.length ? '<div class="exp-sign">' + acts.map((a) => '<button class="exp-do" data-fill="' + h2(SITE_ACTS[a](s.key)) + '">' + a + "</button>").join("") + "</div>" : "") + notes.map((t) => '<p class="exp-note exp-site-note">' + h2(t) + "</p>").join("") + "</div></div>";
  }
  var siteOpen = () => !!site;
  function openSite(key, D) {
    if (key === site || !at[key]) {
      closeSite();
      return;
    }
    root3.querySelector(".exp-map-pop").classList.toggle("exp-first", !site);
    site = key;
    update(D);
    measureCard();
    place();
    reveal();
  }
  function closeSite() {
    if (!site) return;
    site = "";
    if (!root3) return;
    fadeOut(root3.querySelector(".exp-pop:not(.exp-out)"));
    drawn2.pop = "";
    card.box = null;
    root3.querySelectorAll(".exp-node.exp-sel").forEach((el) => el.classList.remove("exp-sel"));
    if (view.pad && view.w) glide({ x: view.x, y: Math.min(view.y, E.y1 - view.h * view.k / 2), k: view.k, pad: 0 });
    else place();
  }
  function update(D) {
    if (!root3) return;
    const put3 = (name, sel, html) => {
      if (drawn2[name] !== html) {
        drawn2[name] = html;
        root3.querySelector(sel).innerHTML = html;
      }
    };
    const known = (key) => D.已测绘.includes(key);
    here = D.海域;
    moment = D.t;
    laySeason(root3, moment, shellRoot().dataset.theme);
    layLight(root3, at[here]);
    put3("routes", ".exp-m-routes", ROUTES.map(([a, b], i) => '<path class="exp-route' + (known(a) && known(b) ? "" : " exp-dim") + '" d="' + routeShape[i] + '"/>').join(""));
    setSail(D);
    put3("legend", ".exp-legend", '<span><i class="exp-c"></i>当前所在</span><span><i class="exp-k"></i>已测绘</span><span><i></i>未测绘</span>');
    const cardHtml = siteHtml(D);
    if (drawn2.pop !== cardHtml) {
      const pop = root3.querySelector(".exp-map-pop"), box = pop.querySelector(".exp-pop:not(.exp-out)");
      if (cardHtml && box) morphInto(box, cardHtml, true);
      else pop.innerHTML = cardHtml && '<div class="exp-pop">' + cardHtml + "</div>";
      drawn2.pop = cardHtml;
    }
    root3.querySelectorAll(".exp-node").forEach((el) => {
      const key = el.dataset.site;
      el.classList.toggle("exp-known", known(key));
      el.classList.toggle("exp-here", key === here);
      el.classList.toggle("exp-sel", key === site);
    });
  }
  function renderChart(el, D) {
    root3 = el.querySelector(".exp-map");
    if (!root3) {
      el.innerHTML = '<div class="exp-map"><div class="exp-map-stage"><div class="exp-map-view">' + baseHtml() + overHtml() + '</div><div class="exp-map-head"><div class="exp-eyebrow">The Chart</div><div class="exp-title">海图</div></div><div class="exp-map-zoom"><button data-zoom="in" title="放大">+</button><button data-zoom="out" title="缩小">-</button><button data-zoom="home" title="全貌"><i></i></button></div><div class="exp-map-pop"></div></div><div class="exp-map-foot"><div class="exp-legend"></div><div class="exp-map-scale"><i></i><span></span></div></div></div>';
      root3 = el.querySelector(".exp-map");
      drawn2 = {};
      wake = null;
      tintChart(shellRoot().dataset.theme);
      bind(root3.querySelector(".exp-map-view"));
      const RO = root3.ownerDocument.defaultView.ResizeObserver;
      if (RO) new RO(measure).observe(root3.querySelector(".exp-map-view"));
    }
    update(D);
    measure();
  }

  // src/scroll-cue.js
  var SCROLLERS = [
    ".exp-side",
    ".exp-aside",
    ".exp-page:not(.exp-story)",
    ".exp-site",
    ".exp-gate",
    ".exp-book-menu",
    ".exp-decks",
    ".exp-room-in",
    ".exp-council",
    ".exp-hold",
    ".exp-flow-all",
    ".exp-runway",
    ".exp-od-dials",
    ".exp-mind-list",
    ".exp-mind-view",
    ".exp-fetes-in",
    ".exp-file"
  ].join(", ");
  var SLACK = 8;
  var BUSY = "#exp-paper, .exp-map-view, [data-roll]";
  var more = (el) => el.scrollHeight - el.scrollTop - el.clientHeight > SLACK;
  var shown2 = (el) => el.clientHeight && !el.closest("[data-ghost], .exp-page:not(.exp-on)");
  function mark(root4) {
    const view2 = root4.ownerDocument.defaultView;
    const list = Array.from(root4.querySelectorAll(SCROLLERS)).filter(shown2).map((el) => ({ el, top: el.scrollTop }));
    list.forEach(({ el }) => el.setAttribute("data-probe", ""));
    list.forEach((x) => {
      x.over = x.el.scrollHeight - x.el.clientHeight > SLACK && /auto|scroll/.test(view2.getComputedStyle(x.el).overflowY);
    });
    list.forEach(({ el, over }) => {
      el.removeAttribute("data-probe");
      if (!over) el.removeAttribute("data-cue");
      else if (!el.dataset.cue) el.dataset.cue = "end";
    });
    const state = list.filter((x) => x.over).map(({ el, top }) => {
      if (el.scrollTop !== top) el.scrollTop = top;
      return [el, more(el) ? "more" : "end"];
    });
    state.forEach(([el, cue2]) => {
      if (el.dataset.cue !== cue2) el.dataset.cue = cue2;
    });
  }
  function watchCues(root4) {
    const view2 = root4.ownerDocument.defaultView, run = () => mark(root4);
    root4.addEventListener("scroll", (e) => {
      const el = e.target;
      if (el.dataset && el.dataset.cue) el.dataset.cue = more(el) ? "more" : "end";
    }, true);
    new view2.MutationObserver((list) => {
      if (list.some((m) => !m.target.closest(BUSY))) run();
    }).observe(root4, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "data-side", "data-aside", "data-narrow"] });
    if (view2.ResizeObserver) {
      const ro = new view2.ResizeObserver(run);
      [root4, root4.querySelector(".exp-pages")].forEach((el) => el && ro.observe(el));
    }
  }

  // src/css.js
  var R2 = "#exp-shell-root";
  var TYPE = { cap: 12, note: 14, item: 16, read: 18, sub: 20, name: 24, title: 28, num: 32, show: 40 };
  var typeVars = Object.entries(TYPE).map(([key, px]) => "--t-" + key + ": calc(" + px + "px * var(--k));").join(" ");
  var grain = (tint, rise, drop) => 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="g" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="2" seed="7" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 ' + tint + " 0 0 0 0 " + tint + " 0 0 0 0 " + tint + " " + rise + " 0 0 0 " + drop + '"/></filter><rect width="240" height="240" filter="url(#g)"/></svg>') + '")';
  var cue = (color) => 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="13" height="8" fill="none" stroke="' + color + '" stroke-width="1.1"><path d="M1 1l5.5 5.5L12 1"/></svg>') + '")';
  var THEME = `
${R2} {
  --serif: ${SERIF}; --serif-en: ${SERIF_EN};
  --grain: ${grain(0.92, 0.045, -0.02)}; --tone: saturate(.84) contrast(1.03) brightness(.93); --shade: 78%; --cue: ${cue("#c9a55c")};
  --k: 1; ${typeVars}
  --side-w: 248px; --aside-w: 332px; --frame-dur: .5s; --frame-ease: cubic-bezier(.2, .7, .2, 1);
  --ease: cubic-bezier(.2, .7, .2, 1);
  --bg: radial-gradient(120% 85% at 50% 0%, #131418 0%, #0c0d10 55%, #08090b 100%); --solid: #0b0c0e;
  --pane: rgba(255, 255, 255, .018); --card: rgba(255, 255, 255, .034); --ph: #121317; --hair: rgba(233, 228, 216, .075); --line: rgba(201, 165, 92, .2);
  --text: #c2bfb8; --strong: #ece7db; --dim: #8b8882; --faint: #75726c;
  --gold: #c9a55c; --gold-hi: #e6cd92; --accent: #c9a55c; --quote: #c9a55c; --grave: #b3604f; --veil: rgba(6, 7, 9, .78);
  --sea: #17212b; --deep: rgba(6, 10, 16, .32); --shoal: rgba(140, 170, 190, .06); --land: #444a40; --river: #2a3b48; --coast: rgba(190, 196, 186, .34); --halo: rgba(12, 15, 18, .8); --night: #04070d; --night-k: .68; --mute-k: .42;
}
${R2}[data-theme="ivory"] {
  --grain: ${grain(0.16, 0.05, -0.0205)}; --tone: saturate(.86) brightness(.99); --shade: 94%; --cue: ${cue("#805b1b")};
  --bg: linear-gradient(180deg, #e9e4d9 0%, #e3ddd0 100%); --solid: #e6e1d5;
  --pane: rgba(40, 34, 20, .06); --card: rgba(255, 252, 244, .5); --ph: #d3ccbc; --hair: rgba(30, 28, 22, .15); --line: rgba(128, 91, 27, .45);
  --text: #2b303a; --strong: #141923; --dim: #5b616c; --faint: #6c7077;
  --gold: #805b1b; --gold-hi: #5f400c; --accent: #805b1b; --quote: #7a5415; --grave: #96392c; --veil: rgba(20, 26, 38, .62);
  --sea: #b9cbd0; --deep: rgba(74, 108, 124, .14); --shoal: rgba(255, 255, 255, .2); --land: #cdcfb0; --river: #93adb5; --coast: rgba(78, 90, 84, .5); --halo: rgba(236, 233, 220, .82); --night: #2c4058; --night-k: .44; --mute-k: .08;
}
${R2}[data-theme="ivory"] .exp-side {
  --text: #cdd3de; --strong: #f0eada; --dim: #929cb0; --faint: #7a859c; --gold: #c9a55c; --gold-hi: #e6cd92; --cue: ${cue("#c9a55c")};
  --hair: rgba(255, 255, 255, .1); --line: rgba(201, 165, 92, .32);
  --side-bg: ${grain(0.92, 0.045, -0.02)}, linear-gradient(180deg, #1b2434 0%, #141b28 100%); border-right-color: transparent; color: var(--text);
}
${R2}[data-theme="ivory"] .exp-aside { background-color: transparent; }
`;
  var BASE = `
${R2} { background: var(--grain), var(--bg); color: var(--text); font: var(--t-item)/1.75 var(--serif); -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
${R2} * { scrollbar-width: thin; scrollbar-color: var(--hair) transparent; }
button { cursor: pointer; letter-spacing: inherit; }
::selection { background: var(--line); }
@keyframes exp-rise { from { opacity: 0; transform: translateY(8px); } }
@keyframes exp-fade { from { opacity: 0; } }
@keyframes exp-out { to { opacity: 0; } }
@keyframes exp-bar-in { from { transform: translateY(var(--away)); } }
@keyframes exp-push { to { transform: scale(1.04); } }
.exp-out { animation: exp-out var(--out, .2s) ease both !important; pointer-events: none !important; }
@keyframes exp-flash { 0%, 30% { color: var(--gold-hi); } }
@keyframes exp-pulse { 0% { r: 9; opacity: .9; } 100% { r: 26; opacity: 0; } }
[data-ghost], [data-ghost] * { animation: none !important; }
@keyframes exp-dot { 0%, 100% { opacity: .2; } 40% { opacity: 1; } }

:is(.exp-eyebrow, .exp-nav i, .exp-nav-help i, .exp-tabs i, .exp-deck-name i) { font-family: var(--serif-en); }
.exp-eyebrow { font-size: var(--t-cap); letter-spacing: .42em; text-transform: uppercase; color: var(--gold); line-height: 1.6; }
.exp-title { font-size: var(--t-title); font-weight: 400; letter-spacing: .34em; text-indent: .34em; color: var(--strong); line-height: 1.5; }
.exp-sub { font-size: var(--t-item); letter-spacing: .26em; text-indent: .26em; color: var(--dim); }
.exp-cap { display: flex; align-items: baseline; justify-content: space-between; padding-bottom: 9px; margin-bottom: 12px; border-bottom: 1px solid var(--hair); }
.exp-cap b { font-size: var(--t-note); font-weight: 400; letter-spacing: .4em; color: var(--dim); }
.exp-row { display: flex; align-items: baseline; padding: 3px 0; font-size: var(--t-item); }
.exp-row > span { color: var(--dim); letter-spacing: .16em; }
.exp-row > i { flex: 1; margin: 0 10px; border-bottom: 1px dotted var(--hair); transform: translateY(-4px); }
.exp-row > b { font-weight: 400; color: var(--strong); font-variant-numeric: tabular-nums; letter-spacing: .04em; }
.exp-row > u:empty { display: none; }
.exp-row > em { font-style: normal; font-size: var(--t-note); color: var(--faint); margin-left: 5px; min-width: 1.2em; }
.exp-row > u { margin-right: 10px; font-size: var(--t-note); text-decoration: none; color: var(--dim); font-variant-numeric: tabular-nums; letter-spacing: .04em; }
.exp-aside .exp-row > u { animation: exp-fade .8s both; }
.exp-row > u.exp-up { color: var(--gold); }
.exp-row > u.exp-grave { color: var(--grave); }
.exp-flash { animation: exp-flash 1.4s ease-out; }
.exp-do { display: inline-block; padding: 7px 0 6px; font-size: var(--t-item); letter-spacing: .34em; text-indent: .34em; color: var(--gold); border-bottom: 1px solid var(--line); transition: color .2s, border-color .2s; }
.exp-do:hover { color: var(--gold-hi); border-color: var(--gold); }
.exp-do[disabled] { color: var(--faint); border-color: var(--hair); }
.exp-note { font-size: var(--t-note); letter-spacing: .14em; color: var(--faint); }

.exp-art { position: relative; width: 100%; overflow: hidden; background: var(--ph); }
.exp-art img { display: block; width: 100%; height: 100%; object-fit: cover; }
:is(.exp-art img, .exp-moment-art) { pointer-events: none; user-select: none; -webkit-user-select: none; }
.exp-ph { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; outline: 1px solid var(--hair); outline-offset: -1px;
  background: linear-gradient(to top right, transparent calc(50% - .5px), var(--hair) calc(50% - .5px), var(--hair) calc(50% + .5px), transparent calc(50% + .5px)),
    linear-gradient(to bottom right, transparent calc(50% - .5px), var(--hair) calc(50% - .5px), var(--hair) calc(50% + .5px), transparent calc(50% + .5px)), var(--ph); }
.exp-ph-tag { padding: 0 10px; font-size: var(--t-note); letter-spacing: .3em; text-indent: .3em; color: var(--dim); text-align: center; background: var(--ph); }
:is(.exp-now-art, .exp-scene, .exp-site, .exp-room-view, .exp-card, .exp-portrait, .exp-ward-card) .exp-ph-tag { display: none; }
.exp-ph-dim { padding: 0 8px; font-size: var(--t-cap); letter-spacing: .3em; color: var(--faint); background: var(--ph); }
:is(.exp-now-art, .exp-scene, .exp-site, .exp-room-pic, .exp-card, .exp-ward-card, .exp-lb.exp-wide, .exp-lb.exp-sq) .exp-art img { filter: var(--tone); }
.exp-art.exp-gone { filter: grayscale(1); opacity: .55; }
`;
  var FRAME2 = `
.exp-side { display: flex; flex-direction: column; padding: 34px 30px 26px; border-right: 1px solid var(--hair); background: var(--pane); overflow-y: auto; }
.exp-brand { padding-bottom: 44px; }
.exp-brand-t { font-size: var(--t-name); letter-spacing: .22em; color: var(--strong); white-space: nowrap; }
.exp-brand .exp-eyebrow { margin-top: 12px; letter-spacing: .17em; white-space: nowrap; }
.exp-nav { display: flex; flex-direction: column; }
.exp-nav button { position: relative; display: flex; align-items: baseline; justify-content: space-between; padding: 10px 0; text-align: left; color: var(--dim); transition: color .2s, padding .3s var(--ease); }
.exp-nav button b { font-size: var(--t-read); font-weight: 400; letter-spacing: .5em; }
.exp-nav button i { font-style: normal; font-size: var(--t-cap); letter-spacing: .24em; text-transform: uppercase; color: var(--faint); transition: color .2s; }
.exp-nav button::before { content: ''; position: absolute; left: 0; top: 50%; width: 0; height: 1px; background: var(--gold); transition: width .3s var(--ease); }
.exp-nav button:hover { color: var(--text); }
.exp-nav button.exp-on { color: var(--strong); padding-left: 26px; }
.exp-nav button.exp-on::before { width: 16px; }
.exp-nav button.exp-on i { color: var(--gold); }
.exp-nav button.exp-locked:not(.exp-on) { color: var(--faint); }
.exp-side-foot { margin-top: auto; padding-top: 30px; display: flex; flex-direction: column; font-size: var(--t-note); letter-spacing: .3em; color: var(--faint); }
.exp-nav-help { display: flex; align-items: baseline; justify-content: space-between; padding: 0 0 14px; text-align: left; color: var(--gold); transition: color .2s; }
.exp-nav-help b { font-size: var(--t-item); font-weight: 400; letter-spacing: .3em; white-space: nowrap; }
.exp-nav-help i { font-style: normal; font-size: var(--t-cap); letter-spacing: .24em; text-transform: uppercase; opacity: .7; }
.exp-nav-help:hover { color: var(--gold-hi); }
.exp-nav-help.exp-on { color: var(--gold-hi); }
.exp-side-end { display: flex; align-items: center; justify-content: space-between; padding-top: 14px; border-top: 1px solid var(--hair); }
.exp-leave { color: var(--faint); transition: color .2s; }
.exp-leave:hover, .exp-theme:hover { color: var(--gold-hi); }
.exp-theme { color: var(--faint); letter-spacing: .3em; margin-right: -.3em; transition: color .2s; }
@media (max-height: 780px) {
.exp-side { padding-top: 28px; }
.exp-brand { padding-bottom: 30px; }
.exp-nav button { padding: 7px 0; }
.exp-side-foot { padding-top: 20px; }
}
@media (max-height: 690px) {
.exp-side { padding: 22px 30px 18px; }
.exp-brand { padding-bottom: 20px; }
.exp-nav button { padding: 5px 0; }
.exp-side-foot { padding-top: 14px; }
}

.exp-topbar { height: 46px; padding: 0 10px; border-bottom: 1px solid var(--hair); }
.exp-top-body { display: flex; justify-content: center; overflow: hidden; }
.exp-slate { font-size: var(--t-note); letter-spacing: .26em; color: var(--dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.exp-slate b { font-weight: 400; color: var(--text); }
.exp-slate em { font-style: normal; }
.exp-slate .exp-sl-hi { color: var(--gold); }
.exp-sl-dot { text-decoration: none; margin: 0 .5em; letter-spacing: 0; color: var(--faint); }
.exp-sl-gap { display: inline-block; width: 2.4em; }
.exp-slate-slim, ${R2}[data-aside="open"]:not([data-narrow]) .exp-slate-full { display: none; }
${R2}[data-aside="open"]:not([data-narrow]) .exp-slate-slim { display: block; }
.exp-slate i { font-style: normal; }
${R2}[data-narrow] .exp-slate i { display: none; }
${R2}[data-narrow] .exp-slate { letter-spacing: .16em; }
${R2}[data-narrow] .exp-sl-gap { width: 1.2em; }
.exp-slate-full { overflow: hidden; text-overflow: ellipsis; }
.exp-top-btn, .exp-side-btn { display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; color: var(--faint); transition: color .2s; }
.exp-top-btn:hover, .exp-side-btn:hover { color: var(--gold); }
.exp-side-btn { top: 6px; right: 6px; }
.exp-bars { display: block; width: 14px; height: 7px; border-top: 1px solid currentColor; border-bottom: 1px solid currentColor; }
.exp-grip:hover::after, .exp-resizing .exp-grip::after { background: linear-gradient(to right, transparent 3px, var(--line) 3px 4px, transparent 4px); }
.exp-scrim { background: var(--veil); }

.exp-aside { padding: 0 0 30px; border-left: 1px solid var(--hair); background: var(--pane); overflow-y: auto; }
.exp-now-art { position: relative; }
.exp-now-art .exp-art::after { content: ''; position: absolute; inset: 0; background: linear-gradient(to top, var(--solid) 0%, color-mix(in srgb, var(--solid) var(--shade), transparent) 32%, color-mix(in srgb, var(--solid) 34%, transparent) 54%, transparent 80%); pointer-events: none; }
.exp-now-cap { position: absolute; left: 26px; right: 26px; bottom: 8px; z-index: 1; }
.exp-now-cap b { display: block; margin-top: 2px; font-size: var(--t-sub); font-weight: 400; letter-spacing: .3em; color: var(--strong); }
.exp-now-sec { padding: 20px 26px 0; }
.exp-day { display: flex; align-items: baseline; gap: 12px; }
.exp-day b { font-size: var(--t-num); font-weight: 400; letter-spacing: .08em; color: var(--strong); line-height: 1.2; }
.exp-day span { font-size: var(--t-note); letter-spacing: .3em; color: var(--dim); }
.exp-day-sub { margin-top: 6px; font-size: var(--t-note); letter-spacing: .24em; color: var(--dim); }
.exp-meter { padding: 5px 0 9px; }
.exp-meter .exp-row { padding-bottom: 6px; }
.exp-bar { position: relative; height: 4px; background: var(--hair); }
.exp-bar i { position: absolute; left: 0; top: 0; height: 100%; background: var(--text); opacity: .88; transition: width .85s var(--ease); }
:is(.exp-low .exp-row, .exp-gauge.exp-low) > b { color: var(--grave); }
.exp-low .exp-bar i { background: var(--grave); opacity: .94; }
.exp-tags { font-size: var(--t-item); letter-spacing: .14em; line-height: 2; color: var(--text); }
`;
  var STORY2 = `
.exp-page { padding: 0 max(28px, calc((100% - 700px) / 2)); }
.exp-story { font-size: var(--t-read); }
#exp-paper { padding: 40px 0 16px; scrollbar-width: none; }
#exp-paper::-webkit-scrollbar { display: none; }
.exp-turn { position: relative; margin-bottom: 36px; }
.exp-turn + .exp-turn { margin-top: 84px; }
.exp-turn.exp-ai .exp-text p { margin-bottom: .6em; line-height: 1.95; text-indent: 2em; text-align: justify; }
.exp-turn.exp-user .exp-text { width: fit-content; max-width: 74%; margin-left: auto; color: var(--dim); }
.exp-turn.exp-user .exp-text p { margin-bottom: .3em; }
.exp-quote { color: var(--quote); }
.exp-inner { color: var(--dim); }
.exp-turn.exp-selable { outline: 1px dashed var(--hair); outline-offset: 12px; }
.exp-turn.exp-delsel { outline: 1px solid var(--grave); outline-offset: 12px; }
.exp-ftools { float: right; display: flex; align-items: center; gap: 10px; margin: 2px 0 0 14px; color: var(--faint); opacity: .4; transition: opacity .25s; }
.exp-turn:hover .exp-ftools { opacity: 1; }
.exp-fno { font-size: var(--t-cap); letter-spacing: .2em; user-select: none; }
.exp-pen { font-size: var(--t-note); letter-spacing: .1em; color: var(--faint); transition: color .2s; }
.exp-pen:hover { color: var(--gold); }
.exp-th-head { display: flex; align-items: center; gap: 18px; width: 100%; margin-bottom: 26px; font-size: var(--t-note); line-height: 1.6; letter-spacing: .4em; color: var(--faint); transition: color .2s; }
.exp-th-head::before, .exp-th-head::after { content: ''; flex: 1; height: 1px; background: var(--hair); }
[data-mid] > * > .exp-th-head::after { clip-path: inset(0 92px 0 0); }
.exp-th-head:hover, .exp-thought.exp-open .exp-th-head { color: var(--gold); }
.exp-turn.exp-user > .exp-ftools { position: absolute; left: 0; top: 0; float: none; height: 1.66em; margin: 0; }
.exp-turn:has(> .exp-thought) > .exp-ftools { position: absolute; right: 0; top: 0; float: none; height: 21px; margin: 0; }
.exp-th-body { margin: -6px 0 26px; padding: 0 2.2em; font-size: var(--t-item); line-height: 1.85; color: var(--dim); }
.exp-dots { display: inline-flex; gap: 9px; padding: 8px 0; }
.exp-dots i { width: 4px; height: 4px; background: var(--gold); transform: rotate(45deg); animation: exp-dot 1.6s infinite; }
.exp-dots i:nth-child(2) { animation-delay: .25s; }
.exp-dots i:nth-child(3) { animation-delay: .5s; }
.exp-scene > .exp-art { max-height: 62dvh; }
.exp-scene { position: relative; margin: 30px 0; animation: exp-fade 1.3s ease both; }
.exp-scene.exp-has { cursor: zoom-in; }
.exp-scene.exp-has > .exp-art::after { content: ''; position: absolute; inset: 0 0 -1px; background: linear-gradient(to top, rgba(4, 5, 8, .88), rgba(4, 5, 8, .56) 22%, transparent 58%); pointer-events: none; }
.exp-scene-cap { position: absolute; left: 24px; bottom: 16px; z-index: 1; animation: exp-rise 1.05s .35s var(--ease) both; }
.exp-scene-cap b { display: block; margin-top: 4px; font-size: var(--t-name); font-weight: 400; letter-spacing: .32em; color: var(--strong); line-height: 1.5; }
.exp-scene.exp-has .exp-scene-cap b { color: #f2eee4; }
.exp-scene.exp-has .exp-scene-cap .exp-eyebrow { color: #dcc48c; }
.exp-cut { width: 120px; height: 1px; margin: 38px auto; background: var(--gold); opacity: .55; }
.exp-opts { margin: 0 0 30px; }
.exp-opts .exp-eyebrow { margin-bottom: 6px; }
.exp-opt { display: grid; grid-template-columns: 40px 1fr; align-items: baseline; width: 100%; padding: 10px 0; text-align: left; border-bottom: 1px solid var(--hair); color: var(--text); line-height: 1.8; transition: opacity .25s, color .2s; }
.exp-opt > * { transition: transform .3s var(--ease); }
.exp-opt i { font-style: normal; font-size: var(--t-note); letter-spacing: .1em; color: var(--gold); }
.exp-opt:last-child { border-bottom: none; }
.exp-opts:hover .exp-opt:not(:hover) { opacity: .42; }
.exp-opt:hover { color: var(--strong); }
.exp-opt:hover > * { transform: translateX(8px); }
.exp-opt.exp-in { animation: exp-rise .65s var(--ease) both; animation-delay: calc(var(--i) * 80ms + var(--t, 0ms)); }
.exp-earlier { display: block; margin: 0 auto 30px; font-size: var(--t-note); letter-spacing: .3em; color: var(--faint); }
.exp-earlier:hover { color: var(--gold); }
#exp-status { min-height: 24px; font-size: var(--t-note); letter-spacing: .26em; color: var(--dim); text-align: center; }
#exp-writing { position: relative; display: flex; align-items: flex-end; gap: 20px; padding: 14px 0 22px; border-top: 1px solid var(--line); }
#exp-writing.exp-with-patch::before { content: '随带批单'; position: absolute; left: 0; top: -9px; padding-right: 12px; font-size: var(--t-note); line-height: 17px; letter-spacing: .3em; color: var(--gold); background: var(--solid); animation: exp-fade .8s both; }
#exp-writing textarea { flex: 1; max-height: 180px; resize: none; font-size: var(--t-read); line-height: 1.75; color: var(--strong); }
#exp-writing textarea::placeholder { color: var(--faint); letter-spacing: .26em; }
#exp-writing button { flex: none; padding-bottom: 3px; font-size: var(--t-note); letter-spacing: .3em; color: var(--faint); white-space: nowrap; transition: color .2s; }
#exp-writing button:not([disabled]):hover { color: var(--gold-hi); }
#exp-writing button[disabled] { opacity: .4; }
#exp-writing #exp-send { color: var(--gold); }
#exp-delbar { align-items: center; justify-content: center; gap: 26px; padding: 14px 0 22px; border-top: 1px solid var(--line); font-size: var(--t-note); letter-spacing: .26em; color: var(--dim); }
#exp-delbar button { color: var(--dim); }
#exp-delbar button:not([disabled]):hover { color: var(--gold-hi); }
#exp-delbar #exp-del-confirm:not([disabled]) { color: var(--grave); }
#exp-delbar .exp-armed { border-bottom: 1px solid var(--grave); }
#exp-jump { position: absolute; right: max(28px, calc((100% - 700px) / 2)); bottom: 92px; width: 30px; height: 30px; color: var(--dim); transition: color .2s; }
#exp-jump:hover { color: var(--gold); }
.exp-chev { display: block; width: 9px; height: 9px; margin: 0 auto; border-right: 1px solid currentColor; border-bottom: 1px solid currentColor; transform: rotate(45deg) translate(-2px, -2px); }
.exp-story-edit textarea { padding: 14px 16px; border: 1px solid var(--line); line-height: 1.8; }
.exp-story-edit-row { display: flex; justify-content: flex-end; gap: 24px; margin-top: 10px; font-size: var(--t-note); letter-spacing: .3em; }
.exp-edit-btn { color: var(--dim); }
.exp-edit-btn.exp-primary { color: var(--gold); }
`;
  var PAGES = `
.exp-page:not(.exp-story) { container: exp-page / size; padding: 0 max(28px, calc((100% - 960px) / 2)); overflow-y: auto; }
.exp-pg { padding: 40px 0 60px; }
.exp-page.exp-enter .exp-pg > * { animation: exp-rise .65s var(--ease) both; }
.exp-page.exp-enter .exp-pg > :nth-child(2) { animation-delay: .07s; }
.exp-page.exp-enter .exp-pg > :nth-child(3) { animation-delay: .14s; }
.exp-page.exp-enter .exp-pg > :nth-child(n+4) { animation-delay: .2s; }
.exp-head { margin-bottom: 40px; text-align: center; }
.exp-pg > .exp-head { display: none; }
.exp-pg-empty > .exp-head, ${R2}[data-narrow] .exp-pg > .exp-head { display: block; }
.exp-head .exp-title { margin: 14px 0 10px; }
.exp-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 30px 44px; }
.exp-figs { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 24px; margin-bottom: 46px; text-align: center; }
.exp-fig b { display: block; font-size: var(--t-num); font-weight: 400; letter-spacing: .04em; color: var(--strong); line-height: 1.25; font-variant-numeric: tabular-nums; }
.exp-fig b small { margin-left: 6px; font-size: var(--t-note); letter-spacing: .2em; color: var(--dim); }
.exp-fig span { font-size: var(--t-note); letter-spacing: .34em; text-indent: .34em; color: var(--dim); }
.exp-fig em { display: block; font-style: normal; font-size: var(--t-note); letter-spacing: .3em; color: var(--gold); }
.exp-tabs { display: flex; justify-content: center; gap: 46px; margin-bottom: 40px; }
.exp-tabs button { padding-bottom: 8px; font-size: var(--t-sub); line-height: 1.55; letter-spacing: .4em; text-indent: .4em; color: var(--faint); border-bottom: 1px solid transparent; transition: color .2s, border-color .2s; }
.exp-tabs button i { display: block; font-style: normal; font-size: var(--t-cap); letter-spacing: .26em; text-indent: .26em; text-transform: uppercase; white-space: nowrap; }
.exp-tabs button:hover { color: var(--text); }
.exp-tabs button.exp-cur { color: var(--strong); border-color: var(--gold); }
.exp-tabs button.exp-cur i { color: var(--gold); }

${R2} .exp-page.exp-page[data-page="chart"]:not(.exp-story) { padding: 0; overflow: hidden; }
.exp-map { position: relative; display: flex; flex-direction: column; height: 100%; }
.exp-page.exp-enter .exp-map { animation: exp-fade .7s both; }
.exp-map-stage { position: relative; flex: 1; min-height: 0; overflow: hidden; }
.exp-map-view { position: absolute; inset: 0; overflow: hidden; background: var(--sea); cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
.exp-map-view.exp-drag { cursor: grabbing; }
.exp-map-view svg { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
.exp-map-base path { fill: none; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.exp-map-base .exp-m-deep { fill: var(--deep); }
.exp-map-base .exp-m-shoal { stroke: var(--shoal); stroke-width: 15; }
.exp-map-base .exp-m-shoal2 { stroke-width: 7; }
.exp-map-base .exp-m-land { fill: var(--land); }
.exp-map-base .exp-m-lake { fill: var(--sea); stroke: var(--river); stroke-width: .7; }
.exp-map-base .exp-m-river { stroke: var(--river); stroke-width: 1; }
.exp-map-base .exp-m-coast { stroke: var(--coast); stroke-width: .9; }
.exp-map-base .exp-m-grat { stroke: var(--hair); stroke-width: 1; }
.exp-map-base .exp-m-fine { display: none; }
.exp-close .exp-map-base .exp-m-fine { display: inline; }
.exp-m-ice, .exp-m-snow { opacity: 0; transition: opacity 1.3s ease; }
:is(.exp-m-ice, .exp-m-snow).exp-laid { opacity: 1; }
.exp-m-night { opacity: calc(var(--dark, 0) * var(--night-k)); transition: opacity 1.3s ease; }
#exp-m-dusk stop { stop-color: var(--night); stop-opacity: 1; }
#exp-m-dusk stop:first-child { stop-opacity: .3; }
#exp-m-dusk stop:nth-child(2) { stop-opacity: .56; }
.exp-map-base .exp-m-river, .exp-map-base .exp-m-lake { opacity: calc(1 - var(--ice, 0) * .7); }
.exp-map-base .exp-route { stroke: var(--gold); stroke-width: 1.3; opacity: calc(.85 + var(--dark, 0) * .15); }
.exp-map-base .exp-route.exp-dim { stroke: var(--text); stroke-width: 1.2; stroke-dasharray: 2 6; opacity: calc(.65 - var(--dark, 0) * .3); }
.exp-map-base .exp-route.exp-wake { stroke: var(--gold-hi); stroke-width: 1.8; stroke-linecap: round; opacity: 1; }
.exp-lead { fill: var(--gold-hi); opacity: 0; pointer-events: none; transition: opacity .6s; }
.exp-map-base .exp-route { transition: opacity .8s ease; }
.exp-map-base .exp-route.exp-leg { opacity: 0; transition: none; }
.exp-sailing .exp-lead { opacity: 1; }
.exp-sailing .exp-node.exp-here .exp-pulse { display: none; }
.exp-node:not(.exp-known, .exp-here, .exp-sel, :hover) { opacity: calc(1 - var(--dark, 0) * var(--mute-k)); }
.exp-m-lands, .exp-m-edge { opacity: calc(1 - var(--dark, 0) * var(--mute-k)); }
.exp-m-edge text { font-size: var(--t-cap); letter-spacing: .08em; fill: var(--text); paint-order: stroke; stroke: var(--halo); stroke-width: 3px; font-variant-numeric: tabular-nums; }
.exp-m-lands text { font-size: var(--t-note); letter-spacing: .4em; fill: var(--text); paint-order: stroke; stroke: var(--halo); stroke-width: 3px; stroke-opacity: .7; stroke-linejoin: round; pointer-events: none; }
.exp-m-lands text.exp-m-l1 { font-size: var(--t-item); letter-spacing: .7em; }
.exp-node { cursor: pointer; }
.exp-node circle { fill: none; }
.exp-node .exp-dot { fill: var(--solid); stroke: var(--text); stroke-width: 1.2; transition: fill .2s, stroke .2s; }
.exp-node.exp-known .exp-dot { fill: var(--gold); stroke: var(--gold); }
.exp-node text { font-size: var(--t-item); letter-spacing: .14em; fill: var(--text); paint-order: stroke; stroke: var(--halo); stroke-width: 3.5px; stroke-linejoin: round; transition: fill .2s, opacity .2s; }
.exp-node.exp-known text { fill: var(--gold-hi); }
.exp-node.exp-mute text { opacity: 0; pointer-events: none; }
.exp-node:hover text, .exp-node.exp-sel text { fill: var(--strong); }
.exp-node.exp-mute:not(.exp-sel):hover text { opacity: 1; }
.exp-node .exp-ring { stroke: transparent; stroke-width: 1; transition: stroke .25s; }
:is(.exp-node:hover, .exp-node.exp-here) .exp-ring { stroke: var(--gold); }
.exp-node.exp-sel .exp-ring { stroke: var(--strong); stroke-width: 2; }
.exp-node .exp-pulse { display: none; stroke: var(--gold); stroke-width: 1.2; animation: exp-pulse 3.2s ease-out infinite; }
.exp-node.exp-here .exp-pulse { display: inline; }
.exp-node .exp-hit { fill: transparent; }
.exp-map-head { display: none; position: absolute; left: 0; top: 0; padding: 26px 90px 40px 30px; pointer-events: none; background: radial-gradient(120% 120% at 0 0, var(--halo) 0%, transparent 70%); }
.exp-map-head .exp-title { margin-top: 4px; font-size: var(--t-title); text-indent: 0; }
.exp-map-zoom { position: absolute; right: 6px; top: 6px; padding: 8px; background: radial-gradient(closest-side, var(--halo) 35%, transparent); display: flex; flex-direction: column; }
.exp-map-zoom button { display: flex; align-items: center; justify-content: center; width: 36px; height: 36px; font-size: var(--t-sub); line-height: 1; color: var(--strong); transition: color .2s; }
.exp-map-zoom button:hover { color: var(--gold-hi); }
.exp-map-zoom button[disabled] { opacity: .35; }
.exp-map-zoom button i { width: 9px; height: 9px; border: 1px solid currentColor; transform: rotate(45deg); }
.exp-map-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px 30px; padding: 11px 22px 10px 30px; border-top: 1px solid var(--hair); }
.exp-legend { display: flex; flex-wrap: wrap; gap: 4px 22px; font-size: var(--t-note); letter-spacing: .22em; color: var(--dim); }
.exp-legend i { display: inline-block; width: 7px; height: 7px; margin-right: 8px; border-radius: 50%; border: 1px solid var(--dim); }
.exp-legend i.exp-k { background: var(--gold); border-color: var(--gold); }
.exp-legend i.exp-c { border-color: var(--gold); box-shadow: 0 0 0 3px var(--solid), 0 0 0 4px var(--gold); }
.exp-map-scale { display: flex; flex: none; align-items: center; gap: 12px; font-size: var(--t-note); letter-spacing: .14em; color: var(--dim); white-space: nowrap; }
.exp-map-scale i { height: 5px; border: 1px solid var(--dim); border-top: none; }
.exp-map-pop { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.exp-pop { position: absolute; right: 18px; bottom: 18px; display: flex; width: clamp(296px, 35%, 372px); pointer-events: auto; box-shadow: 0 0 0 1px var(--line), 0 18px 50px rgba(0, 0, 0, .34); }
.exp-first .exp-pop { animation: exp-rise .32s var(--ease) both; }
.exp-site { position: relative; flex: 1; min-width: 0; overflow-y: auto; background: var(--solid); }
.exp-site > .exp-art::after { content: ''; position: absolute; inset: 0; background: linear-gradient(to top, var(--solid) 0%, color-mix(in srgb, var(--solid) var(--shade), transparent) 34%, color-mix(in srgb, var(--solid) 34%, transparent) 54%, transparent 80%); pointer-events: none; }
.exp-site-cap { position: relative; margin-top: -60px; padding: 0 22px; }
.exp-site h3 { margin: 2px 0 0; font-size: var(--t-name); font-weight: 400; letter-spacing: .3em; color: var(--strong); }
.exp-site-body { padding: 8px 22px 16px; }
.exp-pop.exp-sheet { left: 0; right: 0; bottom: 0; width: auto; }
.exp-sheet .exp-site > .exp-art { max-height: 190px; }
.exp-site-at { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 14px; padding-bottom: 10px; border-bottom: 1px solid var(--hair); font-size: var(--t-note); letter-spacing: .06em; color: var(--dim); font-variant-numeric: tabular-nums; }
.exp-site-at span + span { color: var(--gold); letter-spacing: .24em; }
.exp-site p { min-height: 3.6em; margin: 10px 0 0; font-size: var(--t-item); line-height: 1.8; }
.exp-site .exp-sign { min-height: 0; margin-top: 6px; }
.exp-site-x { position: absolute; right: 10px; top: 10px; width: 36px; height: 36px; color: #f0eada; filter: drop-shadow(0 0 4px rgba(0, 0, 0, .8)); }
.exp-site-x::before, .exp-site-x::after { content: ''; position: absolute; left: 10px; top: 17px; width: 16px; height: 1px; background: currentColor; transform: rotate(45deg); }
.exp-site-x::after { transform: rotate(-45deg); }
.exp-ph + .exp-site-x { color: var(--strong); filter: none; }
.exp-site-x:hover, .exp-ph + .exp-site-x:hover { color: var(--gold-hi); }

.exp-ship-top { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px 40px; margin-bottom: 26px; }
.exp-ship-top .exp-tabs { justify-content: flex-start; gap: 38px; margin-bottom: 0; }
.exp-berth-left { display: flex; flex-direction: column; min-width: 0; }
.exp-ship-pick { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 26px; }
.exp-ship-pick .exp-eyebrow { margin-right: calc((100% - 104px - 20px - 18px) / 2 - var(--t-item) * 5.64 - .28em); letter-spacing: .28em; white-space: nowrap; }
.exp-ship-names { display: flex; gap: 28px; }
.exp-ship-names button { padding-bottom: 8px; font-size: var(--t-read); letter-spacing: .28em; color: var(--faint); white-space: nowrap; background: linear-gradient(var(--gold), var(--gold)) no-repeat 0 100% / 0 1px; transition: color .2s, background-size .25s var(--ease); }
.exp-ship-names button:hover { color: var(--text); }
.exp-ship-names button.exp-cur { color: var(--strong); background-size: calc(100% - .28em) 1px; transition-duration: .05s, .25s; }
.exp-decks { --pad: 30px; --lh: 34px; --ls: .16em; }
.exp-deck { display: grid; grid-template-columns: 104px minmax(0, 1fr); column-gap: 20px; align-items: start; padding-bottom: var(--pad); }
.exp-deck:last-child { padding-bottom: 0; }
.exp-deck-name { display: flex; flex-direction: column; gap: 3px; padding-top: calc((var(--lh) - 22px) / 2); white-space: nowrap; }
.exp-deck-name b { font-size: var(--t-note); font-weight: 400; letter-spacing: .24em; line-height: 1.6; color: var(--dim); transition: color .2s; }
.exp-deck-name i { font-style: normal; font-size: var(--t-cap); letter-spacing: .1em; text-transform: uppercase; color: var(--faint); transition: color .2s; }
.exp-deck.exp-on .exp-deck-name b { color: var(--strong); }
.exp-deck.exp-on .exp-deck-name i { color: var(--gold); }
.exp-deck p { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 18px; margin: 0; }
.exp-deck button { position: relative; justify-self: start; font-size: var(--t-item); line-height: var(--lh); letter-spacing: var(--ls); color: var(--text); white-space: nowrap; background: linear-gradient(var(--gold), var(--gold)) no-repeat 0 calc(100% - 3px) / 0 1px; transition: color .2s, background-size .25s var(--ease); }
.exp-deck button:hover { color: var(--gold-hi); }
.exp-deck button.exp-sel { color: var(--strong); background-size: calc(100% - var(--ls)) 1px; transition-duration: .05s, .25s; }
.exp-deck button.exp-cur { color: var(--gold); }
.exp-deck button.exp-cur:hover { color: var(--gold-hi); }
.exp-room-view { margin-top: 26px; }
:is(.exp-art, .exp-room-pic, .exp-now-art).exp-zoom { cursor: zoom-in; }
.exp-room-pic .exp-art { aspect-ratio: 4 / 3 !important; }
.exp-room-txt { margin-top: 20px; }
.exp-room-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
.exp-room-head h3 { margin: 3px 0 0; font-size: var(--t-name); font-weight: 400; letter-spacing: .3em; line-height: 1.35; color: var(--strong); }
.exp-room-head > .exp-do { flex: none; margin-bottom: 2px; }
.exp-room-txt p { margin: 0; font-size: var(--t-read); line-height: 1.8; }

.exp-burn { padding-left: 34px; margin-bottom: 30px; }
.exp-burn-plot { position: relative; height: 220px; border-left: 1px solid var(--hair); border-bottom: 1px solid var(--line); }
.exp-burn-plot svg { position: absolute; inset: 0; display: block; width: 100%; height: 100%; overflow: visible; }
.exp-burn-plot polyline { fill: none; stroke-width: 1.6px; stroke-linejoin: round; stroke-linecap: round; }
.exp-page.exp-enter :is(.exp-burn-plot, .exp-hist-plot) polyline { animation: exp-fade .75s both; }
.exp-burn-plot polyline.exp-b-food { stroke: var(--strong); }
.exp-burn-plot polyline.exp-b-coal { stroke: var(--gold); }
.exp-burn-plot polyline.exp-b-morale { stroke: var(--grave); }
.exp-burn-plot polyline.exp-b-next { stroke-width: 1.2px; stroke-dasharray: 5 4; }
.exp-b-cold rect { fill: var(--text); opacity: .055; }
.exp-burn-plot > span:not(.exp-sim-y) { position: absolute; top: 6px; transform: translateX(-50%); white-space: nowrap; font-size: var(--t-cap); letter-spacing: .34em; text-indent: .34em; color: var(--faint); pointer-events: none; }
.exp-burn-plot > .exp-sim-y { position: absolute; right: calc(100% + 9px); font-size: var(--t-cap); line-height: 1; letter-spacing: .04em; color: var(--faint); font-variant-numeric: tabular-nums; pointer-events: none; }
.exp-sim-hi { top: -5px; }
.exp-sim-mid { top: 50%; transform: translateY(-50%); }
.exp-sim-lo { bottom: -4px; }
.exp-burn-axis { position: relative; height: 22px; white-space: nowrap; }
.exp-burn-axis span { position: absolute; top: 7px; transform: translateX(-50%); font-size: var(--t-cap); letter-spacing: .08em; color: var(--faint); }
.exp-burn-axis span::before { content: ''; position: absolute; left: 50%; top: -7px; width: 1px; height: 4px; background: var(--line); }
.exp-burn-axis span:first-child { transform: none; }
.exp-burn-axis span:first-child::before { left: 0; }
.exp-burn-axis span.exp-end { transform: translateX(-100%); }
.exp-burn-axis span.exp-end::before { left: 100%; }
.exp-fig:is(.exp-k-food, .exp-k-coal, .exp-k-morale) span::before { content: ''; display: inline-block; vertical-align: middle; width: 13px; height: 0; margin-right: 7px; border-top: 1.6px solid var(--strong); }
.exp-fig.exp-k-coal span::before { border-color: var(--gold); }
.exp-fig.exp-k-morale span::before { border-color: var(--grave); }
.exp-fig em s { text-decoration: none; color: var(--dim); letter-spacing: .12em; }

.exp-hold-lists { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 36px 52px; }
.exp-hold-lists .exp-cap { gap: 10px; margin-bottom: 24px; }
.exp-hold-lists .exp-cap .exp-eyebrow { letter-spacing: .26em; white-space: nowrap; }
.exp-hold-lists .exp-cap b { letter-spacing: .26em; white-space: nowrap; }
.exp-hold-items { display: flex; flex-direction: column; gap: 26px; }
.exp-hi-top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 9px; }
.exp-hi-top > span { font-size: var(--t-item); letter-spacing: .18em; color: var(--text); }
.exp-hi-top > b { font-size: var(--t-sub); font-weight: 400; letter-spacing: .04em; color: var(--strong); font-variant-numeric: tabular-nums; white-space: nowrap; }
.exp-hi-top > b s { text-decoration: none; }
.exp-hi-top > b em { margin-left: 5px; font-style: normal; font-size: var(--t-note); letter-spacing: .1em; color: var(--faint); }
.exp-hi-bar { position: relative; height: 4px; background: var(--hair); }
.exp-hi-bar i { position: absolute; left: 0; top: 0; bottom: 0; background: var(--text); opacity: .88; transition: width .4s var(--ease), background .2s; }
.exp-hi-bar i.exp-up { background: var(--gold); opacity: 1; }
.exp-hi.exp-hi-gain .exp-hi-top > b { color: var(--gold); }
.exp-hi.exp-hi-low1 .exp-hi-bar i:not(.exp-up) { background: var(--gold); opacity: .92; }
.exp-hi.exp-hi-low2 .exp-hi-bar i:not(.exp-up) { background: var(--grave); opacity: .94; }
.exp-hi.exp-hi-low2 .exp-hi-top > b { color: var(--grave); }
.exp-hi.exp-hi-mute .exp-hi-top > :is(span, b) { color: var(--faint); }
.exp-hi.exp-hi-mute .exp-hi-bar i { background: repeating-linear-gradient(-45deg, var(--faint) 0 2px, transparent 2px 5px); opacity: .55; }

.exp-stat-layout { display: grid; grid-template-columns: minmax(220px, .76fr) minmax(0, 1.24fr); gap: 34px 52px; }
.exp-stat-left, .exp-stat-right, .exp-sq { display: flex; flex-direction: column; min-width: 0; }
.exp-stat-right { gap: 30px; }
.exp-flow-all { display: flex; flex-direction: column; gap: 4px; }
.exp-flow-all .exp-row { width: 100%; padding: 3.5px 0; text-align: left; transition: padding .2s var(--ease); }
.exp-flow-all .exp-row > span { transition: color .2s; }
.exp-flow-all .exp-row:hover > span { color: var(--text); }
.exp-flow-all .exp-row > b.exp-up { color: var(--gold); }
.exp-flow-all .exp-row.exp-row-idle > b { color: var(--faint); }
.exp-flow-all .exp-row.exp-cur { padding-left: 12px; box-shadow: inset 1px 0 0 var(--gold); }
.exp-flow-all .exp-row.exp-cur > span { color: var(--strong); }
.exp-stat-empty { padding: 6px 0; font-size: var(--t-note); color: var(--faint); }
.exp-runway { display: flex; flex-direction: column; gap: 6px; }
.exp-rw-row { display: grid; grid-template-columns: 72px minmax(0, 1fr) 64px; align-items: center; gap: 14px; width: 100%; padding: 3px 0; text-align: left; }
.exp-rw-row > span { font-size: var(--t-item); letter-spacing: .16em; color: var(--dim); white-space: nowrap; transition: color .2s, padding .2s var(--ease); }
.exp-rw-row:hover > span { color: var(--text); }
.exp-rw-row.exp-cur { box-shadow: inset 1px 0 0 var(--gold); }
.exp-rw-row.exp-cur > span { padding-left: 10px; color: var(--strong); }
.exp-rw-track { position: relative; height: 4px; background: var(--hair); }
.exp-rw-track i { position: absolute; left: 0; top: 0; bottom: 0; background: var(--text); transition: width .4s var(--ease), background .2s; }
.exp-rw-row.exp-cur .exp-rw-track i { background: var(--strong); }
.exp-rw-row > b { font-size: var(--t-item); font-weight: 400; color: var(--strong); text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.exp-rw-row > b small { margin-left: 4px; font-size: var(--t-note); color: var(--faint); }
.exp-rw-row.exp-rw-lv1 .exp-rw-track i { background: var(--gold); }
.exp-rw-row.exp-rw-lv1 > b { color: var(--gold); }
.exp-rw-row.exp-rw-lv2 .exp-rw-track i { background: var(--grave); }
.exp-rw-row.exp-rw-lv2 > b { color: var(--grave); }
.exp-sq-chart .exp-cap b { color: var(--strong); letter-spacing: .16em; font-variant-numeric: tabular-nums; }
.exp-hist { color: var(--strong); }
.exp-hist.exp-is-gain { color: var(--gold); }
.exp-hist-plot { position: relative; height: 180px; border-left: 1px solid var(--hair); border-bottom: 1px solid var(--line); }
.exp-hist-plot svg { position: absolute; inset: 0; display: block; width: 100%; height: 100%; overflow: visible; }
.exp-hist-grid line { stroke: var(--hair); stroke-width: 1px; stroke-dasharray: 2 5; }
.exp-hist-plot polyline { fill: none; stroke: currentColor; stroke-width: 1.6px; stroke-linejoin: round; }
.exp-hist-plot polygon { fill: url(#exp-hg); }
.exp-hist-plot > i { position: absolute; width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px; border-radius: 50%; background: var(--gold); box-shadow: 0 0 0 3px var(--solid); }
.exp-hist-plot > span { position: absolute; left: 8px; font-size: var(--t-cap); letter-spacing: .08em; color: var(--faint); font-variant-numeric: tabular-nums; pointer-events: none; }
.exp-hist-hi { top: 4px; }
.exp-hist-lo { bottom: 4px; }

.exp-od-dials { margin-bottom: 16px; }
.exp-orders > .exp-sign { justify-content: center; gap: 12px 42px; margin: 0 0 34px; }
.exp-dial { padding: 14px 0 15px; border-bottom: 1px solid var(--hair); }
.exp-dial-head { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 13px; }
.exp-dial-head b { font-size: var(--t-item); font-weight: 400; letter-spacing: .3em; color: var(--dim); }
.exp-dial-head b em { margin-left: 1.4em; font-style: normal; font-size: var(--t-note); letter-spacing: .14em; color: var(--gold); }
.exp-dial-head span { font-size: var(--t-note); letter-spacing: .08em; color: var(--faint); font-variant-numeric: tabular-nums; transition: color .2s; }
.exp-dial-head span.exp-pend { color: var(--gold); }
.exp-dial-track { position: relative; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); }
.exp-dial-track::before { content: ''; position: absolute; left: calc(50% / var(--n)); top: 5px; width: calc((var(--n) - 1) * 100% / var(--n)); height: 1px; background: var(--line); }
.exp-dial-track > * { position: relative; display: flex; flex-direction: column; align-items: center; gap: 8px; color: var(--dim); transition: color .2s; }
.exp-dial-track i { width: 11px; height: 11px; border-radius: 50%; border: 1px solid var(--dim); background: var(--solid); transition: border-color .2s, background .2s, box-shadow .2s; }
.exp-dial-track em { font-style: normal; font-size: var(--t-item); letter-spacing: .08em; white-space: nowrap; }
.exp-dial-track button:hover { color: var(--gold-hi); }
.exp-dial-track button:hover i { border-color: var(--gold-hi); }
.exp-dial-track .exp-cur { color: var(--strong); }
.exp-dial-track .exp-cur i { border-color: var(--gold); background: var(--gold); }
.exp-dial-track .exp-pend { color: var(--gold); }
.exp-dial-track .exp-pend i { border-color: var(--gold); box-shadow: 0 0 0 3px var(--solid), 0 0 0 4px var(--gold); }
.exp-dial-track :is(.exp-cur, .exp-pend), .exp-dial-track :is(.exp-cur, .exp-pend) i { transition-duration: .05s; }
.exp-dial-track .exp-off { color: var(--faint); }
.exp-dial-track .exp-off i { border-style: dashed; border-color: var(--faint); }
.exp-sign { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 30px; min-height: 40px; margin-top: 16px; }

.exp-life-side { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: flex-end; gap: 4px 30px; padding-bottom: 9px; }
.exp-life-top .exp-tabs { gap: clamp(20px, 6cqw, 38px); }
.exp-life-top .exp-tabs button i { white-space: nowrap; }
.exp-life-top .exp-note { white-space: nowrap; }
.exp-life-top .exp-note i { font-style: normal; }
.exp-fetes-in { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 24px; }
.exp-card { display: flex; flex-direction: column; min-width: 0; background: var(--card); box-shadow: inset 0 0 0 1px var(--hair); }
.exp-card .exp-art { flex: none; outline: 0; transition: opacity .2s; }
.exp-card-txt { flex: 1; display: flex; flex-direction: column; padding: 15px 18px 16px; }
.exp-card h3 { margin: 0 0 8px; font-size: var(--t-read); font-weight: 400; line-height: 1.5; letter-spacing: .16em; color: var(--strong); white-space: nowrap; }
.exp-card .exp-bill { margin-top: auto; font-size: var(--t-note); line-height: 1.6; letter-spacing: .1em; color: var(--dim); }
.exp-card .exp-bill > span { display: block; }
.exp-card .exp-bill b { font-weight: 400; color: var(--gold); }
.exp-card-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 14px; margin-top: 2px; }
.exp-card-row > b { white-space: nowrap; }
.exp-card-row > :is(.exp-do, .exp-note) { flex: none; margin-left: auto; white-space: nowrap; }
.exp-card-row > .exp-do { padding: 0 0 5px; letter-spacing: .3em; text-indent: .3em; }
.exp-card.exp-off h3 { color: var(--dim); }
.exp-card.exp-off .exp-art { opacity: .5; }
.exp-mood { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px 52px; margin-bottom: 22px; }
.exp-gauge { display: flex; align-items: center; gap: 14px; white-space: nowrap; }
.exp-gauge span { font-size: var(--t-item); letter-spacing: .24em; color: var(--text); }
.exp-gauge em { font-style: normal; font-size: var(--t-note); letter-spacing: .2em; color: var(--dim); }
.exp-gauge .exp-bar { flex: 1; min-width: 0; }
.exp-gauge b { min-width: 1.6em; font-size: var(--t-name); font-weight: 400; line-height: 1.2; text-align: right; color: var(--strong); font-variant-numeric: tabular-nums; }
:is(.exp-md1, .exp-md2) { text-decoration: none; }
.exp-md1 { color: var(--gold) !important; }
.exp-md2 { color: var(--grave) !important; }
.exp-mind { display: grid; gap: 34px; }
.exp-pg-soon { position: relative; min-height: 100cqh; }
.exp-soon { position: absolute; inset: 0; display: grid; place-items: center; font-size: var(--t-sub); letter-spacing: .5em; text-indent: .5em; color: var(--dim); pointer-events: none; }
.exp-mind-list button { display: block; width: 100%; padding: 9px 0; text-align: left; transition: padding .2s var(--ease), box-shadow .2s; }
.exp-mind-list .exp-row { padding: 0; font-size: var(--t-item); }
.exp-mind-list .exp-row > span { letter-spacing: .12em; color: var(--text); transition: color .2s; }
.exp-mind-list .exp-row > b { font-size: var(--t-note); letter-spacing: .2em; margin-right: -.2em; }
.exp-mind-list small { display: block; margin-top: 2px; font-size: var(--t-note); letter-spacing: .08em; color: var(--dim); }
.exp-mind-list button:hover .exp-row > span { color: var(--gold-hi); }
.exp-mind-list button.exp-cur { padding-left: 12px; box-shadow: inset 1px 0 0 var(--gold); transition-duration: .2s, .05s; }
.exp-mind-list button.exp-cur .exp-row > span { color: var(--strong); transition-duration: .05s; }
.exp-mind-list .exp-row > b + b { margin-left: 1em; }
.exp-mind-list > .exp-cap { margin-bottom: 8px; }
.exp-ward-bar { margin-bottom: 24px; }
.exp-ward-bar .exp-tally { margin-top: 6px; }
.exp-ward-none { padding: 14px 0; }
.exp-ward-card { display: flex; gap: 26px; padding-bottom: 18px; border-bottom: 1px solid var(--hair); }
.exp-ward-card > .exp-art { flex: none; align-self: flex-start; width: 176px; }
.exp-ward-body { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; }
.exp-ward-sec { display: flex; align-items: baseline; gap: 14px; padding: 4px 0; font-size: var(--t-item); letter-spacing: .18em; }
.exp-ward-sec em { font-style: normal; font-size: var(--t-note); letter-spacing: .3em; color: var(--faint); }
.exp-ward-sec b { font-weight: 400; color: var(--strong); }
.exp-mind-view .exp-ward-note { margin: 0; padding: 14px 0; border-bottom: 1px solid var(--hair); }
.exp-ward .exp-mind-acts { margin-top: 12px; }
.exp-mind-head h3 { margin: 0 0 5px; font-size: var(--t-name); font-weight: 400; line-height: 1.4; letter-spacing: .2em; color: var(--strong); }
.exp-mind-view .exp-post { font-size: var(--t-item); letter-spacing: .2em; color: var(--dim); }
.exp-mind-view .exp-cast-meta { margin: 20px 0 16px; }
.exp-mind-view p { margin: 0 0 24px; font-size: var(--t-read); line-height: 1.9; }
.exp-mind-act { display: grid; grid-template-columns: 6.6em minmax(0, 1fr) auto; gap: 0 16px; align-items: baseline; padding: 10px 0; }
.exp-mind-act b { font-size: var(--t-item); font-weight: 400; letter-spacing: .16em; color: var(--strong); white-space: nowrap; transition: color .2s; }
.exp-mind-act > span { font-size: var(--t-note); letter-spacing: .1em; color: var(--dim); }
.exp-mind-act > .exp-note { color: var(--faint); letter-spacing: .14em; white-space: nowrap; }
.exp-mind-act .exp-do { padding: 0 0 5px; letter-spacing: .3em; text-indent: .3em; white-space: nowrap; }
.exp-mind-act.exp-off b { color: var(--dim); }

.exp-tally { display: flex; gap: 3px; height: 2px; margin: 18px 0 12px; }
.exp-tally i { min-width: 2px; background: var(--text); }
.exp-tally i.exp-h1 { background: var(--dim); }
.exp-tally i.exp-h2 { background: var(--gold); }
.exp-tally i.exp-h3 { background: var(--grave); }
.exp-count { display: flex; justify-content: space-between; padding-bottom: 12px; border-bottom: 1px solid var(--hair); font-size: var(--t-note); letter-spacing: .2em; color: var(--dim); }
.exp-count b { font-weight: 400; margin-left: 7px; color: var(--strong); font-variant-numeric: tabular-nums; }

.exp-cast-tabs { flex-wrap: wrap; gap: 14px 36px; }
.exp-cast-tabs button.exp-gone:not(.exp-cur) { opacity: .55; }
.exp-cast-in { display: grid; grid-template-columns: minmax(0, 320px) minmax(0, 1fr); gap: 36px 52px; align-items: start; }
.exp-figure { min-width: 0; }
.exp-portrait.exp-zoom { cursor: zoom-in; }
.exp-looks { display: flex; justify-content: space-between; gap: 6px 12px; margin-top: 12px; font-size: var(--t-note); letter-spacing: .12em; }
.exp-looks button { padding: 3px 0; color: var(--faint); border-bottom: 1px solid transparent; transition: color .2s, border-color .2s; }
.exp-looks button:hover { color: var(--text); }
.exp-looks button.exp-cur { color: var(--strong); border-color: var(--gold); }
.exp-file-head { padding-bottom: 14px; margin-bottom: 16px; border-bottom: 1px solid var(--hair); }
.exp-file h2 { margin: 6px 0 8px; font-size: var(--t-title); font-weight: 400; letter-spacing: .2em; color: var(--strong); line-height: 1.35; }
.exp-file .exp-post { font-size: var(--t-item); letter-spacing: .12em; color: var(--dim); }
.exp-file .exp-bio { margin: 0; font-size: var(--t-read); line-height: 1.85; color: var(--text); }
.exp-cast-meta { display: flex; flex-wrap: wrap; gap: 6px 32px; margin: 0 0 28px; font-size: var(--t-item); letter-spacing: .18em; }
.exp-cast-meta span { display: inline-flex; align-items: baseline; gap: 14px; }
.exp-cast-meta em { font-style: normal; font-size: var(--t-note); letter-spacing: .3em; color: var(--faint); }
.exp-cast-meta b { font-weight: 400; color: var(--strong); }
.exp-cast-meta b.exp-cst1 { color: var(--gold); }
.exp-cast-meta b.exp-cst2 { color: var(--grave); }
.exp-cast-meta b.exp-cst3 { color: var(--faint); }
.exp-file .exp-cap { margin-bottom: 14px; }
.exp-file-foot { margin-top: 28px; }
.exp-file-foot .exp-note { margin: 0; }
.exp-rel { display: flex; flex-direction: column; gap: 14px; }
.exp-rel-row { display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 0 14px; align-items: end; }
.exp-rel-row > span { font-size: var(--t-note); letter-spacing: .28em; color: var(--faint); white-space: nowrap; }
.exp-rel-row > p { position: relative; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 0; font-size: var(--t-item); line-height: 1.6; letter-spacing: .08em; }
.exp-rel-row > p::before { content: ''; position: absolute; left: 12.5%; top: 3px; width: calc((var(--n) - 1) * 25%); height: 1px; background: var(--line); }
.exp-rel-row i { position: relative; display: flex; flex-direction: column; align-items: center; gap: 7px; font-style: normal; white-space: nowrap; color: var(--faint); }
.exp-rel-row i::before { content: ''; width: 7px; height: 7px; background: var(--solid); border: 1px solid var(--faint); box-sizing: border-box; border-radius: 50%; }
.exp-rel-row i.exp-past { color: var(--dim); }
.exp-rel-row i.exp-past::before { border-color: var(--gold); }
.exp-rel-row i.exp-cur { color: var(--strong); }
.exp-rel-row i.exp-cur::before { background: var(--gold); border-color: var(--gold); }
.exp-rel-row i.exp-bad { color: var(--grave); }
.exp-rel-row i.exp-bad::before { background: var(--grave); border-color: var(--grave); }

.exp-pg.exp-pg-help { display: flex; flex-direction: column; height: 100%; padding: 28px 0 24px; }
.exp-pg-help > * { flex: none; }
.exp-pg-help .exp-book-wrap { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
.exp-pg-help .exp-book { flex: 1; min-height: 0; overflow-y: auto; }
.exp-book-more { position: absolute; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 7px; height: 92px; padding-bottom: 10px; font-size: var(--t-note); letter-spacing: .4em; text-indent: .4em; color: var(--gold); opacity: 0; pointer-events: none; transition: opacity .3s, color .2s; }
.exp-book-wrap.exp-has-more .exp-book { -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 104px), transparent calc(100% - 44px)); mask-image: linear-gradient(to bottom, #000 calc(100% - 104px), transparent calc(100% - 44px)); }
.exp-book-more::after { content: ''; width: 9px; height: 9px; border-right: 1px solid currentColor; border-bottom: 1px solid currentColor; transform: rotate(45deg); animation: exp-nudge 1.6s ease-in-out infinite; }
.exp-book-more:hover { color: var(--gold-hi); }
.exp-book-wrap.exp-has-more .exp-book-more { opacity: 1; pointer-events: auto; }
@keyframes exp-nudge { 0%, 100% { transform: translateY(-3px) rotate(45deg); } 50% { transform: translateY(2px) rotate(45deg); } }
.exp-book-in { max-width: 660px; margin: 0 auto; padding-bottom: 28px; }
.exp-book-top { position: relative; z-index: 3; display: flex; align-items: center; justify-content: space-between; max-width: 660px; width: 100%; margin: 0 auto; padding-bottom: 12px; border-bottom: 1px solid var(--hair); }
.exp-book-jump { position: relative; }
.exp-book-no { display: flex; align-items: center; gap: 12px; padding: 3px 2px 4px 0; font-size: var(--t-note); letter-spacing: .22em; font-variant-numeric: tabular-nums; color: var(--text); border-bottom: 1px solid var(--line); transition: color .2s, border-color .2s; }
.exp-book-no .exp-chev { width: 7px; height: 7px; margin: 0; transition: transform .2s; }
.exp-book-no:hover, .exp-book-no.exp-open { color: var(--gold-hi); border-color: var(--gold); }
.exp-book-no.exp-open .exp-chev { transform: rotate(225deg) translate(-2px, -2px); }
.exp-book-menu { position: absolute; right: 0; top: calc(100% + 10px); min-width: 264px; max-height: min(72vh, 520px); overflow-y: auto; padding: 8px 0; background: var(--solid); border: 1px solid var(--line); box-shadow: 0 16px 44px rgba(0, 0, 0, .4); animation: exp-fade .2s both; }
.exp-book-menu button { display: grid; grid-template-columns: 2em minmax(0, 1fr) auto; gap: 0 12px; align-items: baseline; width: 100%; padding: 8px 20px; text-align: left; white-space: nowrap; color: var(--text); transition: color .2s, background .2s; }
.exp-book-menu i { font-style: normal; font-size: var(--t-cap); letter-spacing: .1em; font-variant-numeric: tabular-nums; color: var(--faint); }
.exp-book-menu b { font-size: var(--t-item); font-weight: 400; letter-spacing: .18em; }
.exp-book-menu em { font-style: normal; font-size: var(--t-note); letter-spacing: .22em; color: var(--faint); }
.exp-book-menu button:hover { color: var(--gold-hi); background: var(--pane); }
.exp-book-menu button.exp-cur b { color: var(--gold); }
.exp-book h3 { margin: 20px 0 12px; font-size: var(--t-title); font-weight: 400; letter-spacing: .34em; color: var(--strong); }
.exp-book p { margin: 0 0 10px; font-size: var(--t-read); line-height: 1.92; }
.exp-book p.exp-book-lead { margin-bottom: 20px; font-size: var(--t-read); color: var(--strong); }
.exp-book-sec { padding: 14px 0 4px; border-top: 1px solid var(--hair); }
.exp-book-sec h4, .exp-book-map h4 { margin: 0 0 10px; font-size: var(--t-note); font-weight: 400; letter-spacing: .34em; color: var(--gold); }
.exp-book-list { margin: 0 0 10px; padding: 0 0 0 1.2em; font-size: var(--t-read); line-height: 1.9; color: var(--text); }
.exp-book-list li { margin-bottom: 7px; }
.exp-book-list li:last-child { margin-bottom: 0; }
.exp-book-list li::marker { color: var(--gold); }
.exp-book-list b { margin-right: .8em; font-weight: 400; letter-spacing: .12em; color: var(--strong); }
.exp-book-map { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--hair); }
.exp-book-row { display: grid; grid-template-columns: 4.5em minmax(0, 1fr); gap: 0 14px; padding: 8px 0; font-size: var(--t-item); line-height: 1.85; }
.exp-book-row > i { font-style: normal; font-size: var(--t-note); letter-spacing: .28em; color: var(--dim); padding-top: 2px; }
.exp-book-map .exp-book-row > div { display: flex; flex-wrap: wrap; gap: 4px 24px; }
.exp-book-map button { font-size: var(--t-item); letter-spacing: .26em; color: var(--text); border-bottom: 1px solid var(--line); transition: color .2s, border-color .2s; }
.exp-book-map button:hover { color: var(--gold-hi); border-color: var(--gold); }
.exp-book-hint { margin: 12px 0 0; font-size: var(--t-note); letter-spacing: .1em; color: var(--faint); }
.exp-book-at { display: grid; grid-template-columns: 5.4em minmax(0, 1fr); gap: 0 14px; align-items: baseline; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--hair); font-size: var(--t-item); line-height: 1.85; color: var(--dim); }
.exp-book-at > i { font-style: normal; font-size: var(--t-note); letter-spacing: .26em; color: var(--gold); }
.exp-book-foot { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 0 12px; max-width: 660px; width: 100%; margin: 22px auto 0; }
.exp-book-foot > :last-child { justify-self: end; }
.exp-book-foot > :first-child { justify-self: start; }
.exp-book-foot .exp-do { white-space: nowrap; }
.exp-book-foot .exp-do span { margin-left: .8em; font-size: var(--t-note); letter-spacing: .2em; color: var(--dim); }
.exp-book-dots { display: flex; }
.exp-book-dots button { width: 14px; height: 24px; display: grid; place-items: center; }
.exp-book-dots button::before { content: ''; width: 4px; height: 4px; border-radius: 50%; background: var(--faint); opacity: .6; transition: background .2s, opacity .2s, transform .2s; }
.exp-book-dots button:hover::before { background: var(--gold-hi); opacity: 1; }
.exp-book-dots button.exp-cur::before { background: var(--gold); opacity: 1; transform: scale(1.5); }

.exp-cn-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; align-content: start; gap: 0 14px; padding: var(--rp, 12px) 0; border-bottom: 1px solid var(--hair); }
.exp-cn-row > b { font-size: var(--t-item); font-weight: 400; letter-spacing: .14em; line-height: 1.6; color: var(--strong); }
.exp-cn-row > p { grid-column: 1 / -1; margin: 3px 0 0; font-size: var(--t-note); letter-spacing: .06em; line-height: 1.6; color: var(--dim); }
.exp-cn-row > .exp-do { padding: 0 0 2px; font-size: var(--t-note); letter-spacing: .24em; text-indent: .24em; line-height: 1.5; white-space: nowrap; }
.exp-cn-tail { margin: 14px 0 0; line-height: 1.8; }
.exp-cn-on { font-size: var(--t-note); letter-spacing: .24em; color: var(--gold); }
.exp-council { display: flex; flex-direction: column; gap: clamp(18px, 3.4cqh, 34px); }
.exp-council .exp-cap { margin-bottom: 0; }
.exp-council .exp-cap b { letter-spacing: .28em; white-space: nowrap; font-variant-numeric: tabular-nums; }
.exp-debate { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0 52px; }
.exp-council-low { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2.1fr); gap: 0 52px; }
.exp-council-low > section > .exp-cn-row:last-child { border-bottom: 0; }
.exp-decrees { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0 34px; }
.exp-mo { min-width: 0; padding: var(--mp, 18px) 0 0; }
.exp-mo-head { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; }
.exp-mo-head b { font-size: var(--t-sub); font-weight: 400; letter-spacing: .2em; line-height: 1.5; color: var(--strong); }
.exp-mo-head span { flex: none; font-size: var(--t-note); letter-spacing: .16em; color: var(--dim); }
.exp-mo > p { margin: 4px 0 0; font-size: var(--t-item); letter-spacing: .06em; line-height: 1.7; color: var(--dim); }
.exp-mo-seats { margin-top: var(--sm, 12px); }
.exp-mo-seat { display: grid; grid-template-columns: 4.6em 2.6em minmax(0, 1fr); align-items: baseline; gap: 12px; width: 100%; padding: var(--sp, 5px) 0; text-align: left; transition: padding .25s var(--ease); }
.exp-mo-seat b { font-size: var(--t-item); font-weight: 400; letter-spacing: .08em; line-height: 1.6; color: var(--strong); white-space: nowrap; }
.exp-mo-seat em { font-style: normal; font-size: var(--t-note); letter-spacing: .16em; color: var(--dim); white-space: nowrap; }
.exp-mo-seat span { font-size: var(--t-note); letter-spacing: .04em; line-height: 1.6; color: var(--dim); }
.exp-mo-seat.exp-at0 em { color: var(--grave); }
.exp-mo-seat.exp-at2 em { color: var(--gold); }
button.exp-mo-seat:hover { padding-left: 8px; }
button.exp-mo-seat:hover b { color: var(--gold-hi); }
.exp-mo-seat.exp-is-off :is(b, em, span) { color: var(--faint); }
.exp-mo-foot { display: flex; align-items: baseline; gap: 24px; margin-top: var(--sm, 12px); }
.exp-mo-foot > span { flex: 1; min-width: 0; font-size: var(--t-note); letter-spacing: .1em; color: var(--text); font-variant-numeric: tabular-nums; }
.exp-mo-foot .exp-do { padding: 0 0 3px; line-height: 1.5; }
.exp-mo-idle .exp-mo-head b { color: var(--dim); }
.exp-mo-new > .exp-do { margin-top: 12px; padding: 0 0 4px; line-height: 1.5; }

.exp-nav button b[data-n]::after { content: attr(data-n); margin-left: -.2em; font-size: var(--t-cap); letter-spacing: 0; color: var(--gold); vertical-align: .5em; }

.exp-site-note { margin: 8px 0 0; line-height: 1.7; }

@container exp-page (max-width: 619px) {
:is(.exp-cast-in, .exp-hold-lists, .exp-stat-layout, .exp-debate, .exp-council-low) { grid-template-columns: minmax(0, 1fr); gap: 28px; }
.exp-figure { max-width: 320px; }
.exp-council { gap: 48px; }
.exp-debate { gap: 12px; }
.exp-decrees, .exp-mood { grid-template-columns: minmax(0, 1fr); }
.exp-ward-card { gap: 18px; }
.exp-ward-card > .exp-art { width: 112px; }
}

@container exp-page (min-width: 620px) and (min-height: 500px) {
.exp-pg { display: flex; flex-direction: column; height: 100%; padding: 28px 0 24px; }
.exp-pg > * { flex: none; }

.exp-berth { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); grid-template-rows: minmax(0, 1fr); gap: 0 44px; }
.exp-berth-left { min-height: 0; }
.exp-decks { flex: 0 1 auto; min-height: 0; overflow-y: auto; --pad: clamp(10px, calc(11cqh - 62px), 32px); --lh: clamp(25px, calc(3.4cqh + 5px), 34px); }
.exp-room-view { min-height: 0; margin: 0; container-type: size; }
.exp-room-in { width: min(100%, calc((100cqh - 286px * var(--k)) * 4 / 3)); max-height: 100cqh; overflow-y: auto; }

:is(.exp-pg-stores, .exp-pg-council) { padding-bottom: 34px; }
.exp-pg-cast { padding-bottom: clamp(40px, 8cqh, 72px); }
.exp-council { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-rows: repeat(2, minmax(min-content, 1fr)); }
.exp-hold { flex: 1; min-height: 0; overflow-y: auto; }
.exp-hold-lists .exp-cap { margin-bottom: clamp(18px, 3.6cqh, 30px); }
.exp-hold-items { gap: clamp(20px, calc(25cqh - 106px), 124px); }
.exp-hi-top { margin-bottom: 12px; }
.exp-hi-top > span { font-size: var(--t-read); }
.exp-hi-top > b { font-size: var(--t-name); }
.exp-stat-layout { flex: 1; min-height: 0; grid-template-rows: minmax(0, 1fr); }
.exp-stat-left { min-height: 0; }
.exp-flow-all { flex: 1; min-height: 0; justify-content: space-between; overflow-y: auto; }
.exp-stat-right { min-height: 0; display: grid; grid-template-rows: auto minmax(0, 1fr); gap: clamp(20px, 4cqh, 34px); }
.exp-sq { min-height: 0; }
.exp-runway { min-height: 0; overflow-y: auto; }
.exp-od-view { grid-column: 2; grid-row: 1; display: flex; flex-direction: column; min-height: 0; }
.exp-od-view > * { flex: none; }
.exp-od-view .exp-figs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; padding-top: 8px; margin-bottom: clamp(20px, 3.6cqh, 32px); }
.exp-od-view .exp-fig b { font-size: var(--t-num); }
.exp-od-view .exp-fig em { display: flex; justify-content: center; white-space: nowrap; letter-spacing: .12em; }
.exp-od-view .exp-burn { flex: 1; min-height: 0; display: flex; flex-direction: column; margin: 0; }
.exp-od-view .exp-burn-plot { flex: 1; min-height: 96px; height: auto; }
.exp-sq-chart .exp-hist { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.exp-hist > * { flex: none; }
.exp-hist-plot { flex: 1; min-height: 70px; height: auto; }

.exp-orders { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: minmax(0, auto) auto; align-content: start; gap: 0 48px; }
.exp-od-dials { grid-column: 1; grid-row: 1; min-height: 0; margin: 0; overflow-y: auto; }
.exp-orders > .exp-sign { grid-column: 1; grid-row: 2; min-height: 36px; margin: 18px 0 0; }
.exp-dial { padding: clamp(6px, calc(8cqh - 46px), 34px) 0 clamp(7px, calc(8cqh - 45px), 36px); }
.exp-dial-head { margin-bottom: clamp(7px, calc(3cqh - 11px), 22px); }

.exp-mind { flex: 1; min-height: 0; grid-template-columns: minmax(0, .82fr) minmax(0, 1.18fr); grid-template-rows: minmax(0, 1fr); gap: 0 52px; }
.exp-mind-list, .exp-mind-view { min-height: 0; overflow-y: auto; }
.exp-crew-fetes { padding-bottom: 46px; }
.exp-life-top { margin-bottom: 22px; }
.exp-fetes { flex: 1; min-height: 0; container-type: size; }
.exp-fetes-in { --g: 24px; --cw: calc((100cqw - var(--g) * 2) / 3); --th: calc(var(--tx, 124px) * var(--k)); --ch: max(calc(var(--th) + var(--am, 84px)), min(calc((100cqh - var(--g)) / 2), calc(var(--cw) * 1.4))); height: 100%; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-rows: var(--ch); gap: var(--g); align-content: start; overflow-y: auto; }
.exp-card .exp-art { flex: 1; min-height: 0; aspect-ratio: auto !important; }
.exp-card-txt { flex: none; height: var(--th); }

.exp-cast { flex: 1; min-height: 0; container-type: size; }
.exp-cast-in { --pw: min(max(36cqw, min(46cqw, 100cqw - 452px)), calc((100cqh - 44px * var(--k)) * 2 / 3), 480px); max-height: 100%; grid-template-columns: var(--pw) minmax(0, 1fr); grid-template-rows: minmax(0, auto); gap: 0 52px; align-items: stretch; }
.exp-figure { align-self: start; }
.exp-file { display: flex; flex-direction: column; min-height: 0; overflow-y: auto; }
.exp-file > * { flex: none; }
}

@container exp-page (min-width: 620px) and (min-height: 500px) and (max-height: 840px) {
.exp-council { --rp: 9px; --mp: 14px; --sp: 4px; --sm: 9px; gap: 20px; }
}
@container exp-page (min-width: 620px) and (min-height: 500px) and (max-height: 790px) {
.exp-council { --rp: 7px; --mp: 10px; --sp: 2px; --sm: 6px; gap: 16px; }
.exp-cn-row > p { margin-top: 0; font-size: var(--t-note); letter-spacing: .02em; line-height: 1.5; }
.exp-mo-head b { font-size: var(--t-read); }
.exp-mo > p { margin-top: 0; font-size: var(--t-note); letter-spacing: .02em; line-height: 1.55; }
.exp-ward-bar { margin-bottom: 14px; }
.exp-mind-view { line-height: 1.5; }
.exp-mind-list { line-height: 1.6; }
.exp-file .exp-bio { font-size: var(--t-read); line-height: 1.7; }
.exp-file-foot { margin-top: 22px; }
.exp-file .exp-cast-meta { margin-bottom: 22px; }
.exp-mind-head h3 { margin: 0; font-size: var(--t-sub); }
.exp-ward-card { gap: 20px; padding-bottom: 12px; }
.exp-ward-card > .exp-art { width: 136px; }
.exp-ward-sec { padding: 2px 0; }
.exp-mind-view .exp-ward-note { padding: 8px 0; font-size: var(--t-item); line-height: 1.65; }
.exp-ward .exp-mind-acts { margin-top: 4px; }
.exp-mind-act { padding: 5px 0; }
.exp-mood { margin-bottom: 14px; }
}
@container exp-page (min-width: 620px) and (min-height: 500px) and (max-height: 700px) {
.exp-mood, .exp-ward-bar { margin-bottom: 8px; }
.exp-fetes-in { --am: 78px; }
.exp-room-txt p { font-size: var(--t-item); line-height: 1.7; }
.exp-dial { padding: 5px 0; }
.exp-dial-head { margin-bottom: 4px; line-height: 1.5; }
.exp-dial-track em { line-height: 1.45; }
.exp-flow-all .exp-row { padding: 2px 0; line-height: 1.5; }
.exp-council { --rp: 4px; --mp: 6px; --sp: 1px; --sm: 3px; gap: 10px; }
.exp-council .exp-cn-row > b { font-size: var(--t-item); letter-spacing: .04em; }
}

@container exp-page (min-width: 620px) and (max-width: 799px) and (min-height: 500px) {
.exp-berth { gap: 0 30px; }
.exp-decks { --ls: .08em; }
.exp-ship-pick .exp-eyebrow { display: none; }
.exp-deck { grid-template-columns: 84px minmax(0, 1fr); column-gap: 14px; }
.exp-deck-name i { letter-spacing: 0; word-spacing: .2em; }
.exp-deck p { gap: 0 10px; }
.exp-deck button { font-size: var(--t-item); }
.exp-life-top .exp-note i { display: none; }
.exp-debate, .exp-council-low { gap: 0 30px; }
.exp-decrees { gap: 0 22px; }
.exp-mo-seat { grid-template-columns: 4.3em 2.2em minmax(0, 1fr); gap: 8px; }
.exp-mo-seat b { font-size: var(--t-item); letter-spacing: .02em; }
.exp-mo-seat :is(em, span) { font-size: var(--t-note); letter-spacing: 0; }
.exp-mind { gap: 0 34px; }
.exp-ward-card { gap: 18px; }
.exp-ward-card > .exp-art { width: 136px; }
.exp-mind-act { grid-template-columns: 5.6em minmax(0, 1fr) auto; gap: 0 10px; }
.exp-mind-act b { font-size: var(--t-item); letter-spacing: .1em; }
.exp-mind-act > span { font-size: var(--t-note); letter-spacing: .04em; }
.exp-mind-act > .exp-note { letter-spacing: .06em; }
.exp-fetes-in { --g: 18px; --tx: 150px; }
.exp-card-txt { padding: 13px 14px 14px; }
.exp-card h3 { font-size: var(--t-item); letter-spacing: .1em; }
.exp-card .exp-bill { font-size: var(--t-note); letter-spacing: .04em; }
.exp-card-row { gap: 0 10px; }
.exp-card-row > .exp-note { font-size: var(--t-note); letter-spacing: .06em; }
.exp-own { column-gap: 14px; }
.exp-own .exp-do { font-size: var(--t-note); letter-spacing: .1em; }
.exp-hold-lists .exp-cap .exp-eyebrow { display: none; }
.exp-hold-lists { gap: 20px 28px; }
.exp-stat-layout { grid-template-columns: minmax(190px, .78fr) minmax(0, 1.22fr); gap: 22px 32px; }
.exp-orders { gap: 0 32px; }
.exp-od-view .exp-fig b { font-size: var(--t-title); }
.exp-od-view .exp-fig span { font-size: var(--t-note); letter-spacing: .2em; text-indent: .2em; }
.exp-cast-tabs { gap: 10px 22px; }
.exp-cast-tabs button { font-size: var(--t-read); letter-spacing: .24em; text-indent: .24em; }
.exp-cast-in { gap: 0 34px; }
.exp-looks { font-size: var(--t-cap); letter-spacing: .04em; white-space: nowrap; gap: 4px 6px; }
}
.exp-gate { position: absolute; inset: 0; z-index: 30; display: none; overflow-y: auto; background: var(--grain), var(--bg); }
.exp-gate.exp-show { display: flex; animation: exp-fade .9s both; }
.exp-gate-in { --ah: clamp(170px, calc(100dvh - 350px), 360px); width: 100%; max-width: calc(var(--ah) * 3 + 78px + 68px); margin: auto; padding: 30px 34px; text-align: center; }
.exp-gate .exp-head { margin-bottom: 44px; animation: exp-rise 1.05s var(--ease) both; }
.exp-gate-acts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 26px; }
.exp-actcard { text-align: left; transition: opacity .3s, transform .5s var(--ease); animation: exp-rise 1.05s var(--ease) backwards; animation-delay: calc(.2s + var(--i) * .09s); }
.exp-gate-acts:hover .exp-actcard:not(:hover), .exp-gate-acts:focus-within .exp-actcard:not(:focus-visible):not(:hover) { opacity: .72; }
.exp-actcard:hover, .exp-actcard:focus-visible, .exp-actcard.exp-cur { transform: translateY(-6px); }
.exp-actcard .exp-art { transition: outline-color .3s; outline: 1px solid transparent; outline-offset: 5px; }
.exp-actcard:hover .exp-art, .exp-actcard:focus-visible .exp-art, .exp-actcard.exp-cur .exp-art { outline-color: var(--line); }
.exp-gate.exp-going .exp-actcard { pointer-events: none; }
.exp-gate.exp-going .exp-actcard:not(.exp-cur) { opacity: .35; transform: none; }
.exp-actcard .exp-eyebrow { margin-top: 16px; }
.exp-actcard b { display: block; margin: 3px 0 5px; font-size: var(--t-name); font-weight: 400; letter-spacing: .3em; color: var(--strong); }
.exp-actcard span { display: block; font-size: var(--t-note); letter-spacing: .12em; line-height: 1.7; color: var(--dim); }
.exp-curtain { position: absolute; inset: 0; z-index: 40; display: flex; flex-direction: column; align-items: center; justify-content: center; background: var(--grain), var(--solid); text-align: center; }
.exp-curtain > * { animation: exp-rise 1.1s var(--ease) both; }
.exp-curtain .exp-title { font-size: var(--t-show); }
.exp-curtain > * + * { margin-top: 22px; animation-delay: .25s; }
.exp-moment { animation: exp-fade 1s ease both; }
.exp-moment > * { position: relative; animation-delay: .4s; }
.exp-moment > * + * { margin-top: 16px; animation-delay: .6s; }
.exp-moment .exp-sub { animation-delay: .8s; }
.exp-moment > .exp-moment-art { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; object-fit: cover; animation: none; }
.exp-curtain:not(.exp-on), .exp-curtain:not(.exp-on) > * { visibility: hidden; animation: none !important; }
.exp-moment.exp-has { justify-content: flex-end; padding-bottom: 8.5vh; background: #07080a; }
.exp-moment.exp-has::before { content: ''; position: absolute; inset: 0; z-index: 1; background: linear-gradient(to top, rgba(4, 5, 8, .84), rgba(4, 5, 8, .5) 22%, rgba(4, 5, 8, .12) 44%, transparent 60%); }
.exp-moment.exp-has > :not(.exp-moment-art) { z-index: 2; }
.exp-moment.exp-has .exp-title { color: #f2eee4; }
.exp-moment.exp-has .exp-eyebrow { color: #dcc48c; }
.exp-moment.exp-has .exp-sub { color: #c9c5bb; }
.exp-moment.exp-cinema { --bar: clamp(7dvh, calc((100dvh - 100vw / 2.39) / 2), 11dvh); overflow: hidden; padding-bottom: calc(var(--bar) + 3.5dvh); background: #000; animation-duration: .4s; }
.exp-moment.exp-cinema::before { background: linear-gradient(to top, rgba(4, 5, 8, .8) var(--bar), rgba(4, 5, 8, .46) calc(var(--bar) + 16%), rgba(4, 5, 8, .12) calc(var(--bar) + 34%), transparent calc(var(--bar) + 48%)); }
.exp-moment.exp-cinema > .exp-moment-art { animation: exp-fade .8s ease .4s both, exp-push 7s cubic-bezier(.3, .1, .5, 1) .4s both; }
.exp-moment.exp-cinema > .exp-bar { position: absolute; left: 0; right: 0; height: var(--bar); margin: 0; background: #000; animation: exp-bar-in 1.6s cubic-bezier(.6, 0, .2, 1) .9s both; }
.exp-moment.exp-cinema > .exp-bar-top { --away: -101%; top: 0; }
.exp-moment.exp-cinema > .exp-bar-low { --away: 101%; bottom: 0; }
.exp-moment.exp-cinema.exp-dark::after { content: ''; position: absolute; inset: 0; z-index: 3; background: #000; animation: exp-fade .425s ease both; }
.exp-moment.exp-cinema > .exp-eyebrow { margin-top: 0; animation-delay: 2s; }
.exp-moment.exp-cinema > .exp-title { animation-delay: 2.2s; }
.exp-lb { position: absolute; inset: 0; z-index: 35; display: flex; align-items: center; justify-content: center; padding: 4vh 4vw; background: var(--veil); cursor: zoom-out; animation: exp-fade .32s both; }
.exp-lb .exp-art { width: min(100%, calc((100dvh - 8vh) * 2 / 3)); }
.exp-lb .exp-art.exp-gone { opacity: 1; }
.exp-lb.exp-wide .exp-art { width: auto; height: auto; max-width: 100%; max-height: 100%; aspect-ratio: 16 / 9; }
.exp-lb.exp-sq .exp-art { width: min(100%, calc(100dvh - 8vh), 760px); }

${R2}[data-narrow] .exp-page, ${R2}[data-narrow] .exp-page:not(.exp-story) { padding-left: 20px; padding-right: 20px; }
${R2}[data-narrow] #exp-jump { right: 20px; }
${R2}[data-narrow] .exp-ftools { opacity: .7; }
${R2}[data-narrow] .exp-turn + .exp-turn { margin-top: 68px; }
${R2}[data-narrow] .exp-th-body { padding: 0; }
${R2}[data-narrow] .exp-title { font-size: var(--t-title); }
${R2}[data-narrow] .exp-pg { padding-top: 30px; }
${R2}[data-narrow] .exp-ship-top:has(.exp-cast-tabs) { flex-wrap: nowrap; }
${R2}[data-narrow] .exp-cast-tabs { flex-wrap: nowrap; justify-content: flex-start; gap: 26px; margin: 0 -20px; padding: 0 20px; overflow-x: auto; scroll-behavior: smooth; scrollbar-width: none; overscroll-behavior-x: contain; }
${R2}[data-narrow] .exp-cast-tabs::-webkit-scrollbar { display: none; }
${R2}[data-narrow] .exp-cast-tabs button { flex: none; font-size: var(--t-read); letter-spacing: .24em; text-indent: .24em; }
${R2}[data-narrow] .exp-map-head { display: block; padding: 16px 60px 30px 20px; }
${R2}[data-narrow] .exp-map-foot { flex-wrap: wrap; padding: 9px 20px 8px; }
${R2}[data-narrow] .exp-map-zoom { right: 0; top: 0; }
${R2}[data-narrow] .exp-map-zoom button { width: 42px; height: 42px; }
${R2}[data-narrow] .exp-gate-in { max-width: 460px; padding: 26px 22px; }
${R2}[data-narrow] .exp-gate .exp-head { margin-bottom: 30px; }
${R2}[data-narrow] .exp-gate-acts { grid-template-columns: max-content; justify-content: center; gap: 16px; }
${R2}[data-narrow] .exp-actcard { display: grid; grid-template-columns: 78px max-content; gap: 24px; align-items: center; }
${R2}[data-narrow] :is(.exp-actcard:hover, .exp-actcard:focus-visible, .exp-actcard.exp-cur) { transform: translateX(6px); }
${R2}[data-narrow] .exp-actcard .exp-eyebrow { margin-top: 0; }
${R2}[data-narrow] .exp-actcard .exp-ph-tag, ${R2}[data-narrow] .exp-actcard .exp-ph-dim { display: none; }
${R2}[data-narrow] .exp-book-foot { gap: 0 8px; }
${R2}[data-narrow] .exp-book-dots button { width: 9px; }
${R2}[data-narrow] .exp-opt { grid-template-columns: 32px 1fr; }
${R2}[data-narrow] #exp-writing { gap: 14px; }
`;
  var SOLID = ":is(.exp-side, .exp-aside, .exp-site, .exp-gate, .exp-book-menu)";
  var CUES = `
${R2} { animation: exp-fade .5s ease backwards; }
${R2} :where(${SCROLLERS}) { --at: calc(100% + 14px); background-repeat: no-repeat; background-origin: border-box; background-size: 13px 8px; background-position: 50% var(--at); transition: background-position .25s var(--ease); }
${R2} [data-cue] { border-bottom: 24px solid transparent; background-image: var(--cue); }
${R2} [data-cue][data-cue="more"] { --at: calc(100% - 7px); }
${R2} [data-cue][data-probe] { border-bottom-width: 0; }
${R2} [data-cue="more"]:not(${SOLID}) { -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 56px), transparent calc(100% - 24px), #000 calc(100% - 24px)); mask-image: linear-gradient(to bottom, #000 calc(100% - 56px), transparent calc(100% - 24px), #000 calc(100% - 24px)); }
${R2} .exp-book-menu[data-cue] { background-image: var(--cue), linear-gradient(var(--line), var(--line)); background-size: 13px 8px, 100% 1px; background-position: 50% var(--at), 0 100%; }
${R2} .exp-gate { background-repeat: no-repeat, repeat, no-repeat; background-size: 13px 8px, auto, auto; background-position: 50% var(--at), 0 0, 0 0; background-image: linear-gradient(transparent, transparent), var(--grain), var(--bg); }
${R2} .exp-gate[data-cue] { background-image: var(--cue), var(--grain), var(--bg); }
${R2}[data-theme="ivory"] .exp-side { background-repeat: no-repeat, repeat, no-repeat; background-size: 13px 8px, auto, auto; background-position: 50% var(--at), 0 0, 0 0; background-image: linear-gradient(transparent, transparent), var(--side-bg); }
${R2}[data-theme="ivory"] .exp-side[data-cue] { background-image: var(--cue), var(--side-bg); }
`;
  var CARD_CSS = THEME + BASE + FRAME2 + STORY2 + PAGES + CUES;

  // src/gate.js
  var isPanelText = (text) => String(text || "").trimStart().startsWith(PANEL_TAG);
  function gateNeeded() {
    if (safeLastMessageId() !== 0) return false;
    const m0 = readFloor(0);
    return !!m0 && isPanelText(m0.message);
  }
  function gateSkipped() {
    const m0 = safeLastMessageId() > 0 ? readFloor(0) : null;
    return !!m0 && isPanelText(m0.message);
  }
  function actSwipes() {
    const info = readOpenings();
    return info ? info.swipes.map((text, n) => ({ text, n })).filter((x) => !isPanelText(x.text)).map((x) => x.n) : [];
  }
  var picked = -1;
  function gateHtml() {
    return '<div class="exp-gate-in"><div class="exp-head"><div class="exp-eyebrow">The Embarkation</div><div class="exp-title">启程之幕</div><div class="exp-sub">选择你登船的那一天</div></div><div class="exp-gate-acts">' + ACTS.map((a, i) => '<button class="exp-actcard" style="--i:' + i + '" data-act="' + i + '">' + art("act/" + a.title, "3 / 4", a.title) + '<div><div class="exp-eyebrow">Act ' + a.no + "</div><b>" + a.title + "</b><span>" + a.when + "</span></div></button>").join("") + "</div></div>";
  }
  function showGate() {
    const gate = $id("exp-gate");
    if (!gate) return;
    if (!gateNeeded()) {
      gate.classList.remove("exp-show", "exp-going");
      gate.innerHTML = "";
      picked = -1;
      return;
    }
    if (!gate.classList.contains("exp-show")) {
      gate.innerHTML = gateHtml();
      gate.classList.add("exp-show");
    }
  }
  async function embark(i) {
    const n = actSwipes()[i];
    if (n == null || picked >= 0) return;
    picked = i;
    const gate = $id("exp-gate"), act = ACTS[i];
    gate.classList.add("exp-going");
    gate.querySelectorAll("[data-act]").forEach((el) => el.classList.toggle("exp-cur", +el.dataset.act === i));
    await curtain([["eyebrow", "Act " + act.no], ["title", act.title]], 4e3, artUrl("act/" + act.title) || null, {
      cinema: true,
      backstage: async () => {
        try {
          await switchOpening2(n);
        } finally {
          if (gateNeeded()) {
            picked = -1;
            gate.classList.remove("exp-going");
            gate.querySelectorAll(".exp-cur").forEach((el) => el.classList.remove("exp-cur"));
          }
        }
        showGate();
        renderStoryLog();
      }
    });
  }
  function mountGate(root4) {
    root4.insertAdjacentHTML("beforeend", '<div class="exp-gate" id="exp-gate"></div>');
    $id("exp-gate").addEventListener("click", (e) => {
      const card2 = e.target.closest("[data-act]");
      if (card2) embark(+card2.dataset.act);
    });
  }
  var SHOT_WAIT_MS = 4e3;
  var DECODE_WAIT_MS = 300;
  var BACKSTAGE_MS = 1750;
  var SETTLE_MS = 250;
  var LIFT_MS = 1100;
  var DARK_MS = 575;
  var REVEAL_MS = 550;
  var pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  function shotReady(img) {
    if (!img || !img.decode) return null;
    const loaded = img.complete ? Promise.resolve() : new Promise((ok) => img.addEventListener("load", ok, { once: true }));
    return Promise.race([img.decode().catch(() => {
    }), loaded.then(() => pause(DECODE_WAIT_MS)), pause(SHOT_WAIT_MS)]);
  }
  function curtain(rows, hold2, shot, { skippable, backstage, cinema } = {}) {
    const root4 = shellRoot();
    root4.querySelectorAll(".exp-curtain").forEach((el2) => el2.remove());
    const el = doc.createElement("div");
    el.className = "exp-curtain" + (shot == null ? "" : " exp-moment" + (shot ? " exp-has" + (cinema ? " exp-cinema" : "") : ""));
    el.innerHTML = (shot ? '<img class="exp-moment-art" src="' + shot + '" alt="">' + (cinema ? '<div class="exp-bar exp-bar-top"></div><div class="exp-bar exp-bar-low"></div>' : "") : "") + rows.map((r) => '<div class="exp-' + r[0] + '">' + r[1] + "</div>").join("");
    root4.appendChild(el);
    return new Promise((resolve, reject) => {
      const lift = async () => {
        if (el.matches(".exp-dark, .exp-out")) return;
        const cinematic = el.classList.contains("exp-cinema");
        if (cinematic) {
          el.classList.add("exp-dark");
          await pause(DARK_MS);
        }
        fadeOut(el, cinematic ? REVEAL_MS : LIFT_MS).then(resolve);
      };
      if (skippable) el.addEventListener("click", lift);
      const raise = async () => {
        el.classList.add("exp-on");
        const held = pause(hold2);
        try {
          if (backstage) {
            await pause(BACKSTAGE_MS);
            await backstage();
            await pause(SETTLE_MS);
          }
          await held;
        } finally {
          lift();
        }
      };
      const ready = shotReady(el.querySelector("img"));
      (ready ? ready.then(raise) : raise()).catch(reject);
    });
  }
  var titleCurtain = () => curtain([["title", CARD_TITLE], ["eyebrow", "The Franklin Expedition"]], 1600, null, { skippable: true });

  // src/moments.js
  var HOLD_MS = 3e3;
  var KEEP = 60;
  var posts = (D) => Object.fromEntries(Object.entries(D.女主).map(([k2, o]) => [k2, o.所在]).concat(D.名单.map((o) => [o.名, o.所在])));
  function abandoned(now, was) {
    const a = posts(now), b = posts(was);
    return !Object.values(b).includes("南撤雪橇队") && Object.keys(a).some((k2) => a[k2] === "南撤雪橇队" && SHIPS.includes(b[k2]));
  }
  var seasonYear = (m, t) => m.once ? "" : m.key === "极夜" && t.m <= 2 ? t.y - 1 : t.y;
  var turned = (season) => (now, was) => now.时令 === season && was.时令 !== season;
  var reached = (sea) => (now, was) => now.海域 === sea && was.海域 !== sea;
  var CUES2 = [
    { key: "富兰克林逝世", once: true, hit: (now, was) => now.女主.富兰克林.状况 === "已故" && was.女主.富兰克林.状况 !== "已故" },
    { key: "弃船", once: true, hit: abandoned },
    { key: "贯通西北航道", once: true, hit: reached("西北航道") },
    { key: "抵达商站", once: true, hit: reached("哈德逊湾商站") },
    { key: "极夜", hit: turned("极夜") },
    { key: "极昼", hit: turned("极昼") }
  ];
  function firstTime(key) {
    let list = [];
    try {
      list = JSON.parse(getPref("moments", "[]"));
    } catch (e) {
      list = [];
    }
    if (!Array.isArray(list)) list = [];
    if (list.includes(key)) return false;
    setPref("moments", JSON.stringify(list.concat(key).slice(-KEEP)));
    return true;
  }
  async function playMoment(after, before) {
    const now = readStat(after), was = readStat(before);
    if (!now.t || !was.t) return;
    const fresh = CUES2.filter((m) => m.hit(now, was)).filter((m) => firstTime([chatKey(), m.key, seasonYear(m, now.t)].join("|")));
    const place2 = now.大地点 && now.大地点 !== now.海域 ? now.海域 + "　" + now.大地点 : now.海域;
    for (const m of fresh) await curtain([["eyebrow", MOMENTS[m.key]], ["title", m.key], ["sub", now.t.y + "年" + now.t.m + "月" + now.t.d + "日　" + escapeHtml(place2)]], HOLD_MS, artUrl("moment/" + m.key), { skippable: true });
  }

  // src/native.js
  var h3 = escapeHtml;
  var ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  var PAGE = "#chat .mes[data-exp-native]";
  var cls2 = (name, tail = "") => PAGE + " .mes_text .custom-" + name + tail + ", " + PAGE + " .mes_text ." + name + tail;
  var cssStr = (s) => "'" + String(s).replace(/[\\']/g, "\\$&") + "'";
  var sceneRules = () => Object.keys(EN).map((name) => {
    const url = artUrl("scene/" + name), k2 = "exp-s-" + name;
    return cls2(k2, "::before") + " { content: " + cssStr(EN[name]) + "; }" + (url ? "\n" + cls2(k2) + " { background: linear-gradient(to top, rgba(4, 5, 8, .88), rgba(4, 5, 8, .56) 22%, transparent 58%), url(" + cssStr(url) + ") center / cover no-repeat, var(--exn-ph); }\n" + cls2(k2, "::after") + " { content: none; }\n" + cls2(k2, "::before") + " { color: #dcc48c; }\n" + cls2(k2, " b") + " { color: #f2eee4; }" : "");
  }).join("\n");
  var variedRules = () => VARIED.flatMap((name) => [...ART.keys()].filter((key) => key.startsWith("scene/") && key !== "scene/" + name && new RegExp("^scene/(惊恐号)?" + name + "(-越冬)?$").test(key)).map((key) => {
    const at2 = "#chat .mes:has(.exp-nh-en[data-scenes~=" + cssStr(key) + "])", k2 = "exp-s-" + name;
    const on = (tail) => at2 + " .mes_text .custom-" + k2 + tail + ", " + at2 + " .mes_text ." + k2 + tail;
    return on("") + " { background-image: linear-gradient(to top, rgba(4, 5, 8, .88), rgba(4, 5, 8, .56) 22%, transparent 58%), url(" + cssStr(artUrl(key)) + "); }";
  })).join("\n");
  var nativeCss = () => `
#chat { --exn-bg: #0e0f12; --exn-hair: rgba(233, 228, 216, .09); --exn-text: #c2bfb8; --exn-strong: #ece7db; --exn-dim: #8b8882; --exn-faint: #75726c; --exn-gold: #c9a55c; --exn-gold-hi: #e6cd92; --exn-grave: #b3604f; --exn-ph: #15171c; }
#chat[data-exp-theme="ivory"] { --exn-bg: #e6e1d5; --exn-hair: rgba(30, 28, 22, .15); --exn-text: #2b303a; --exn-strong: #141923; --exn-dim: #5b616c; --exn-faint: #6c7077; --exn-gold: #805b1b; --exn-gold-hi: #5f400c; --exn-grave: #96392c; --exn-ph: #d9d3c5; }
#chat .mes .mes_text { font-family: ${SERIF}; }

${PAGE} .exp-native-head, ${PAGE} .mes_text, ${PAGE} .exp-native-foot { --pad: clamp(18px, 4.6vw, 46px); margin: 0; background: var(--exn-bg); color: var(--exn-text); font-family: ${SERIF}; text-shadow: none; }

${PAGE} .exp-native-head { padding: 2.1em var(--pad) .5em; }
.exp-nh-en { min-height: 1.6em; font-size: 12px; line-height: 1.6; font-family: ${SERIF_EN}; letter-spacing: .42em; text-transform: uppercase; color: var(--exn-gold); }
.exp-nh-day { margin-top: 6px; line-height: 1.3; color: var(--exn-strong); }
.exp-nh-day b { font-size: 28px; font-weight: 400; letter-spacing: .14em; }
.exp-nh-day span { margin-left: 14px; font-size: 14px; letter-spacing: .3em; color: var(--exn-dim); }
.exp-nh-sub { margin-top: 6px; font-size: 14px; letter-spacing: .34em; color: var(--exn-dim); }
.exp-nh-sub i { display: inline-block; width: 1em; }

/* 上移 1px 以避免交界落在半像素时露出酒馆底色 */
${PAGE} .mes_text { margin-top: -1px; padding: calc(.7em + 1px) var(--pad) 1.7em; font-size: 1.1em; line-height: 2; letter-spacing: .02em; }
${PAGE} .mes_text p { margin: 0; padding: .3em 0; text-indent: 2em; }
${PAGE} .mes_text q { color: var(--exn-gold); }
${PAGE} .mes_text hr { width: 64px; height: 1px; margin: 1.6em auto; border: 0; background: var(--exn-dim); opacity: .5; }
${cls2("exp-scene")} { position: relative; display: flex; flex-direction: column; justify-content: flex-end; aspect-ratio: 16 / 9; margin: 1.5em calc(-1 * var(--pad)); padding: 0 var(--pad) 14px; overflow: hidden; line-height: 1.5;
  background: linear-gradient(to top right, transparent calc(50% - .5px), var(--exn-hair) calc(50% - .5px), var(--exn-hair) calc(50% + .5px), transparent calc(50% + .5px)),
    linear-gradient(to bottom right, transparent calc(50% - .5px), var(--exn-hair) calc(50% - .5px), var(--exn-hair) calc(50% + .5px), transparent calc(50% + .5px)), var(--exn-ph); }
${cls2("exp-scene", "::before")} { content: ''; min-height: 1.6em; font-size: 12px; line-height: 1.6; font-family: ${SERIF_EN}; letter-spacing: .42em; text-transform: uppercase; color: var(--exn-gold); }
${cls2("exp-scene", "::after")} { content: '16 : 9'; position: absolute; right: var(--pad); top: 12px; font-size: 12px; line-height: 1.6; letter-spacing: .3em; color: var(--exn-faint); }
${cls2("exp-scene", " b")} { margin-top: 2px; font-size: clamp(18px, 1.3em, 24px); font-weight: 400; letter-spacing: .32em; color: var(--exn-strong); }
${sceneRules()}
${variedRules()}
body:not([data-generating]) #chat .mes_text :is(.exp-busy, .custom-exp-busy), #chat .mes:not(.last_mes) .mes_text :is(.exp-busy, .custom-exp-busy) { display: none; }
${cls2("exp-busy")} { margin-top: 1em; font-size: .76em; letter-spacing: .4em; color: var(--exn-dim); }

${PAGE} .exp-native-foot { margin-top: -1px; padding: 1px var(--pad) 1.5em; }
.exp-nf-sec { padding-top: 1.2em; border-top: 1px solid var(--exn-hair); }
.exp-nf-sec + .exp-nf-sec { margin-top: 1.3em; }
.exp-nf-cap { font-size: 12px; line-height: 1.6; font-family: ${SERIF_EN}; letter-spacing: .42em; text-transform: uppercase; color: var(--exn-gold); }
.exp-nf-led { display: flex; flex-wrap: wrap; gap: 4px 1.7em; margin-top: 10px; font-size: 14px; letter-spacing: .1em; color: var(--exn-dim); }
.exp-nf-led b { margin-left: .5em; font-weight: 400; font-variant-numeric: tabular-nums; color: var(--exn-text); }
.exp-nf-led .exp-up b { color: var(--exn-gold); }
.exp-nf-led .exp-grave b { color: var(--exn-grave); }
.exp-nf-opts { margin-top: 4px; }
.exp-nf-opt { display: grid; grid-template-columns: 2.6em 1fr; align-items: baseline; padding: 10px 0; font-size: 1.05em; line-height: 1.8; cursor: pointer; transition: opacity .4s, color .3s; }
.exp-nf-opt + .exp-nf-opt { border-top: 1px solid var(--exn-hair); }
.exp-nf-opt > * { transition: transform .5s cubic-bezier(.2, .7, .2, 1); }
.exp-nf-opt i { font-style: normal; font-size: 14px; letter-spacing: .1em; color: var(--exn-gold); }
.exp-nf-opts:hover .exp-nf-opt:not(:hover) { opacity: .42; }
.exp-nf-opt:hover { color: var(--exn-strong); }
.exp-nf-opt:hover > * { transform: translateX(8px); }
.exp-nf-folio { margin-top: 2.3em; text-align: center; }
.exp-nf-folio:first-child { margin-top: .5em; }
.exp-nf-folio span { display: inline-block; padding: 6px .6em 6px 1.02em; font-size: 12px; line-height: 1.6; font-family: ${SERIF_EN}; letter-spacing: .42em; text-transform: uppercase; color: var(--exn-gold); opacity: .72; cursor: pointer; transition: opacity .4s, color .4s, letter-spacing .7s cubic-bezier(.2, .7, .2, 1); }
.exp-nf-folio span:hover { opacity: 1; color: var(--exn-gold-hi); letter-spacing: .52em; }
`;
  function nativeLook(theme) {
    const chat2 = doc.getElementById("chat");
    if (chat2) chat2.dataset.expTheme = theme;
  }
  function ledger(P2, D) {
    const out = storeDelta(P2, D).map((d) => ({ label: d.key, text: d.text, cls: d.up ? "exp-up" : "" }));
    const add = (label, a, b, good, grave) => {
      if (a === b) return;
      out.push({ label, text: (b > a ? "+" : "-") + Math.abs(b - a), cls: grave ? "exp-grave" : b > a === good ? "exp-up" : "" });
    };
    add("士气", P2.士气, D.士气, true);
    add("纪律", P2.纪律, D.纪律, true);
    add("轻症", tally(P2, "轻症"), tally(D, "轻症"), false);
    add("重病", tally(P2, "重病"), tally(D, "重病"), false);
    add("已故", tally(P2, "已故"), tally(D, "已故"), false, true);
    return out;
  }
  var page2 = (mid, ctx) => {
    if (ctx && ctx.isUser) return null;
    const m = readFloor(mid);
    return m && m.role !== "user" && !(mid === 0 && isPanelText(m.message)) ? m : null;
  };
  function nativeHead(mid, ctx) {
    if (!page2(mid, ctx)) return "";
    const turn2 = turnAt(mid), D = turn2 && turn2.D;
    if (!D || !D.t) return '<div class="exp-nh-en"></div>';
    const where = D.小地点 || D.大地点 || D.海域;
    return '<div class="exp-nh-en" data-scenes="' + h3(VARIED.map((name) => sceneKey(name, D)).join(" ")) + '">' + h3(EN[where] || "") + '</div><div class="exp-nh-day"><b>' + D.t.m + "月" + D.t.d + "日</b><span>" + D.t.y + '</span></div><div class="exp-nh-sub">' + [D.t.clock, where].filter(Boolean).map(h3).join("<i></i>") + "</div>";
  }
  var sec = (cap4, body) => '<div class="exp-nf-sec">' + (cap4 ? '<div class="exp-nf-cap">' + cap4 + "</div>" : "") + body + "</div>";
  function nativeFoot(mid, ctx) {
    const m = page2(mid, ctx);
    if (!m) return "";
    const turn2 = turnAt(mid);
    const led = turn2 && turn2.P ? ledger(turn2.P, turn2.D) : [];
    const opts = mid === safeLastMessageId() ? extractOptions2(m.message) : [];
    return (led.length ? sec("The Ledger", '<div class="exp-nf-led">' + led.map((d) => '<span class="' + d.cls + '">' + h3(d.label) + "<b>" + d.text + "</b></span>").join("") + "</div>") : "") + (opts.length ? sec("Your Course", '<div class="exp-nf-opts">' + opts.map((t, i) => '<div class="exp-nf-opt" data-opt="' + i + '"><i>' + ROMAN[i] + "</i><span>" + h3(t) + "</span></div>").join("") + "</div>") : "") + '<div class="exp-nf-folio"><span data-enter>The Ship’s Log</span></div>';
  }
  function onNativeClick(e, mid) {
    if (e.target.closest("[data-enter]")) {
      openShell();
      return;
    }
    const opt = e.target.closest("[data-opt]"), m = opt && page2(mid);
    if (m) fillNative(extractOptions2(m.message)[+opt.dataset.opt] || "");
  }

  // src/council.js
  var h4 = escapeHtml;
  var SHIPS2 = ["幽冥号", "惊恐号"];
  var cap2 = (en, cn) => '<div class="exp-cap"><span class="exp-eyebrow">' + en + "</span><b>" + cn + "</b></div>";
  var fillBtn = (label, text) => '<button class="exp-do" data-fill="' + h4(text) + '">' + label + "</button>";
  function attend(o, D) {
    if (o.状况 === "已故") return [false, "已故"];
    if (o.状况 === "重病") return [false, "重病卧床"];
    if (o.心神 === "崩溃") return [false, "精神崩溃"];
    if (o.所在 === "离船派遣" || o.所在 === "涅齐里克营地") return [false, "不在驻地"];
    const afield = !SHIPS2.includes(D.大地点) && D.大地点 !== "涅齐里克营地" && D.身处 === "随队";
    if (o.所在 === "南撤雪橇队") return afield ? [true, ""] : [false, "随雪橇队在外"];
    if (o.所在 === D.大地点) return [true, ""];
    if (SHIPS2.includes(D.大地点) && SHIPS2.includes(o.所在)) return [true, ""];
    return [false, "不在一处"];
  }
  var fit = (o) => o.状况 !== "已故" && o.状况 !== "重病" && o.心神 !== "崩溃";
  function table(D) {
    const lead = (key, home) => {
      const c = CAST.find((x) => x.key === key), o = D.女主[key];
      return { key, name: c.name, o: Object.assign({}, o, { 所在: o.所在 || home }) };
    };
    const seats = [lead("富兰克林", "幽冥号"), lead("克洛泽", "惊恐号"), lead("菲茨", "幽冥号")];
    const st = D.名单.find((x) => x.名 === "斯蒂芬妮·斯坦利");
    if (!st || st.状态 === "已故" || st.状态 === "重病" || st.心神 === "崩溃") seats.push(lead("古德瑟", "幽冥号"));
    else seats.push({ key: "斯坦利", name: st.名, o: { 状况: st.状态, 心神: st.心神, 所在: st.所在 || "幽冥号" } });
    seats.forEach((s) => {
      const [ok, why] = attend(s.o, D);
      s.ok = ok;
      s.why = why;
    });
    return { seats, chair: seats.slice(0, 3).find((s) => fit(s.o)) || null };
  }
  function daysLeft(m, D) {
    const a = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(m.立案日期);
    if (!a || !D.t) return "";
    const left = SHELVE_DAYS - Math.round((Date.UTC(D.t.y, D.t.m - 1, D.t.d) - Date.UTC(+a[1], +a[2] - 1, +a[3])) / 864e5);
    return left > 1 ? "余 " + left + " 日" : "今日期满";
  }
  function motionCard(m, D, T2) {
    const stance = (s) => {
      const v = m.席位[s.key] && m.席位[s.key].态度;
      return STANCES.includes(v) ? v : "犹豫";
    };
    const present = T2.seats.filter((s) => s.ok), need = Math.floor(present.length / 2) + 1, yes = present.filter((s) => stance(s) === "支持").length;
    const seat = (s) => {
      const at2 = stance(s), why = m.席位[s.key] && m.席位[s.key].立场缘由 || "尚未表态";
      return s.ok ? '<button class="exp-mo-seat exp-at' + STANCES.indexOf(at2) + '" data-fill="' + h4("私下去找" + s.name + "，商议「" + m.名 + "」一案。") + '"><b>' + s.key + "</b><em>" + at2 + "</em><span>" + h4(why) + "</span></button>" : '<div class="exp-mo-seat exp-is-off"><b>' + s.key + "</b><em>缺席</em><span>" + h4(s.why) + "</span></div>";
    };
    const bar = !present.length ? "无人到场" : T2.chair && !T2.chair.ok ? T2.chair.key + "缺席，不能表决" : "支持 " + yes + " / " + need + (T2.chair ? "，须含" + T2.chair.key : "");
    return '<div class="exp-mo" data-x="' + h4(m.名 + JSON.stringify(m.席位) + yes + need) + '"><div class="exp-mo-head"><b>' + h4(m.名) + "</b><span>" + daysLeft(m, D) + "</span></div><p>" + h4(m.效果 || m.缘由) + '</p><div class="exp-mo-seats">' + T2.seats.map(seat).join("") + '</div><div class="exp-mo-foot"><span>' + bar + "</span>" + fillBtn("撤回", "向军官议事桌撤回「" + m.名 + "」一案。") + fillBtn("表决", "召集军官议事，就「" + m.名 + "」正式表决。") + "</div></div>";
  }
  var cnRow = (key, on, name, state, note) => '<div class="exp-cn-row' + (on ? " exp-is-on" : "") + '" data-x="' + h4(key) + '"><b>' + name + "</b>" + state + '<p title="' + note + '">' + note + "</p></div>";
  function measureRow(g, D, full) {
    const warmStove = g.link === "寒季停炉" && !cold(D);
    const on = g.link === "绝境定额" ? D.政令.配给档位 === "绝境定额" : g.link === "寒季停炉" ? D.政令.采暖档位 === "全船停炉" : D.已颁.some((x) => x.名 === g.name);
    const debating = D.在议.some((x) => x.名 === g.name || g.link !== "无" && x.联动 === g.link);
    const state = on ? '<span class="exp-cn-on">' + (g.link === "无" ? "已颁行" : "施行中") + "</span>" : debating ? '<span class="exp-cn-on">在议</span>' : warmStove ? fillBtn("申请", "带上军需簿，找在场军阶最高的军官当面陈请：全船停炉。") : full ? "" : fillBtn("立案", "带上军需簿，向军官议事桌提请立案：" + g.ask + "。");
    return cnRow(g.name + (on ? 1 : debating ? 2 : warmStove ? 3 : full ? 4 : 0), on, warmStove ? "全船停炉" : g.name, state, warmStove ? "熄灭采暖炉，省下采暖燃煤。" : g.note);
  }
  function decreeRow(x, D, full) {
    const debating = D.在议.some((m) => m.联动 === "废止" && m.对象 === x.名);
    const state = debating ? '<span class="exp-cn-on">在议</span>' : full ? "" : fillBtn("废止", "带上军需簿，向军官议事桌提请立案：废止「" + x.名 + "」。");
    return cnRow(x.名 + (debating ? 1 : full ? 2 : 0), true, h4(x.名), state, h4(x.效果 || "照案施行。"));
  }
  function councilView(D) {
    const T2 = table(D), full = D.在议.length >= MOTION_MAX;
    const present = T2.seats.filter((s) => s.ok).map((s) => s.key);
    const slots = D.在议.map((m) => motionCard(m, D, T2));
    if (!slots.length) slots.push('<div class="exp-mo exp-mo-idle"><div class="exp-mo-head"><b>暂无议案</b></div><p>' + (present.length ? "可出席　" + present.join("、") : "无人可出席") + "</p></div>");
    if (!full) slots.push('<div class="exp-mo exp-mo-new"><div class="exp-mo-head"><b>拟议新案</b></div>' + fillBtn("提请立案", "带上军需簿，向军官议事桌提请立案：") + "</div>");
    return '<div class="exp-council"><section>' + cap2("Under Debate", "在议　" + D.在议.length + " / " + MOTION_MAX) + '<div class="exp-debate">' + slots.join("") + '</div></section><div class="exp-council-low"><section>' + cap2("Measures", "常设措施") + MEASURES.map((g) => measureRow(g, D, full)).join("") + "</section><section>" + cap2("In Force", "已颁政令　" + D.已颁.length + " / " + DECREE_MAX) + (D.已颁.length ? '<div class="exp-decrees">' + D.已颁.map((x) => decreeRow(x, D, full)).join("") + "</div>" : '<p class="exp-note exp-cn-tail">暂无已颁政令。</p>') + "</section></div></div>";
  }

  // src/tech.js
  var TECH_TABS = [["research", "研究", "Research"], ["works", "工程", "Works"]];

  // src/pages.js
  var h5 = escapeHtml;
  var head = (en, cn) => '<div class="exp-head"><div class="exp-eyebrow">' + en + '</div><div class="exp-title">' + cn + "</div></div>";
  var cap3 = (en, cn) => '<div class="exp-cap"><span class="exp-eyebrow">' + en + "</span><b>" + cn + "</b></div>";
  var fig = (value, unit, label, word, cls3, pend) => '<div class="exp-fig' + (cls3 ? " " + cls3 : "") + (pend ? " exp-is-pend" : "") + '"><b>' + h5(value) + (unit ? "<small>" + unit + "</small>" : "") + "</b><span>" + label + "</span>" + (word ? "<em>" + word + "</em>" : "") + "</div>";
  var zone = (key) => ' data-x="' + h5(key) + '"';
  var fill = (label, text) => '<button class="exp-do" data-fill="' + h5(text) + '">' + label + "</button>";
  var tabBar = (list, cur, attr) => '<div class="exp-tabs">' + list.map(([k2, cn, en]) => '<button class="' + (k2 === cur ? "exp-cur" : "") + '" data-' + attr + '="' + k2 + '">' + cn + "<i>" + en + "</i></button>").join("") + "</div>";
  var SOON = '<div class="exp-soon">敬请期待</div>';
  var ui2 = { help: 0, helpMenu: false, ship: "", room: "", shipTab: "decks", storeTab: "hold", councilTab: "dials", crewTab: "ward", techTab: "research", mind: "", pend: {}, cast: "", look: {}, stock: "" };
  function shipRooms(ship2) {
    return ROOMS.filter((r) => !SHIP_ONLY[r] || SHIP_ONLY[r] === ship2);
  }
  function roomNote(room, ship2, D) {
    const n = ROOM_NOTE[room];
    if (!n || typeof n === "string") return n || "";
    if (room === "船长室" && ship2 === "幽冥号" && D.女主.富兰克林.状况 === "已故" && n.幽冥号易帅) return n.幽冥号易帅;
    return n[ship2] || n.幽冥号 || "";
  }
  function decksView(D) {
    if (!SHIPS.includes(ui2.ship)) ui2.ship = SHIPS.includes(D.大地点) ? D.大地点 : SHIPS[0];
    const ship2 = ui2.ship, list = shipRooms(ship2);
    if (!list.includes(ui2.room)) ui2.room = list.includes(D.小地点) ? D.小地点 : "船长室";
    const room = ui2.room, onIce = DECKS[5].rooms.includes(room), cur = (r) => D.大地点 === ship2 && D.小地点 === r;
    const artKey = sceneKey(room, D, ship2), hasPic = ART.has(artKey);
    const tiers = DECKS.map((d) => ({ d, rs: d.rooms.filter((r) => list.includes(r)) })).filter((t) => t.rs.length);
    return '<div class="exp-berth"' + zone("decks") + '><div class="exp-berth-left"><div class="exp-ship-pick"><div class="exp-ship-names">' + SHIPS.map((s) => '<button class="' + (s === ship2 ? "exp-cur" : "") + '" data-ship="' + s + '">' + s + "</button>").join("") + '</div><span class="exp-eyebrow"' + zone(ship2) + ">" + EN[ship2] + '</span></div><div class="exp-decks"' + zone(ship2) + ">" + tiers.map((t) => '<div class="exp-deck' + (t.rs.includes(room) ? " exp-on" : "") + '"><div class="exp-deck-name"><b>' + t.d.name + "</b><i>" + t.d.en + "</i></div><p>" + t.rs.map((r) => '<button class="' + (r === room ? "exp-sel" : "") + (cur(r) ? " exp-cur" : "") + '" data-room="' + r + '">' + r + "</button>").join("") + "</p></div>").join("") + '</div></div><div class="exp-room-view"><div class="exp-room-in"' + zone(ship2 + "/" + room) + '><div class="exp-room-pic' + (hasPic ? " exp-zoom" : "") + '"' + (hasPic ? ' data-lb="' + h5(artKey) + '"' : "") + ">" + art(artKey, "16 / 9", room) + '</div><div class="exp-room-txt"><div class="exp-room-head"><div><div class="exp-eyebrow">' + h5(EN[room]) + "</div><h3>" + room + "</h3></div>" + fill("前往", "前往" + (onIce ? "" : ship2 + "的") + room + "。") + "</div><p>" + h5(roomNote(room, ship2, D)) + "</p></div></div></div></div>";
  }
  var SHIP_TABS = [["decks", "舱室", "Quarters"], ["refit", "改装", "Refit"]];
  function shipPage(D) {
    const tab2 = SHIP_TABS.some((t) => t[0] === ui2.shipTab) ? ui2.shipTab : "decks";
    return '<div class="exp-pg exp-pg-ship' + (tab2 === "refit" ? " exp-pg-soon" : "") + '">' + head("The Ships", "舰船") + '<div class="exp-ship-top">' + tabBar(SHIP_TABS, tab2, "shiptab") + "</div>" + (tab2 === "refit" ? SOON : decksView(D)) + "</div>";
  }
  var SIM_DAYS = 180;
  function simOrders(D, pol) {
    const shut = sealed(D), fx = mods(D);
    const foodBase = D.军需.干粮 + D.军需.鲜肉 + (shut ? 0 : D.军需.罐头);
    const coalBase = D.军需.燃煤;
    const men = alive(D), sick = tally(D, "轻症") + tally(D, "重病");
    let dry = D.军需.干粮, tin = D.军需.罐头, meat = D.军需.鲜肉;
    let coal = D.军需.燃煤, oil = D.军需.海豹油, rum = D.军需.朗姆酒;
    let morale = Math.max(0, Math.min(100, D.士气));
    let oilLeft = 0, rumAcc = 0, steam = pol.蒸汽机 === "点火破冰";
    const foodPct = () => foodBase > 0 ? Math.max(0, Math.min(100, (dry + meat + (shut ? 0 : tin)) / foodBase * 100)) : 0;
    const coalPct = () => coalBase > 0 ? Math.max(0, Math.min(100, coal / coalBase * 100)) : 0;
    const food = [foodPct()], coalArr = [coalPct()], mor = [morale];
    const d0 = D.t ? Math.round(Date.UTC(D.t.y, D.t.m - 1, D.t.d) / 864e5) : 0;
    const take = (have, want) => Math.min(Math.max(0, have), Math.max(0, want));
    for (let i = 1; i <= SIM_DAYS; i++) {
      const dt = new Date((d0 + i) * 864e5), m = dt.getUTCMonth() + 1, dom = dt.getUTCDate(), md = m * 100 + dom;
      const polarNight = D.t ? md >= 1105 || md <= 207 : cold(D);
      const winter = D.t ? polarNight || [11, 12, 1, 2, 3].includes(m) : cold(D);
      const need = men * (COEF[pol.配给档位] ?? 1) * fx.口粮;
      const cMeat = take(meat, need);
      meat -= cMeat;
      let cTin = shut ? 0 : take(tin, (need - cMeat) * 0.3);
      tin -= cTin;
      const cDry = take(dry, need - cMeat - cTin);
      dry -= cDry;
      if (!shut) {
        const more2 = take(tin, need - cMeat - cTin - cDry);
        tin -= more2;
        cTin += more2;
      }
      const gap = need > 0 ? Math.max(0, need - cTin - cMeat - cDry) / need : 0;
      let coalNeed = 0;
      if (oilLeft > 0) oilLeft--;
      else if (oil >= 1) {
        oil -= 1;
        oilLeft = 4;
      } else coalNeed += 0.05;
      coalNeed += HEAT[pol.采暖档位] ?? 0;
      coalNeed *= fx.燃煤;
      if (steam) coalNeed += 1;
      const cCoal = take(coal, coalNeed);
      coal -= cCoal;
      const noCoal = coalNeed > 0 && cCoal < coalNeed - 1e-6;
      if (noCoal && steam) steam = false;
      const effHeat = noCoal ? "全船停炉" : pol.采暖档位;
      let noRum = pol.格罗格酒 === "停发存酒";
      if (!noRum) {
        if (rum < 1) noRum = true;
        else {
          rumAcc += 1 / (pol.格罗格酒 === "减半配发" ? 28 : 14);
          if (rumAcc >= 1 - 1e-9) {
            rum -= 1;
            rumAcc = Math.max(0, rumAcc - 1);
          }
        }
      }
      if (noRum) morale -= 0.4;
      else if (pol.格罗格酒 === "减半配发") morale -= 0.2;
      if (pol.配给档位 === "半粮") morale -= 0.25;
      if (pol.配给档位 === "绝境定额") morale -= 0.6;
      if (winter && effHeat === "全船停炉") morale -= 0.3;
      if (winter && effHeat === "低温省煤") morale -= 0.1;
      if (winter && effHeat === "旺火暖舱") morale += 0.1;
      if (noCoal) morale -= 0.5;
      morale -= 3 * gap;
      morale += fx.士气;
      if (sick > 0 && D.军需.医药 >= 1) morale += (MED[pol.医药配给] || MED.常规配药).士气;
      if (polarNight) morale -= 0.15;
      if (gap === 0 && !noCoal && !polarNight && pol.配给档位 === "足额" && !noRum && pol.格罗格酒 === "照常配发" && (!winter || ["标准采暖", "旺火暖舱"].includes(effHeat))) morale += 0.05;
      morale = Math.max(0, Math.min(100, morale));
      food.push(foodPct());
      coalArr.push(coalPct());
      mor.push(morale);
    }
    return { food, coal: coalArr, morale: mor };
  }
  function burnChart(D, cur, nxt) {
    const span = SIM_DAYS, x = (n) => n / span * 100, t = D.t;
    let bands = "", ticks = "", coldTags = "";
    if (t) {
      let from = null, off = -(t.d - 1), y = t.y, m = t.m;
      const flush = (to) => {
        if (from == null) return;
        bands += '<rect x="' + x(from).toFixed(2) + '" y="0" width="' + (x(to) - x(from)).toFixed(2) + '" height="100"/>';
        if (x(to) - x(from) > 11) coldTags += '<span style="left:' + ((x(from) + x(to)) / 2).toFixed(2) + '%">寒季</span>';
        from = null;
      };
      while (off <= span) {
        const len = new Date(Date.UTC(y, m, 0)).getUTCDate(), a = Math.max(0, off), xp = x(off);
        if ([11, 12, 1, 2, 3].includes(m)) {
          if (from == null) from = a;
        } else flush(a);
        if (xp >= 10 && xp <= 98) ticks += "<span" + (xp > 93 ? ' class="exp-end"' : "") + ' style="left:' + xp.toFixed(2) + '%">' + (m === 1 ? y + "年" : m + "月") + "</span>";
        off += len;
        m++;
        if (m > 12) {
          m = 1;
          y++;
        }
      }
      flush(span);
    }
    const poly = (cls3, arr) => '<polyline class="exp-b-' + cls3 + '" points="' + arr.map((v, i) => x(i).toFixed(2) + "," + (100 - v).toFixed(2)).join(" ") + '" vector-effect="non-scaling-stroke"/>';
    const diff = (a, b) => b && b.some((v, i) => Math.abs(v - a[i]) > 0.05);
    const keys = ["food", "coal", "morale"];
    return '<div class="exp-burn"><div class="exp-burn-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><g class="exp-b-cold">' + bands + '</g><g class="exp-hist-grid"><line x1="0" y1="0" x2="100" y2="0" vector-effect="non-scaling-stroke"/><line x1="0" y1="25" x2="100" y2="25" vector-effect="non-scaling-stroke"/><line x1="0" y1="50" x2="100" y2="50" vector-effect="non-scaling-stroke"/><line x1="0" y1="75" x2="100" y2="75" vector-effect="non-scaling-stroke"/></g>' + keys.map((k2) => poly(k2, cur[k2]) + (nxt && diff(cur[k2], nxt[k2]) ? poly(k2 + " exp-b-next", nxt[k2]) : "")).join("") + "</svg>" + coldTags + '<span class="exp-sim-y exp-sim-hi">100%</span><span class="exp-sim-y exp-sim-mid">50%</span><span class="exp-sim-y exp-sim-lo">0</span></div><div class="exp-burn-axis"><span style="left:0">今日</span>' + ticks + "</div></div>";
  }
  var STORE_TABS = [["hold", "仓储", "The Hold"], ["stat", "统计", "The Record"]];
  var SEAL_BENCH = 15;
  var fmt = (key, v) => key === "燃煤" ? v.toFixed(1) : String(Math.round(v));
  var mdOf = (day) => {
    const d = new Date(day * 864e5);
    return d.getUTCMonth() + 1 + "月" + d.getUTCDate() + "日";
  };
  var CRITICAL = ["干粮", "燃煤", "医药"];
  function holdTone(k2, D) {
    const v = D.军需[k2], o = LADEN[k2];
    if (!o) return v > 0 ? "gain" : "";
    if (k2 === "罐头" && sealed(D)) return "mute";
    const pct = Math.round(v / o * 100);
    return v > o ? "gain" : pct <= 12 || v <= 0 && CRITICAL.includes(k2) ? "low2" : pct <= 25 ? "low1" : "";
  }
  function holdView(D) {
    const item = (k2, unit) => {
      const v = D.军需[k2], o = LADEN[k2], isShut = k2 === "罐头" && sealed(D);
      const t = holdTone(k2, D), tone = t ? " exp-hi-" + t : "";
      let base = 0, over = 0;
      if (!o) over = Math.min(100, v / SEAL_BENCH * 100);
      else {
        base = Math.min(100, Math.max(0, v / o * 100));
        over = v > o ? Math.min(100, (v - o) / o * 100) : 0;
      }
      return '<div class="exp-hi' + tone + '"><div class="exp-hi-top"><span>' + k2 + (isShut ? "　封存" : "") + '</span><b><s data-roll="' + k2 + '">' + fmt(k2, v) + "</s><em>" + unit + '</em></b></div><div class="exp-hi-bar"><i style="width:' + base.toFixed(1) + '%"></i>' + (over ? '<i class="exp-up" style="width:' + over.toFixed(1) + '%"></i>' : "") + "</div></div>";
    };
    return '<div class="exp-hold"' + zone("hold") + '><div class="exp-hold-lists">' + STORES.map((g) => '<div class="exp-hold-col">' + cap3(g.en, g.group) + '<div class="exp-hold-items">' + g.items.map(([k2, unit]) => item(k2, unit)).join("") + "</div></div>").join("") + "</div></div>";
  }
  function itemRunways(D) {
    const need = foodDaily(D), shut = sealed(D), M = D.军需;
    const out = [], meatDays = need > 0 ? M.鲜肉 / need : 0;
    const add = (key, days) => {
      if (M[key] > 0) out.push({ key, days: Math.floor(days) });
    };
    if (need > 0) {
      const both = shut ? 0 : Math.min(M.干粮 / (need * 0.7), M.罐头 / (need * 0.3));
      add("鲜肉", meatDays);
      add("干粮", meatDays + both + (M.干粮 - both * need * 0.7) / need);
      if (!shut) add("罐头", meatDays + both + (M.罐头 - both * need * 0.3) / need);
    }
    add("柠檬汁", meatDays + M.柠檬汁 * 16);
    add("海豹油", M.海豹油 * 5);
    add("燃煤", coalDays(D));
    if (D.政令.格罗格酒 !== "停发存酒") add("朗姆酒", M.朗姆酒 * (D.政令.格罗格酒 === "减半配发" ? 28 : 14));
    const med = medDaily(D);
    if (med > 0) add("医药", M.医药 / med);
    return out.sort((a, b) => a.days - b.days).slice(0, 5);
  }
  var RUNWAY_LV = [15, 45];
  function runwayChart(D, curKey) {
    const list = itemRunways(D);
    if (!list.length) return '<div class="exp-stat-empty">—</div>';
    const top = Math.max(30, Math.max.apply(null, list.map((x) => x.days)));
    return '<div class="exp-runway">' + list.map((x) => {
      const pct = Math.max(0, Math.min(100, x.days / top * 100));
      const lv = x.days <= RUNWAY_LV[0] ? " exp-rw-lv2" : x.days <= RUNWAY_LV[1] ? " exp-rw-lv1" : "";
      return '<button class="exp-rw-row' + (x.key === curKey ? " exp-cur" : "") + lv + '" data-stock="' + x.key + '"><span>' + x.key + '</span><div class="exp-rw-track"><i style="width:' + pct.toFixed(1) + '%"></i></div><b>' + x.days + "<small>天</small></b></button>";
    }).join("") + "</div>";
  }
  function stockChart(key, pts, D) {
    const seq = pts.map((p) => ({ day: p.day, v: p.军需[key] }));
    const last = seq[seq.length - 1], first = seq[0], days = last.day - first.day, o = LADEN[key];
    const span = Math.max(7, days), x0 = last.day - span, x = (day) => (day - x0) / span * 100;
    const vs = seq.map((p) => p.v), lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs), bench = o || SEAL_BENCH;
    let yMin, yMax;
    if (hi <= 0 && lo <= 0) {
      yMin = 0;
      yMax = bench;
    } else {
      const minSpan = Math.max(hi * 0.3, bench * 0.08, key === "燃煤" ? 2 : 4);
      const range = Math.max(hi - lo, minSpan);
      yMax = hi + range * 0.16;
      yMin = Math.max(0, Math.min(lo - (hi - lo) * 0.16, hi - range * 0.84));
      if (yMin < yMax * 0.16) yMin = 0;
    }
    const y = (v) => Math.max(0, Math.min(100, (1 - (v - yMin) / (yMax - yMin || 1)) * 100));
    const path = seq.map((p) => x(p.day).toFixed(2) + "," + y(p.v).toFixed(2)).join(" ");
    const net = last.v - first.v;
    const marks = [last.day], step = Math.ceil(span / 5);
    if (D.t) for (let d = last.day - step; d >= x0; d -= step) marks.unshift(d);
    const gainCls = net > 0 || !o && last.v > 0 ? " exp-is-gain" : "";
    return '<div class="exp-hist' + gainCls + '"><div class="exp-hist-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="exp-hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="currentColor" stop-opacity=".18"/><stop offset="100%" stop-color="currentColor" stop-opacity=".02"/></linearGradient></defs><g class="exp-hist-grid"><line x1="0" y1="25" x2="100" y2="25" vector-effect="non-scaling-stroke"/><line x1="0" y1="50" x2="100" y2="50" vector-effect="non-scaling-stroke"/><line x1="0" y1="75" x2="100" y2="75" vector-effect="non-scaling-stroke"/></g>' + (hi > 0 ? '<polygon points="' + x(first.day).toFixed(2) + ",100 " + path + " " + x(last.day).toFixed(2) + ',100"/>' : "") + '<polyline points="' + path + '" vector-effect="non-scaling-stroke"/></svg><span class="exp-hist-hi">' + fmt(key, yMax) + '</span><span class="exp-hist-lo">' + fmt(key, yMin) + '</span><i style="left:' + x(last.day).toFixed(2) + "%;top:" + y(last.v).toFixed(2) + '%"></i></div><div class="exp-burn-axis">' + marks.map((d, k2) => '<span style="left:' + x(d).toFixed(2) + '%"' + (k2 === marks.length - 1 ? ' class="exp-end"' : "") + ">" + (k2 === marks.length - 1 ? "今日" : mdOf(d)) + "</span>").join("") + "</div></div>";
  }
  function statView(D) {
    if (!STORE_KEYS.includes(ui2.stock)) ui2.stock = STORE_KEYS[0];
    const key = ui2.stock;
    const pts = stockSeries(120, 600);
    if (!pts.length) pts.push({ day: D.t ? Date.UTC(D.t.y, D.t.m - 1, D.t.d) / 864e5 : 0, 军需: D.军需 });
    const flows = {};
    STORE_KEYS.forEach((k2) => {
      let inc = 0, dec = 0;
      for (let i = 1; i < pts.length; i++) {
        const d = pts[i].军需[k2] - pts[i - 1].军需[k2];
        if (d > 1e-6) inc += d;
        else if (d < -1e-6) dec += -d;
      }
      flows[k2] = { inc: inc > 1e-6 ? inc : 0, dec: dec > 1e-6 ? dec : 0 };
    });
    const line = (k2, unit) => {
      const { inc, dec } = flows[k2], has2 = inc || dec;
      return '<button class="exp-row' + (k2 === key ? " exp-cur" : "") + (!has2 ? " exp-row-idle" : "") + '" data-stock="' + k2 + '"><span>' + k2 + "</span><i></i>" + (inc && dec ? '<u class="exp-up">+' + fmt(k2, inc) + "</u><b>-" + fmt(k2, dec) + "</b>" : inc ? '<b class="exp-up">+' + fmt(k2, inc) + "</b>" : dec ? "<b>-" + fmt(k2, dec) + "</b>" : "<b>—</b>") + "<em>" + (has2 ? unit : "") + "</em></button>";
    };
    return '<div class="exp-stat-layout"' + zone("stat") + '><div class="exp-stat-left">' + cap3("In & Out", "出入库") + '<div class="exp-flow-all">' + STORES.flatMap((g) => g.items).map(([k2, unit]) => line(k2, unit)).join("") + '</div></div><div class="exp-stat-right"><div class="exp-sq">' + cap3("Shortfall", "物资缺口") + runwayChart(D, key) + '</div><div class="exp-sq exp-sq-chart"' + zone(key) + '><div class="exp-cap"><span class="exp-eyebrow">Trend</span><b>' + key + "　" + fmt(key, D.军需[key]) + " " + UNIT[key] + "</b></div>" + stockChart(key, pts, D) + "</div></div></div>";
  }
  function storesPage(D) {
    const tab2 = STORE_TABS.some((t) => t[0] === ui2.storeTab) ? ui2.storeTab : "hold";
    return '<div class="exp-pg exp-pg-stores">' + head("The Stores", "军需") + '<div class="exp-ship-top">' + tabBar(STORE_TABS, tab2, "storetab") + "</div>" + (tab2 === "stat" ? statView(D) : holdView(D)) + "</div>";
  }
  function dialsView(D) {
    Object.keys(ui2.pend).forEach((key) => {
      if (ui2.pend[key] === D.政令[key]) delete ui2.pend[key];
    });
    const pend = Object.entries(ui2.pend);
    const N = Object.assign({}, D, { 政令: Object.assign({}, D.政令, ui2.pend) });
    const READ = { 配给档位: () => Math.round(foodDaily(N)) + " 份", 采暖档位: () => heatDaily(N).toFixed(2) + " 吨", 医药配给: () => medDaily(N).toFixed(2) + " 份" };
    const dial = (p) => {
      const opts = p.opts.filter((v) => !(p.grave || []).includes(v)), out = !opts.includes(D.政令[p.key]);
      return '<div class="exp-dial"><div class="exp-dial-head"><b>' + p.name + (out ? "<em>正在" + D.政令[p.key] + "</em>" : "") + "</b>" + (READ[p.key] ? '<span class="' + (p.key in ui2.pend ? "exp-pend" : "") + '"' + zone(READ[p.key]()) + ">每日　" + READ[p.key]() + "</span>" : "") + '</div><div class="exp-dial-track" style="--n:' + opts.length + '">' + opts.map((v) => {
        const cls3 = v === D.政令[p.key] ? "exp-cur" : ui2.pend[p.key] === v ? "exp-pend" : "";
        return '<button class="' + cls3 + '" data-pol="' + p.key + "|" + v + '"><i></i><em>' + v + "</em></button>";
      }).join("") + "</div></div>";
    };
    const span = (cls3, label, a, b, daily) => {
      const chg = a !== b && b != null;
      return fig(a == null ? "—" : a, "天", label, chg ? "获准后 " + b + " 天" : "<s>每日 " + daily + "</s>", cls3, chg);
    };
    const curSim = simOrders(D, D.政令), nxtSim = pend.length ? simOrders(D, N.政令) : null;
    const zeroAt = (arr) => {
      const idx = arr.findIndex((v, i) => i > 0 && v <= 0.05);
      return idx > 0 ? idx : null;
    };
    const mD = Math.round(curSim.morale[SIM_DAYS]), zD = zeroAt(curSim.morale);
    const mN = nxtSim ? Math.round(nxtSim.morale[SIM_DAYS]) : mD, zN = nxtSim ? zeroAt(nxtSim.morale) : zD;
    const baseWord = zD != null ? zD + " 天归零" : "半年后 " + mD;
    const pendWord = !nxtSim || mN === mD && zN === zD ? "" : zN != null ? "获准后 " + zN + " 天归零" : "半年后 " + mD + "，获准后 " + mN;
    const mFig = fig(Math.round(D.士气), "", "队伍士气", pendWord || "<s>" + baseWord + "</s>", "exp-k-morale", !!pendWord);
    return '<div class="exp-orders"><div class="exp-od-dials">' + cap3("Daily Orders", "日常调整") + POLICIES.filter((p) => p.key !== "蒸汽机").map(dial).join("") + '</div><div class="exp-sign"' + zone(pend.length ? "ask" : "none") + ">" + (pend.length ? '<button class="exp-do" data-sign="ask">申请</button><button class="exp-do" data-sign="drop">作罢</button>' : "") + '</div><div class="exp-od-view"' + zone(JSON.stringify(ui2.pend)) + ">" + cap3("Projection", "半年推演") + '<div class="exp-figs">' + span("exp-k-food", "口粮储备", foodDays(D), foodDays(N), Math.round(foodDaily(D)) + " 份") + span("exp-k-coal", "燃煤储备", coalDays(D), coalDays(N), coalDaily(D).toFixed(2) + " 吨") + mFig + "</div>" + burnChart(D, curSim, nxtSim) + "</div></div>";
  }
  function sign(kind) {
    if (kind !== "drop" && busy()) return;
    const D = readStat(), pend = Object.entries(ui2.pend);
    ui2.pend = {};
    if (kind === "drop" || !pend.length) return;
    const words = pend.map(([key, v]) => POLICIES.find((p) => p.key === key).name + "由「" + D.政令[key] + "」改为「" + v + "」").join("；");
    fillInput("拟定日常调整：" + words + "。带上军需簿，找在场军阶最高的军官当面陈请。");
    switchPage("story");
  }
  var COUNCIL_TABS = [["dials", "调整", "Daily Orders"], ["decrees", "政令", "Decrees"]];
  function councilPage(D) {
    const tab2 = COUNCIL_TABS.some((t) => t[0] === ui2.councilTab) ? ui2.councilTab : "dials";
    return '<div class="exp-pg exp-pg-council">' + head("The Council", "议事") + '<div class="exp-ship-top">' + tabBar(COUNCIL_TABS, tab2, "counciltab") + "</div>" + (tab2 === "decrees" ? councilView(D) : dialsView(D)) + "</div>";
  }
  var canAfford = (f, D) => Object.entries(f.cost).every(([key, v]) => D.军需[key] >= v);
  var dayNo = (s) => {
    const m = /(\d{4})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})/.exec(String(s || ""));
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : null;
  };
  function heldLately(D) {
    const a = dayNo(D.t && D.t.iso), b = dayNo(D.近期活动.日期);
    return a != null && b != null && a - b < FETE_GAP;
  }
  function feteBlock(f, D) {
    if (D.身处 === "营地" || !SHIPS.includes(D.大地点)) return "不在船上";
    if (heldLately(D)) return "十四日内已办";
    if (f.key === "甲板礼拜") {
      const { seats, chair } = table(D);
      if (chair ? !chair.ok : !seats.some((s) => s.ok)) return "无人主持";
    }
    return canAfford(f, D) ? "" : "物资不足";
  }
  function fetesView(D) {
    const card2 = (f) => {
      const off = feteBlock(f, D);
      const costText = Object.entries(f.cost).map(([key, v]) => key + " " + v).join("、") || "不耗物资";
      const gainText = Object.entries(f.gain).map(([key, v]) => key + " " + (v > 0 ? "+" : "-") + Math.abs(v)).join("　");
      return '<div class="exp-card' + (off ? " exp-off" : "") + '">' + art("scene/" + f.scene, "16 / 9", f.scene, "", true) + '<div class="exp-card-txt"><h3>' + f.name + '</h3><div class="exp-bill"><span>' + costText + '</span><div class="exp-card-row"><b>' + gainText + "</b>" + (off ? '<span class="exp-note">' + off + "</span>" : '<button class="exp-do" data-fete="' + f.key + '">筹办</button>') + "</div></div></div></div>";
    };
    return '<div class="exp-fetes"' + zone("fetes") + '><div class="exp-fetes-in">' + FETES.map(card2).join("") + "</div></div>";
  }
  function wardRows(D) {
    const camp = D.身处 === "营地", aboard = SHIPS.includes(D.大地点), rows = [];
    const far = (所在) => {
      if (所在 === "涅齐里克营地") return !camp && D.大地点 !== "涅齐里克营地";
      if (camp) return true;
      if (aboard) return !SHIPS.includes(所在);
      return D.大地点 === "雪橇营地" && SHIPS.includes(所在);
    };
    const ill = (身体, 心神) => 身体 === "轻症" || 身体 === "重病" || 心神 !== MIND[0];
    CAST.forEach((c) => {
      const S = D.女主[c.key];
      if (S.状况 === "已故" || S.关系 === REL_UNMET || !ill(S.状况, S.心神)) return;
      rows.push({ id: c.key, cast: c.key, path: ["女主", c.key], 名: c.name, 职位: postOf(c, D), 身体: S.状况, 病情: S.病情, 心神: S.心神, 所在: S.所在, away: far(S.所在) });
    });
    D.名单.forEach((r) => {
      if (r.状态 !== "已故" && ill(r.状态, r.心神)) rows.push({ id: r.名, path: ["船员名单", r.名], 名: r.名, 职位: r.职位, 身体: r.状态, 病情: r.病情, 心神: r.心神, 所在: r.所在, away: far(r.所在) });
    });
    const lv = (r) => [HEALTH.indexOf(r.身体), MIND.indexOf(r.心神)];
    return rows.sort((x, y) => Math.max(...lv(y)) - Math.max(...lv(x)) || lv(y)[0] + lv(y)[1] - lv(x)[0] - lv(x)[1]);
  }
  function talkedLately(D) {
    const a = dayNo(D.t && D.t.iso), b = dayNo(D.近期谈心.日期);
    return a != null && b != null && a - b < TALK_GAP;
  }
  function sootheBlock(s, row2, D) {
    if (row2.away) return "不在身边";
    if (s.only && row2.心神 !== s.only) return "仅对" + s.only + "有效";
    if (s.gap && talkedLately(D)) return "五日内已谈心";
    const short = Object.keys(s.cost).find((key) => D.军需[key] < s.cost[key]);
    return short ? short + "不足" : "";
  }
  function mindNote(row2) {
    const roaming = (row2.id === "瑙雅" || row2.id === "茜拉") && row2.所在 !== "涅齐里克营地";
    return (!roaming && MIND_NOTE[row2.id] || MIND_NOTE.通用)[row2.心神] || "";
  }
  var mindLv = (v) => Math.max(0, MIND.indexOf(v));
  function wardView(D) {
    const counts = HEALTH.map((key) => tally(D, key)), rows = wardRows(D);
    if (!rows.some((r) => r.id === ui2.mind)) ui2.mind = rows.length ? rows[0].id : null;
    const row2 = rows.find((r) => r.id === ui2.mind);
    const tags = (r) => (r.身体 === "健康" ? "" : '<b class="exp-md' + HEALTH.indexOf(r.身体) + '">' + r.身体 + "</b>") + (r.心神 === MIND[0] ? "" : '<b class="exp-md' + mindLv(r.心神) + '">' + r.心神 + "</b>");
    const bar = cap3("The Sick", "病号") + '<div class="exp-tally"' + zone(counts.join()) + ">" + counts.map((n, lv) => n ? '<i class="exp-h' + lv + '" style="flex:' + n + '"></i>' : "").join("") + '</div><div class="exp-count">' + HEALTH.map((key, lv) => "<span>" + key + "<b>" + counts[lv] + "</b></span>").join("") + "</div>";
    const sec2 = (label, lv, word) => '<div class="exp-ward-sec"><em>' + label + '</em><b class="' + (lv ? "exp-md" + lv : "") + '">' + word + "</b></div>";
    const note = (text) => text ? '<p class="exp-ward-note">' + h5(text) + "</p>" : "";
    const line = (name, hint, btn) => '<div class="exp-mind-act"><b>' + name + "</b><span>" + hint + "</span>" + btn + "</div>";
    const soothe2 = (s) => {
      const why = sootheBlock(s, row2, D);
      const cost = Object.entries(s.cost).map(([key, v]) => key + " " + v + " " + UNIT[key]).join("、") || "不耗物资";
      return '<div class="exp-mind-act' + (why ? " exp-off" : "") + '"><b>' + s.key + "</b><span>" + cost + "　" + (s.up > 1 || s.only ? "回到" + MIND[0] : "回升一档") + "</span>" + (why ? '<span class="exp-note">' + why + "</span>" : '<button class="exp-do" data-soothe="' + s.key + '">' + s.act + "</button>") + "</div>";
    };
    const view2 = !row2 ? "" : '<div class="exp-ward-who"' + zone(row2.id + "/" + row2.身体 + row2.心神 + row2.病情) + '><div class="exp-ward-card">' + (CREW.includes(row2.名) ? art("crew/" + row2.名, "1 / 1", row2.名, row2.身体 === "已故" ? "exp-gone" : "", true) : "") + '<div class="exp-ward-body"><div class="exp-mind-head"><h3>' + h5(row2.名) + '</h3><div class="exp-post">' + h5([row2.职位, row2.所在].filter(Boolean).join("　")) + "</div></div><div>" + sec2("身体", HEALTH.indexOf(row2.身体), row2.身体) + sec2("心神", mindLv(row2.心神), row2.心神) + "</div></div></div>" + note(row2.身体 === "健康" ? "" : row2.病情 || "暂无病症记录") + note(row2.心神 === MIND[0] ? "" : mindNote(row2)) + '<div class="exp-mind-acts">' + (row2.cast ? line("卷宗", "", '<button class="exp-do" data-cast="' + row2.cast + '">翻开</button>') : "") + (row2.心神 === MIND[0] ? "" : SOOTHES.map(soothe2).join("")) + "</div></div>";
    return '<div class="exp-mind exp-ward"><div class="exp-mind-list"' + zone("ward" + rows.map((r) => r.id + r.身体 + r.心神).join()) + '><div class="exp-ward-bar">' + bar + "</div>" + cap3("Sick List", "病人") + (rows.length ? rows.map((r) => '<button class="' + (row2 && r.id === row2.id ? "exp-cur" : "") + '" data-mind="' + h5(r.id) + '"><span class="exp-row"><span>' + h5(r.名) + "</span><i></i>" + tags(r) + "</span><small>" + h5(r.职位) + "</small></button>").join("") : '<p class="exp-note exp-ward-none">暂无具名病人</p>') + '</div><div class="exp-mind-view">' + view2 + "</div></div>";
  }
  function hold(key) {
    const f = FETES.find((x) => x.key === key), D = readStat();
    const before = floorStat(safeLastMessageId());
    if (!f || feteBlock(f, D) || !before || busy() || !D.t) return;
    const after = JSON.parse(JSON.stringify(before)), marks = [];
    Object.entries(f.cost).forEach(([k2, v]) => {
      after.军需[k2] = Math.round((Number(after.军需[k2]) - v) * 10) / 10;
      marks.push(k2 + "=-" + v);
    });
    Object.entries(f.gain).forEach(([k2, v]) => {
      const to = Math.max(0, Math.min(100, Number(after.人心[k2]) + v));
      if (to !== Number(after.人心[k2])) marks.push(k2 + "=" + (to - Number(after.人心[k2])));
      after.人心[k2] = to;
    });
    after.人心.近期活动 = { 名称: f.name, 日期: D.t.iso };
    after.系统 = after.系统 || {};
    after.系统.代发记录 = f.key + "#" + marks.join(",") + "#" + Date.now();
    switchPage("story");
    fillInput("着手筹办" + f.name + "。", { patch: diffPatch(before, after) });
  }
  function soothe(key) {
    const D = readStat(), row2 = wardRows(D).find((r) => r.id === ui2.mind && r.心神 !== MIND[0]), s = SOOTHES.find((x) => x.key === key);
    const before = floorStat(safeLastMessageId());
    if (!row2 || !s || sootheBlock(s, row2, D) || !before || busy() || !D.t) return;
    const after = JSON.parse(JSON.stringify(before)), who = row2.path.reduce((o, k2) => o && o[k2], after), marks = [];
    if (!who) return;
    Object.entries(s.cost).forEach(([k2, v]) => {
      after.军需[k2] = Number(after.军需[k2]) - v;
      marks.push(k2 + "=-" + v);
    });
    who.心神 = MIND[Math.max(0, mindLv(row2.心神) - s.up)];
    if (s.gap) after.人心.近期谈心 = { 对象: row2.名, 日期: D.t.iso };
    after.系统 = after.系统 || {};
    after.系统.代发记录 = (s.gap ? "同" + row2.名 + "谈心" : s.key + "给" + row2.名) + "#" + marks.join(",") + "#" + Date.now();
    switchPage("story");
    fillInput(s.say.replace("{名}", row2.名), { patch: diffPatch(before, after) });
  }
  var gauge = (label, v, word) => '<div class="exp-gauge' + (v < LOW_SPIRIT ? " exp-low" : "") + '"><span>' + label + "</span><em>" + word + '</em><div class="exp-bar"><i style="width:' + Math.max(0, Math.min(100, v)) + '%"></i></div><b data-roll="' + label + '">' + h5(v) + "</b></div>";
  var moodView = (D) => '<div class="exp-mood">' + gauge("士气", D.士气, moraleWord(D.士气)) + gauge("纪律", D.纪律, orderWord(D.纪律)) + "</div>";
  var CREW_TABS = [["ward", "病情", "Sick Bay"], ["fetes", "文娱", "Pastimes"]];
  function crewPage(D) {
    const tab2 = CREW_TABS.some((t) => t[0] === ui2.crewTab) ? ui2.crewTab : "ward", fetes = tab2 === "fetes";
    const last = fetes ? ["近期", D.近期活动.名称, D.近期活动.日期] : ["近期谈心", D.近期谈心.对象, D.近期谈心.日期];
    return '<div class="exp-pg exp-pg-crew' + (fetes ? " exp-crew-fetes" : "") + '">' + head("The Crew", "船员") + '<div class="exp-ship-top exp-life-top">' + tabBar(CREW_TABS, tab2, "crewtab") + '<div class="exp-life-side">' + (last[1] && last[2] ? '<span class="exp-note">' + last[0] + "　" + h5(last[1]) + "<i>　" + h5(last[2]) + "</i></span>" : "") + "</div></div>" + (fetes ? moodView(D) + fetesView(D) : wardView(D)) + "</div>";
  }
  var techPage = () => '<div class="exp-pg exp-pg-tech exp-pg-soon">' + head("Science", "科技") + '<div class="exp-ship-top">' + tabBar(TECH_TABS, ui2.techTab, "techtab") + "</div>" + SOON + "</div>";
  function relTracks(rel) {
    const love = REL_LOVE.includes(rel);
    const track = (label, list, done) => '<div class="exp-rel-row"><span>' + label + '</span><p style="--n:' + list.length + '">' + list.map((x, i) => '<i class="' + (x === rel ? "exp-cur" + (REL_BAD.includes(x) ? " exp-bad" : "") : i < Math.max(done, list.indexOf(rel)) ? "exp-past" : "") + '">' + x + "</i>").join("") + "</p></div>";
    return '<div class="exp-rel">' + track("共事", REL_WORK, love ? 2 : 0) + track("倾心", REL_LOVE, 0) + (REL_BAD.includes(rel) ? track("嫌隙", REL_BAD, 0) : "") + "</div>";
  }
  function castPage(D) {
    if (!castOf(ui2.cast)) ui2.cast = CAST[0].key;
    const c = castOf(ui2.cast), S = D.女主[c.key], unknown = S.关系 === REL_UNMET, gone = S.状况 === "已故";
    const look = unknown ? 0 : ui2.look[c.key] || 0;
    const artKey = "cast/" + c.key + "-" + (look + 1), hasPic = ART.has(artKey);
    const stLv = Math.max(0, HEALTH.indexOf(S.状况));
    return '<div class="exp-pg exp-pg-cast">' + head("The Dossiers", "角色") + '<div class="exp-ship-top"><div class="exp-tabs exp-cast-tabs">' + CAST.map((x) => '<button class="' + (x.key === c.key ? "exp-cur" : "") + (D.女主[x.key].状况 === "已故" ? " exp-gone" : "") + '" data-cast="' + x.key + '">' + x.key + "<i>" + x.en.split(" ").pop() + "</i></button>").join("") + '</div></div><div class="exp-cast"><div class="exp-cast-in"' + zone(c.key) + '><div class="exp-figure"><div class="exp-portrait' + (hasPic ? " exp-zoom" : "") + '"' + zone(artKey) + (hasPic ? ' data-lb="' + artKey + '"' : "") + ">" + art(artKey, "2 / 3", c.key + (unknown ? "" : "　" + LOOKS[look]), gone ? "exp-gone" : "") + "</div>" + (unknown ? "" : '<div class="exp-looks">' + LOOKS.map((x, i) => '<button class="' + (i === look ? "exp-cur" : "") + '" data-look="' + i + '">' + x + "</button>").join("") + "</div>") + '</div><div class="exp-file">' + (unknown ? '<div class="exp-file-head"><div class="exp-eyebrow">Hearsay</div><h2>' + c.key + '</h2><div class="exp-post">传闻</div></div><p class="exp-bio">' + c.rumor + '</p><div class="exp-file-foot">' + cap3("Standing", "关系") + '<p class="exp-note">尚未结识</p></div>' : '<div class="exp-file-head"><div class="exp-eyebrow">' + c.en + "</div><h2>" + c.name + '</h2><div class="exp-post">' + postOf(c, D) + '</div></div><p class="exp-bio">' + c.bio + '</p><div class="exp-file-foot"><div class="exp-cast-meta"><span><em>状况</em><b class="exp-cst' + stLv + '">' + h5(S.状况) + "</b></span>" + (gone ? "" : '<span><em>心神</em><b class="exp-md' + mindLv(S.心神) + '">' + S.心神 + "</b></span>") + "<span><em>所在</em><b>" + h5(S.所在 || "—") + "</b></span></div>" + cap3("Standing", "关系") + relTracks(S.关系) + "</div>") + "</div></div></div></div>";
  }
  function helpPage() {
    const n = HELP.length, i = Math.max(0, Math.min(n - 1, ui2.help)), P2 = HELP[i];
    const sec2 = (s) => '<div class="exp-book-sec"><h4>' + h5(s.head) + "</h4>" + (s.text ? [].concat(s.text).map((t) => "<p>" + h5(t) + "</p>").join("") : "") + (s.items ? '<ul class="exp-book-list">' + s.items.map(([k2, v]) => "<li>" + (k2 ? "<b>" + h5(k2) + "</b>" : "") + h5(v) + "</li>").join("") + "</ul>" : "") + "</div>";
    const body = (P2.lead ? '<p class="exp-book-lead">' + h5(P2.lead) + "</p>" : "") + (P2.sections ? P2.sections.map(sec2).join("") : "") + (i === 0 ? '<div class="exp-book-map"><h4>各页目录</h4>' + HELP_LAYERS.map(([layer, keys]) => '<div class="exp-book-row"><i>' + layer + "</i><div>" + keys.map((k2) => '<button data-help="' + HELP.findIndex((x) => x.key === k2) + '">' + k2 + "</button>").join("") + "</div></div>").join("") + '<p class="exp-book-hint">点选目录可翻至对应说明，也可使用页底按钮或键盘左右方向键翻页。</p></div>' : "") + (P2.at ? '<div class="exp-book-at"><i>操作入口</i><span>' + h5(P2.at) + "</span></div>" : "");
    const step = (d, label) => {
      const to = (i + d + n) % n;
      return '<button class="exp-do" data-help="' + to + '">' + label + "<span>" + HELP[to].title + "</span></button>";
    };
    return '<div class="exp-pg exp-pg-help">' + head("Handbook", "游玩手册") + '<div class="exp-book-top"><span class="exp-eyebrow"' + zone(P2.en) + ">" + P2.en + '</span><div class="exp-book-jump"><button class="exp-book-no' + (ui2.helpMenu ? " exp-open" : "") + '" data-help-menu>' + (i + 1) + " / " + n + '<i class="exp-chev"></i></button>' + (ui2.helpMenu ? '<div class="exp-book-menu"' + zone("menu") + ">" + HELP.map((x, k2) => '<button class="' + (k2 === i ? "exp-cur" : "") + '" data-help="' + k2 + '"><i>' + String(k2 + 1).padStart(2, "0") + "</i><b>" + x.title + "</b><em>" + x.layer + "</em></button>").join("") + "</div>" : "") + '</div></div><div class="exp-book-wrap"><div class="exp-book"' + zone("help" + i) + '><div class="exp-book-in"><h3>' + P2.title + "</h3>" + body + '</div></div><button class="exp-book-more" data-help-down>继续</button></div><div class="exp-book-foot">' + step(-1, "上一页") + '<div class="exp-book-dots">' + HELP.map((x, k2) => '<button class="' + (k2 === i ? "exp-cur" : "") + '" data-help="' + k2 + '" title="' + x.title + '"></button>').join("") + "</div>" + step(1, "下一页") + "</div></div>";
  }
  var helpBook = () => {
    const pg = pageEl("help");
    return pg && pg.querySelector(".exp-book:not([data-ghost])");
  };
  function resetHelpScroll() {
    const b = helpBook();
    if (b) b.scrollTop = 0;
  }
  function markHelpMore() {
    const b = helpBook();
    if (b && b.parentNode) b.parentNode.classList.toggle("exp-has-more", b.scrollHeight - b.scrollTop - b.clientHeight > 12);
  }
  var helpWatched = /* @__PURE__ */ new WeakSet();
  function watchHelp(el) {
    if (!helpWatched.has(el)) {
      helpWatched.add(el);
      el.addEventListener("scroll", markHelpMore, true);
      if (window.ResizeObserver) new window.ResizeObserver(markHelpMore).observe(el);
    }
    markHelpMore();
    setTimeout(markHelpMore, 450);
  }
  function goHelp(to) {
    ui2.help = to;
    ui2.helpMenu = false;
    renderPage("help");
    resetHelpScroll();
    markHelpMore();
  }
  function flipHelp(d) {
    goHelp((ui2.help + d + HELP.length) % HELP.length);
    return true;
  }
  var helpMenuOpen = () => ui2.helpMenu && currentPage() === "help";
  function closeHelpMenu() {
    ui2.helpMenu = false;
    renderPage("help");
  }
  function centerCastTab(el) {
    const bar = el.querySelector(".exp-cast-tabs"), cur = bar && bar.querySelector(".exp-cur");
    if (cur && bar.scrollWidth > bar.clientWidth) bar.scrollLeft += cur.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - cur.offsetWidth) / 2;
  }
  var PAGES2 = { chart: null, ship: shipPage, cast: castPage, stores: storesPage, crew: crewPage, council: councilPage, tech: techPage, help: helpPage };
  var PAGE_KEYS = Object.keys(PAGES2);
  var drawn3 = /* @__PURE__ */ new WeakMap();
  function renderPage(key, soft = true) {
    const el = pageEl(key), fn = PAGES2[key];
    if (!el || !(key in PAGES2)) return;
    const D = readStat();
    if (key === "chart" && !D._empty) {
      try {
        renderChart(el, D);
      } catch (e) {
        console.warn("[航海日志] chart 页渲染失败", e);
      }
      return;
    }
    let html;
    try {
      html = D._empty && key !== "help" ? '<div class="exp-pg exp-pg-empty">' + head("The Franklin Expedition", "尚未启程") + "</div>" : fn(D);
    } catch (e) {
      console.warn("[航海日志] " + key + " 页渲染失败", e);
      return;
    }
    if (drawn3.get(el) === html && el.firstChild) return;
    drawn3.set(el, html);
    morphInto(el, html, soft);
    rollNumbers(el, "page");
    if (key === "cast") centerCastTab(el);
    if (key === "help") watchHelp(el);
  }
  var renderCurrentPage = () => {
    if (currentPage() in PAGES2) renderPage(currentPage());
  };
  var ENTER_MS = 950;
  var entering = /* @__PURE__ */ new WeakMap();
  function enterPage(key) {
    ui2.helpMenu = false;
    renderPage(key, false);
    const el = pageEl(key);
    if (!el || !(key in PAGES2)) return;
    el.scrollTop = 0;
    el.classList.remove("exp-enter");
    void el.offsetWidth;
    el.classList.add("exp-enter");
    const turn2 = (entering.get(el) || 0) + 1;
    entering.set(el, turn2);
    setTimeout(() => {
      if (entering.get(el) === turn2) el.classList.remove("exp-enter");
    }, ENTER_MS);
  }
  function openCast(key) {
    ui2.cast = key;
    if (currentPage() === "cast") renderPage("cast");
    else switchPage("cast");
  }
  var openLb = () => shellRoot().querySelector(".exp-lb:not(.exp-out)");
  function closeLightbox() {
    const lb = openLb();
    fadeOut(lb, 180);
    return !!lb;
  }
  var lightboxOpen = () => !!openLb();
  function openLightbox(key, gone) {
    closeLightbox();
    const wide = key.startsWith("scene/"), sq = key.startsWith("crew/");
    shellRoot().insertAdjacentHTML("beforeend", '<div class="exp-lb' + (wide ? " exp-wide" : sq ? " exp-sq" : "") + '">' + art(key, wide ? "16 / 9" : sq ? "1 / 1" : "2 / 3", key, gone ? "exp-gone" : "") + "</div>");
  }
  function onPageClick(e) {
    const t = e.target;
    if (t.closest(".exp-lb")) {
      closeLightbox();
      return true;
    }
    const pick = (sel) => t.closest(sel);
    let el;
    if (el = pick("[data-fill]")) {
      if (el.dataset.fill && !busy()) {
        closeSite();
        fillInput(el.dataset.fill);
        switchPage("story");
      }
      return true;
    }
    if (el = pick("[data-cast]")) {
      openCast(el.dataset.cast);
      return true;
    }
    if (el = pick("[data-zoom]")) {
      zoomChart(el.dataset.zoom);
      return true;
    }
    if (el = pick("[data-site]")) {
      openSite(el.dataset.site, readStat());
      return true;
    }
    if (pick("[data-site-close]") || pick(".exp-map-view")) {
      closeSite();
      return true;
    }
    if (ui2.helpMenu && !pick(".exp-book-jump")) {
      ui2.helpMenu = false;
      renderPage("help");
    }
    if (pick("[data-help-menu]")) {
      ui2.helpMenu = !ui2.helpMenu;
      renderPage("help");
      return true;
    }
    if (el = pick("[data-help]")) {
      goHelp(+el.dataset.help);
      return true;
    }
    if (pick("[data-help-down]")) {
      const b = helpBook();
      if (b) {
        if (b.scrollBy) b.scrollBy({ top: b.clientHeight * 0.8, behavior: "smooth" });
        else b.scrollTop += b.clientHeight * 0.8;
      }
      return true;
    }
    if (el = pick("[data-ship]")) {
      ui2.ship = el.dataset.ship;
      renderPage("ship");
      return true;
    }
    if (el = pick("[data-shiptab]")) {
      ui2.shipTab = el.dataset.shiptab;
      renderPage("ship");
      return true;
    }
    if (el = pick("[data-room]")) {
      ui2.room = el.dataset.room;
      renderPage("ship");
      return true;
    }
    if (el = pick("[data-pol]")) {
      const [key, v] = el.dataset.pol.split("|");
      if (ui2.pend[key] === v || readStat().政令[key] === v) delete ui2.pend[key];
      else ui2.pend[key] = v;
      renderPage("council");
      return true;
    }
    if (el = pick("[data-storetab]")) {
      ui2.storeTab = el.dataset.storetab;
      renderPage("stores");
      return true;
    }
    if (el = pick("[data-stock]")) {
      ui2.stock = el.dataset.stock;
      renderPage("stores");
      return true;
    }
    if (el = pick("[data-sign]")) {
      sign(el.dataset.sign);
      renderPage("council");
      return true;
    }
    if (el = pick("[data-fete]")) {
      hold(el.dataset.fete);
      return true;
    }
    if (el = pick("[data-counciltab]")) {
      ui2.councilTab = el.dataset.counciltab;
      renderPage("council");
      return true;
    }
    if (el = pick("[data-mind]")) {
      ui2.mind = el.dataset.mind;
      renderPage("crew");
      return true;
    }
    if (el = pick("[data-crewtab]")) {
      ui2.crewTab = el.dataset.crewtab;
      renderPage("crew");
      return true;
    }
    if (el = pick("[data-techtab]")) {
      ui2.techTab = el.dataset.techtab;
      renderPage("tech");
      return true;
    }
    if (el = pick("[data-soothe]")) {
      soothe(el.dataset.soothe);
      return true;
    }
    if (el = pick("[data-look]")) {
      ui2.look[ui2.cast] = +el.dataset.look;
      renderPage("cast");
      return true;
    }
    if (el = pick("[data-lb]")) {
      openLightbox(el.dataset.lb, el.classList.contains("exp-gone") || !!el.querySelector(".exp-gone"));
      return true;
    }
    return false;
  }

  // src/story.js
  var h6 = escapeHtml;
  var ROMAN2 = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  function lastOptions() {
    const last = safeLastMessageId();
    const m = last != null ? readFloor(last) : null;
    return m && m.role !== "user" ? extractOptions2(m.message) : [];
  }
  var FX_MS = 1e3;
  var shown3;
  var fxAt = 0;
  function dropOptionFx() {
    shown3 = void 0;
    fxAt = 0;
  }
  function tailHtml() {
    const opts = lastOptions();
    if (!opts.length) return "";
    const sig2 = safeLastMessageId() + "\n" + opts.join("\n");
    if (shown3 !== void 0 && sig2 !== shown3) fxAt = Date.now();
    shown3 = sig2;
    const age = Date.now() - fxAt, fx = age < FX_MS;
    return '<div class="exp-opts"><div class="exp-eyebrow">Your Course</div>' + opts.map((t, i) => '<button class="exp-opt' + (fx ? ' exp-in" style="--i:' + i + ";--t:-" + age + "ms" : "") + '" data-opt="' + i + '"><i>' + ROMAN2[i] + "</i><span>" + h6(t) + "</span></button>").join("") + "</div>";
  }
  function pickOption(i, byKey) {
    const opts = lastOptions(), text = opts[i];
    if (text == null || busy() || byKey && !draftFree(opts)) return false;
    fillInput(text);
    return true;
  }
  function onStoryClick(e) {
    const opt = e.target.closest("[data-opt]");
    if (opt) pickOption(+opt.dataset.opt);
  }
  var LOOSE_SCENE_RE = /(?:\*\*)?<(?:exp-)?scene>[\s"“”‘’「」『』]*([^<>\n"“”‘’「」『』]+?)[\s"“”‘’「」『』]*<\/(?:exp-)?scene>(?:\*\*)?[。.]?/gi;
  var tidyScenes = (s) => String(s || "").replace(LOOSE_SCENE_RE, "\n\n$1\n\n").replace(/<\/?(?:exp-)?scene>/gi, "").replace(/\u0001/g, "<exp-scene>").replace(/\u0002/g, "</exp-scene>").trim();
  var SCENE_RE = /^<(?:exp-)?scene>\s*([^<>]+?)\s*<\/(?:exp-)?scene>$/;
  var CUT_RE = /^-{3,}$/;
  function nearVars(mid) {
    for (let i = mid, last = safeLastMessageId(); i <= last; i++) {
      const v = floorVars2(i);
      if (v) return v;
    }
    return null;
  }
  function paraHtml(text, ctx) {
    const m = SCENE_RE.exec(text);
    if (m) {
      const name = m[1], key = sceneKey(name, readStat(ctx && ctx.mid != null ? nearVars(ctx.mid) : null)), has2 = !!artUrl(key);
      return '<div class="exp-scene' + (has2 ? ' exp-has" data-lb="' + h6(key) : "") + '">' + art(key, "16 / 9", name) + '<div class="exp-scene-cap"><div class="exp-eyebrow">' + h6(EN[name] || "") + "</div><b>" + h6(name) + "</b></div></div>";
    }
    if (CUT_RE.test(text)) return '<div class="exp-cut"></div>';
  }

  // src/card.js
  var THEMES = [["noir", "夜间"], ["ivory", "日间"]];
  var sideHtml = () => `
  <div class="exp-brand"><div class="exp-brand-t">${CARD_TITLE}</div><div class="exp-eyebrow">Franklin Expedition</div></div>
  <nav class="exp-nav">${NAV.map(([key, cn, en, locked]) => `<button data-goto="${key}"${locked ? ' class="exp-locked"' : ""}><b>${cn}</b><i>${en}</i></button>`).join("")}</nav>
  <div class="exp-side-foot">
    <button class="exp-nav-help" data-goto="help"><b>游玩手册</b><i>Handbook</i></button>
    <div class="exp-side-end"><button class="exp-leave" data-leave>返回酒馆</button>
      <button class="exp-theme" data-theme-flip title="切换主题"></button></div>
  </div>`;
  function applyLook() {
    const root4 = shellRoot();
    if (!root4) return;
    const saved = getPref("theme", "noir"), theme = THEMES.some((t) => t[0] === saved) ? saved : "noir";
    root4.dataset.theme = theme;
    nativeLook(theme);
    tintChart(theme);
    try {
      window.parent.dispatchEvent(new window.CustomEvent("exp-theme", { detail: theme }));
    } catch (e) {
    }
    root4.querySelectorAll("[data-theme-flip]").forEach((el) => {
      el.textContent = THEMES.find((t) => t[0] === theme)[1];
    });
  }
  function markNav2() {
    const btn = shellRoot() && shellRoot().querySelector('.exp-nav [data-goto="council"] b');
    if (!btn) return;
    const n = readStat().在议.length;
    if (n) btn.dataset.n = n;
    else delete btn.dataset.n;
  }
  var LEAVE_MS = 300;
  async function dimShell() {
    const root4 = shellRoot();
    if (!root4.animate) return;
    const dim = root4.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEAVE_MS, easing: "ease", fill: "forwards" });
    await new Promise((r) => setTimeout(r, LEAVE_MS));
    setTimeout(() => dim.cancel(), 100);
  }
  function mount2(root4) {
    mountGate(root4);
    watchCues(root4);
    applyLook();
    root4.addEventListener("click", (e) => {
      const t = e.target;
      if (t.closest("[data-theme-flip]")) {
        const at2 = THEMES.findIndex((x) => x[0] === shellRoot().dataset.theme);
        setPref("theme", THEMES[(at2 + 1) % THEMES.length][0]);
        applyLook();
        return;
      }
      if (t.closest("[data-leave]")) {
        closeShell();
        return;
      }
      onPageClick(e);
    });
  }
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || mode() !== "idle" || gateNeeded() || lightboxOpen()) return;
    const t = e.composedPath()[0];
    if (t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.isContentEditable)) return;
    if (currentPage() === "help") {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        flipHelp(e.key === "ArrowLeft" ? -1 : 1);
        e.preventDefault();
      }
      return;
    }
    if (currentPage() !== "story") return;
    const n = +e.key;
    if (n >= 1 && n <= 9 && pickOption(n - 1, true)) e.preventDefault();
  }
  var SKIPPED = "尚未选定启程之幕，请先从第 1 楼起删除全部楼层";
  function parseTurn(raw, ctx) {
    const r = packParse(raw, ctx);
    return ctx.role === "user" ? r : { ...r, main: tidyScenes(r.main) };
  }
  var BARS = '<i class="exp-bars"></i>';
  var config = {
    name: "航海日志",
    prefix: "exp",
    css: () => baseCss() + CARD_CSS,
    fonts: FONT_CSS,
    // MVU 逐楼累积变量，删除中间楼层会使其后各楼变量失效，仅允许从某楼连续删除至末楼
    deleteMode: "tail",
    tags: { content: "exp-content", options: "exp-options", keep: ["exp-scene", "scene"] },
    parse: (raw, ctx) => ctx.mid === 0 && isPanelText(raw) ? { thought: "", main: "" } : parseTurn(raw, ctx),
    layout: { side: sideHtml, top: topHtml, aside: asideHtml, asideOpen: true, pages: PAGE_KEYS, sideWidth: [200, 360], asideWidth: [260, 440], narrow: 1e3 },
    mount: mount2,
    onPage: (key, prev) => {
      if (prev === "story" && mode() === "deleting") setDelMode(false);
      if (prev === "chart") closeSite();
      enterPage(key);
    },
    entryButton: "航海日志",
    autoEnter: () => !gateNeeded(),
    nativeCss,
    nativeHead,
    nativeFoot,
    onNativeClick,
    render: () => {
      renderNow();
      renderCurrentPage();
      markNav2();
    },
    onVars: (after, before) => {
      flashNow(after, before);
      playMoment(after, before);
    },
    onInvalidate: (all) => {
      if (all) {
        dropOptionFx();
        applyLook();
      }
    },
    paraHtml,
    tailHtml,
    onStoryClick,
    onKey,
    thoughtHeadHtml: () => "思绪",
    thinkingHtml: () => '<span class="exp-dots"><i></i><i></i><i></i></span>',
    onEnter: () => {
      showGate();
      if (gateSkipped()) setStoryStatus(SKIPPED);
      titleCurtain();
    },
    onLeave: () => {
      closeLightbox();
      closeSite();
      return dimShell();
    },
    recheck: showGate,
    blockSend: () => {
      if (gateNeeded()) {
        showGate();
        return "请先选定登船的那一天";
      }
      return gateSkipped() ? SKIPPED : "";
    },
    escClosers: [{ isOpen: lightboxOpen, close: closeLightbox }, { isOpen: siteOpen, close: closeSite }, { isOpen: helpMenuOpen, close: closeHelpMenu }],
    text: {
      sendLabel: "发送",
      stopLabel: "停止",
      delLabel: "删楼",
      regenLabel: "重发",
      placeholder: "写下你的言行",
      jumpLabel: '<i class="exp-chev"></i>',
      editLabel: "修改",
      floorNo: (n) => "No. " + n,
      sideLabel: BARS,
      sideTopLabel: BARS,
      asideLabel: BARS,
      asideHint: "此刻",
      writing: "落笔中",
      thinking: "思索中",
      recording: "记入日志",
      stopped: "已停笔",
      stopping: "停笔中",
      noReply: "没有收到回复，可重发上一条",
      noBody: "回复中没有正文，可重发上一条",
      earlier: (n) => "更早还有 " + n + " 楼",
      renderFail: "航海日志未能翻开，请重新进入"
    }
  };

  // src/index.js
  defineCard(config);
  start(shellLine, nativeLine);
})();
