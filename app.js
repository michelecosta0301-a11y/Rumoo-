var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: !0 });
};

// rumo/js/db.js
var DB_NAME = "rumo-financas";
var STORES = ["categories", "incomes", "bills", "transactions", "cards", "purchases", "payments", "goals", "goalMoves", "kv"], DATA_STORES = STORES.filter((s) => s !== "kv"), DEFAULT_SETTINGS = {
  id: "settings",
  setupDone: !1,
  userName: "",
  theme: "auto",
  // auto | light | dark
  hideValues: !1,
  saturdayBusiness: !1,
  // sábado conta como dia útil?
  savingsPct: 10,
  // % de cada recebimento reservado nas projeções
  alertDays: 3,
  // avisar vencimentos com X dias de antecedência
  smallExpense: 30,
  // limite para "gastos pequenos"
  healthGood: 50,
  // comprometimento da renda: até X% = equilibrado
  healthWarn: 70,
  // acima de X% = crítico
  pinHash: null,
  pinSalt: null,
  lockMinutes: 5,
  notifications: !1,
  lastNotify: "",
  lastBackup: null,
  lastAutoRun: "",
  createdAt: null
}, state = {
  settings: { ...DEFAULT_SETTINGS },
  categories: [],
  incomes: [],
  bills: [],
  transactions: [],
  cards: [],
  purchases: [],
  payments: [],
  goals: [],
  goalMoves: []
}, db = null;
function req(r) {
  return new Promise((res, rej) => {
    r.onsuccess = () => res(r.result), r.onerror = () => rej(r.error);
  });
}
function openDB() {
  return new Promise((resolve, reject) => {
    let r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      let d = r.result;
      for (let s of STORES) d.objectStoreNames.contains(s) || d.createObjectStore(s, { keyPath: "id" });
    }, r.onsuccess = () => {
      db = r.result, resolve(db);
    }, r.onerror = () => reject(r.error), r.onblocked = () => reject(new Error("Banco de dados bloqueado. Feche outras abas do app."));
  });
}
var store = (name, mode = "readonly") => db.transaction(name, mode).objectStore(name);
async function loadAll() {
  for (let s of DATA_STORES) state[s] = await req(store(s).getAll());
  let kv = await req(store("kv").get("settings"));
  state.settings = { ...DEFAULT_SETTINGS, ...kv || {} };
}
async function save(name, obj) {
  obj.updatedAt = Date.now(), obj.createdAt || (obj.createdAt = Date.now()), await req(store(name, "readwrite").put(obj));
  let arr = state[name], i = arr.findIndex((x) => x.id === obj.id);
  return i >= 0 ? arr[i] = obj : arr.push(obj), obj;
}
async function saveMany(name, list) {
  if (!list.length) return;
  let tx = db.transaction(name, "readwrite"), os = tx.objectStore(name);
  for (let obj of list)
    obj.updatedAt = Date.now(), obj.createdAt || (obj.createdAt = Date.now()), os.put(obj);
  await new Promise((res, rej) => {
    tx.oncomplete = res, tx.onerror = () => rej(tx.error), tx.onabort = () => rej(tx.error);
  });
  for (let obj of list) {
    let arr = state[name], i = arr.findIndex((x) => x.id === obj.id);
    i >= 0 ? arr[i] = obj : arr.push(obj);
  }
}
async function remove(name, id) {
  await req(store(name, "readwrite").delete(id));
  let arr = state[name], i = arr.findIndex((x) => x.id === id);
  i >= 0 && arr.splice(i, 1);
}
async function saveSettings(patch = {}) {
  Object.assign(state.settings, patch), await req(store("kv", "readwrite").put(state.settings));
}
async function replaceAll(data) {
  let tx = db.transaction(STORES, "readwrite");
  for (let s of DATA_STORES) {
    let os = tx.objectStore(s);
    os.clear();
    for (let obj of data[s] || []) os.put(obj);
  }
  let kv = tx.objectStore("kv");
  kv.clear(), kv.put({ ...DEFAULT_SETTINGS, ...data.settings || {}, id: "settings" }), await new Promise((res, rej) => {
    tx.oncomplete = res, tx.onerror = () => rej(tx.error), tx.onabort = () => rej(tx.error);
  }), await loadAll();
}
function snapshot() {
  let out = { app: "rumo-financas", version: 1, exportedAt: (/* @__PURE__ */ new Date()).toISOString(), settings: { ...state.settings } };
  for (let s of DATA_STORES) out[s] = state[s].map((x) => ({ ...x }));
  return out;
}
async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist)
      return await navigator.storage.persisted() ? !0 : await navigator.storage.persist();
  } catch {
  }
  return !1;
}

// rumo/js/utils.js
var uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8), round2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100, sum = (arr, f = (x) => x) => round2(arr.reduce((a, x) => a + (Number(f(x)) || 0), 0)), fmtBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }), _hide = !1, setHideValues = (v) => {
  _hide = !!v;
}, isHidden = () => _hide, brlRaw = (v) => fmtBRL.format(round2(v || 0)), brl = (v) => _hide ? "R$ \u2022\u2022\u2022\u2022\u2022" : brlRaw(v), brlShort = (v) => {
  if (_hide) return "\u2022\u2022\u2022";
  let a = Math.abs(v || 0);
  return a >= 1e6 ? (v / 1e6).toFixed(1).replace(".", ",") + " mi" : a >= 1e4 ? (v / 1e3).toFixed(1).replace(".", ",") + " mil" : Math.round(v || 0).toLocaleString("pt-BR");
}, pct = (v, d = 0) => (isFinite(v) ? (v * 100).toFixed(d).replace(".", ",") : "0") + "%";
function parseMoney(input) {
  if (typeof input == "number") return round2(input);
  let s = String(input || "").trim();
  if (!s) return 0;
  let neg = !1;
  /^\(.*\)$/.test(s) && (neg = !0, s = s.slice(1, -1)), s = s.replace(/R\$|\s| /gi, ""), s.startsWith("-") && (neg = !0, s = s.slice(1)), s.endsWith("-") && (neg = !0, s = s.slice(0, -1)), s.startsWith("+") && (s = s.slice(1));
  let lc = s.lastIndexOf(","), ld = s.lastIndexOf(".");
  lc >= 0 && ld >= 0 ? lc > ld ? s = s.replace(/\./g, "").replace(",", ".") : s = s.replace(/,/g, "") : lc >= 0 ? s = s.replace(/\./g, "").replace(",", ".") : ld >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s) && (s = s.replace(/\./g, ""));
  let n = parseFloat(s);
  return isFinite(n) ? round2(neg ? -n : n) : NaN;
}
var moneyInput = (v) => v == null || v === "" ? "" : round2(v).toFixed(2).replace(".", ","), pad = (n) => String(n).padStart(2, "0"), toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, parseISO = (s) => {
  let [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d || 1);
}, today = () => toISO(/* @__PURE__ */ new Date()), monthKey = (iso) => iso.slice(0, 7), currentMonth = () => monthKey(today()), daysInMonth = (key) => {
  let [y, m] = key.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}, addMonths = (key, n) => {
  let [y, m] = key.split("-").map(Number), d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}, monthDiff = (a, b) => {
  let [ya, ma] = a.split("-").map(Number), [yb, mb] = b.split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma);
}, addDays = (iso, n) => {
  let d = parseISO(iso);
  return d.setDate(d.getDate() + n), toISO(d);
}, diffDays = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5), dateInMonth = (key, day) => `${key}-${pad(Math.min(Math.max(1, day), daysInMonth(key)))}`, lastDayOfMonth = (key) => `${key}-${pad(daysInMonth(key))}`, monthRange = (from, to) => {
  let out = [], k = from;
  for (; k <= to; )
    out.push(k), k = addMonths(k, 1);
  return out;
}, MESES = ["janeiro", "fevereiro", "mar\xE7o", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"], MESES_C = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"], WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "s\xE1b"];
var monthLabel = (key) => {
  let [y, m] = key.split("-").map(Number);
  return `${MESES[m - 1][0].toUpperCase()}${MESES[m - 1].slice(1)} ${y}`;
}, monthShort = (key) => {
  let [y, m] = key.split("-").map(Number);
  return `${MESES_C[m - 1]}/${String(y).slice(2)}`;
}, fmtDate = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "", fmtDay = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "", weekdayName = (iso) => WEEKDAYS[parseISO(iso).getDay()];
function easter(y) {
  let a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), month4 = Math.floor((h + l - 7 * m + 114) / 31), day = (h + l - 7 * m + 114) % 31 + 1;
  return new Date(y, month4 - 1, day);
}
var holidayCache = {};
function holidays(y) {
  if (holidayCache[y]) return holidayCache[y];
  let fixed = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "12-25"];
  y >= 2024 && fixed.push("11-20");
  let set = new Set(fixed.map((md) => `${y}-${md}`)), e = easter(y);
  return e.setDate(e.getDate() - 2), set.add(toISO(e)), holidayCache[y] = set, set;
}
function isBusinessDay(iso, saturdayCounts = !1) {
  let wd = parseISO(iso).getDay();
  return wd === 0 || wd === 6 && !saturdayCounts ? !1 : !holidays(+iso.slice(0, 4)).has(iso);
}
function nthBusinessDay(key, n, saturdayCounts = !1) {
  let count = 0, iso = `${key}-01`;
  for (let i = 0; i < 40; i++) {
    if (isBusinessDay(iso, saturdayCounts) && (count++, count === n))
      return iso;
    iso = addDays(iso, 1);
  }
  return lastDayOfMonth(key);
}
function adjustNonBusiness(iso, mode, saturdayCounts = !1) {
  if (!mode || mode === "manter") return iso;
  let d = iso, step = mode === "antecipar" ? -1 : 1;
  for (let i = 0; i < 10 && !isBusinessDay(d, saturdayCounts); i++) d = addDays(d, step);
  return d;
}
var esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), debounce = (fn, ms = 250) => {
  let t;
  return (...a) => {
    clearTimeout(t), t = setTimeout(() => fn(...a), ms);
  };
};
function download(filename, content, mime = "text/plain;charset=utf-8") {
  let blob = content instanceof Blob ? content : new Blob([content], { type: mime }), url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url, a.download = filename, document.body.appendChild(a), a.click(), setTimeout(() => {
    URL.revokeObjectURL(url), a.remove();
  }, 1500);
}
var normalize = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// rumo/js/finance.js
var S = () => state.settings, PRIORITIES = {
  essencial: { label: "Essencial", color: "var(--ok)" },
  necessario: { label: "Necess\xE1rio", color: "var(--info)" },
  dispensavel: { label: "Dispens\xE1vel", color: "var(--warn)" }
}, catById = (id) => state.categories.find((c) => c.id === id) || { id: "", name: "Sem categoria", icon: "\u2754", color: "#94a3b8", limit: 0 }, cardById = (id) => state.cards.find((c) => c.id === id), goalById = (id) => state.goals.find((g) => g.id === id), activeCards = () => state.cards.filter((c) => c.active !== !1), inRange = (key, start2, end) => (!start2 || key >= start2) && (!end || key <= end);
function incomeDate(inc, key) {
  let sat = S().saturdayBusiness;
  return inc.rule === "businessDay" ? nthBusinessDay(key, inc.day || 5, sat) : adjustNonBusiness(dateInMonth(key, inc.day || 1), inc.weekend, sat);
}
var incomeActiveIn = (inc, key) => inc.active !== !1 && inRange(key, inc.startMonth, inc.endMonth);
function incomeOccurrences(key) {
  let out = [];
  for (let inc of state.incomes) {
    if (!incomeActiveIn(inc, key)) continue;
    let expectedDate = incomeDate(inc, key), tx = state.transactions.find((t) => t.type === "receita" && t.incomeId === inc.id && t.refMonth === key);
    out.push({
      kind: "income",
      income: inc,
      refMonth: key,
      expectedDate,
      expected: inc.amount,
      date: tx ? tx.date : expectedDate,
      amount: tx ? tx.amount : inc.amount,
      received: !!(tx && tx.paid),
      tx
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
var expectedMonthlyIncome = (key) => sum(incomeOccurrences(key), (o) => o.amount), billActiveIn = (b, key) => b.active !== !1 && inRange(key, b.startMonth, b.endMonth);
function billOccurrences(key, method = "conta") {
  let out = [];
  for (let b of state.bills) {
    if ((b.method || "conta") !== method || !billActiveIn(b, key)) continue;
    let due = dateInMonth(key, b.day || 1), tx = state.transactions.find((t) => t.billId === b.id && t.refMonth === key);
    out.push({ kind: "bill", bill: b, refMonth: key, dueDate: due, date: tx ? tx.date : due, amount: tx ? tx.amount : b.amount, paid: !!(tx && tx.paid), tx });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
function invoiceKeyForDate(card, iso) {
  let key = monthKey(iso), d = +iso.slice(8, 10), closeDay = Math.min(card.closingDay, daysInMonth(key)), closeMonth = d < closeDay ? key : addMonths(key, 1);
  return card.dueDay > card.closingDay ? closeMonth : addMonths(closeMonth, 1);
}
var closingMonthOf = (card, invKey) => card.dueDay > card.closingDay ? invKey : addMonths(invKey, -1), closingDateOf = (card, invKey) => dateInMonth(closingMonthOf(card, invKey), card.closingDay), dueDateOf = (card, invKey) => dateInMonth(invKey, card.dueDay), openInvoiceKey = (card, iso = today()) => invoiceKeyForDate(card, iso), cardStartInvoice = (card) => card.startInvoice || "0000-00";
function installments(p) {
  let card = cardById(p.cardId);
  if (!card) return [];
  let n = Math.max(1, p.installments | 0), first = p.firstInvoice || invoiceKeyForDate(card, p.date), cents = Math.round(p.amount * 100), base = Math.floor(cents / n), rem = cents - base * n, purchaseMonth = monthKey(p.date);
  return Array.from({ length: n }, (_, i) => ({
    i: i + 1,
    n,
    amount: (base + (i < rem ? 1 : 0)) / 100,
    invKey: addMonths(first, i),
    competence: addMonths(purchaseMonth, i),
    purchase: p
  }));
}
function subscriptionCharges(card, invKey) {
  let out = [];
  for (let b of state.bills)
    if (!(b.method !== "cartao" || b.cardId !== card.id))
      for (let k = -2; k <= 1; k++) {
        let m = addMonths(invKey, k);
        if (!billActiveIn(b, m)) continue;
        let date = dateInMonth(m, b.day || 1);
        invoiceKeyForDate(card, date) === invKey && out.push({ kind: "sub", bill: b, date, amount: b.amount, description: b.description, categoryId: b.categoryId, priority: b.priority });
      }
  return out;
}
function invoiceItems(card, invKey) {
  if (invKey < cardStartInvoice(card)) return [];
  let items = [];
  for (let p of state.purchases)
    if (p.cardId === card.id)
      for (let ins of installments(p)) ins.invKey === invKey && items.push({ kind: "purchase", date: p.date, amount: ins.amount, description: p.description, categoryId: p.categoryId, priority: p.priority, i: ins.i, n: ins.n, purchase: p });
  return items.push(...subscriptionCharges(card, invKey)), items.sort((a, b) => a.date.localeCompare(b.date));
}
var invoicePaid = (card, invKey) => sum(state.payments.filter((p) => p.cardId === card.id && p.invKey === invKey), (p) => p.amount);
function invoiceInfo(card, invKey, todayISO = today()) {
  let items = invoiceItems(card, invKey), total = sum(items, (i) => i.amount), paid = invoicePaid(card, invKey), remaining = round2(Math.max(0, total - paid)), closeDate = closingDateOf(card, invKey), dueDate = dueDateOf(card, invKey), prevClose = closingDateOf(card, addMonths(invKey, -1)), status;
  return todayISO < prevClose ? status = "futura" : todayISO < closeDate ? status = "aberta" : total <= 4e-3 ? status = "zerada" : remaining <= 4e-3 ? status = "paga" : todayISO <= dueDate ? status = "fechada" : status = "vencida", status === "aberta" && total > 0 && remaining <= 4e-3 && (status = "paga"), { card, key: invKey, items, total, paid, remaining, closeDate, dueDate, status };
}
var STATUS_LABEL = { futura: "Futura", aberta: "Aberta", zerada: "Sem gastos", paga: "Paga", fechada: "Fechada", vencida: "Vencida" };
function lastInvoiceKey(card) {
  let last = openInvoiceKey(card);
  for (let p of state.purchases) if (p.cardId === card.id) {
    let ins = installments(p);
    ins.length && ins[ins.length - 1].invKey > last && (last = ins[ins.length - 1].invKey);
  }
  return last;
}
function firstInvoiceKey(card) {
  let first = openInvoiceKey(card);
  for (let p of state.purchases) if (p.cardId === card.id) {
    let ins = installments(p);
    ins.length && ins[0].invKey < first && (first = ins[0].invKey);
  }
  for (let pay of state.payments) pay.cardId === card.id && pay.invKey < first && (first = pay.invKey);
  return first < cardStartInvoice(card) ? cardStartInvoice(card) : first;
}
function cardUsage(card) {
  let t = today(), used = 0;
  for (let key of monthRange(firstInvoiceKey(card), lastInvoiceKey(card))) {
    if (key < cardStartInvoice(card)) continue;
    let items = invoiceItems(card, key).filter((i) => i.kind === "purchase" || i.date <= t), rem = sum(items, (i) => i.amount) - invoicePaid(card, key);
    rem > 0 && (used += rem);
  }
  return used = round2(used), { used, available: round2((card.limit || 0) - used), pct: card.limit ? used / card.limit : 0 };
}
function cardInvoices(card, back = 3, ahead = 12) {
  let open = openInvoiceKey(card), start2 = addMonths(open, -back) < cardStartInvoice(card) ? cardStartInvoice(card) : addMonths(open, -back);
  return monthRange(start2, addMonths(open, ahead - 1)).map((k) => invoiceInfo(card, k));
}
function cardSummary(card) {
  let open = invoiceInfo(card, openInvoiceKey(card)), toPay = null;
  for (let k of monthRange(firstInvoiceKey(card), open.key)) {
    let inf = invoiceInfo(card, k);
    if ((inf.status === "fechada" || inf.status === "vencida") && inf.remaining > 0) {
      toPay = inf;
      break;
    }
  }
  return { open, toPay, usage: cardUsage(card) };
}
function invoicesDueInMonth(key) {
  return activeCards().map((c) => invoiceInfo(c, key)).filter((i) => i.total > 0);
}
function accountBalance(upTo = null) {
  let b = 0;
  for (let t of state.transactions)
    t.paid && (upTo && t.date > upTo || (t.type === "receita" ? b += t.amount : t.type === "despesa" ? b -= t.amount : t.type === "ajuste" && (b += t.amount)));
  for (let p of state.payments)
    upTo && p.date > upTo || (b -= p.amount);
  return round2(b);
}
var goalAccum = (goalId, upTo = null) => sum(state.goalMoves.filter((m) => m.goalId === goalId && (!upTo || m.date <= upTo)), (m) => m.amount), totalReserved = (upTo = null) => sum(state.goals, (g) => Math.max(0, goalAccum(g.id, upTo))), freeBalance = () => round2(accountBalance() - totalReserved());
function cardDebt(upTo = today()) {
  let debt = 0;
  for (let c of state.cards) {
    let start2 = cardStartInvoice(c);
    for (let p of state.purchases) p.cardId === c.id && p.date <= upTo && (debt += sum(installments(p).filter((i) => i.invKey >= start2), (i) => i.amount));
    for (let b of state.bills) {
      if (b.method !== "cartao" || b.cardId !== c.id) continue;
      let from = b.startMonth || monthKey(upTo);
      for (let m of monthRange(from, monthKey(upTo))) {
        if (!billActiveIn(b, m)) continue;
        let d = dateInMonth(m, b.day || 1);
        d <= upTo && invoiceKeyForDate(c, d) >= start2 && (debt += b.amount);
      }
    }
    for (let pay of state.payments) pay.cardId === c.id && pay.date <= upTo && (debt -= pay.amount);
  }
  return round2(Math.max(0, debt));
}
var netWorth = (upTo = today()) => round2(accountBalance(upTo) - cardDebt(upTo));
function expensesInMonth(key, { realized = !0 } = {}) {
  let t = today(), items = [];
  for (let tx of state.transactions)
    tx.type !== "despesa" || monthKey(tx.date) !== key || realized && !tx.paid || items.push({ source: "conta", date: tx.date, amount: tx.amount, description: tx.description, categoryId: tx.categoryId, priority: tx.priority, ref: tx, recurring: !!tx.billId, paid: tx.paid });
  if (!realized)
    for (let o of billOccurrences(key, "conta")) o.tx || items.push({ source: "conta", date: o.date, amount: o.amount, description: o.bill.description, categoryId: o.bill.categoryId, priority: o.bill.priority, ref: o, recurring: !0, paid: !1, virtual: !0 });
  for (let p of state.purchases) {
    let card = cardById(p.cardId);
    if (card)
      for (let ins of installments(p))
        ins.competence !== key || ins.invKey < cardStartInvoice(card) || items.push({ source: "cartao", date: ins.i === 1 ? p.date : `${key}-01`, amount: ins.amount, description: p.description + (ins.n > 1 ? ` (${ins.i}/${ins.n})` : ""), categoryId: p.categoryId, priority: p.priority, ref: p, recurring: !1, installment: ins.n > 1, paid: !0 });
  }
  for (let b of state.bills) {
    if (b.method !== "cartao" || !billActiveIn(b, key)) continue;
    let d = dateInMonth(key, b.day || 1);
    realized && d > t || items.push({ source: "cartao", date: d, amount: b.amount, description: b.description, categoryId: b.categoryId, priority: b.priority, ref: b, recurring: !0, paid: d <= t, virtual: !0 });
  }
  return items.sort((a, b) => b.date.localeCompare(a.date));
}
var incomeReceivedInMonth = (key) => sum(state.transactions.filter((t) => t.type === "receita" && t.paid && monthKey(t.date) === key), (t) => t.amount);
function byCategory(items) {
  let map = /* @__PURE__ */ new Map();
  for (let it of items) map.set(it.categoryId || "", round2((map.get(it.categoryId || "") || 0) + it.amount));
  return [...map.entries()].map(([id, total]) => ({ cat: catById(id), id, total })).sort((a, b) => b.total - a.total);
}
function byPriority(items) {
  let r = { essencial: 0, necessario: 0, dispensavel: 0 };
  for (let it of items) r[it.priority || "necessario"] = round2((r[it.priority || "necessario"] || 0) + it.amount);
  return r;
}
function monthSummary(key) {
  let exp = expensesInMonth(key, { realized: !0 }), income = incomeReceivedInMonth(key), expenses = sum(exp, (e) => e.amount), saved = round2(income - expenses);
  return { key, income, expenses, saved, rate: income > 0 ? saved / income : 0, items: exp };
}
function averages(n = 3) {
  let cur = currentMonth(), months = [];
  for (let i = 1; i <= n; i++) {
    let k = addMonths(cur, -i);
    if (S().createdAt) {
      let created = toISO(new Date(S().createdAt));
      if (k < monthKey(created) || k === monthKey(created) && +created.slice(8, 10) > 3) break;
    }
    months.push(k);
  }
  let base = months, partial = !1;
  months.length || (base = [cur], partial = !0);
  let res = { months: base, partial, total: 0, varConta: 0, varCartao: 0, byCat: {} };
  for (let k of base)
    for (let e of expensesInMonth(k))
      res.total += e.amount, res.byCat[e.categoryId || ""] = (res.byCat[e.categoryId || ""] || 0) + e.amount, !e.recurring && !e.installment && (e.source === "conta" ? res.varConta += e.amount : res.varCartao += e.amount);
  let div = base.length;
  if (partial) {
    let t = today(), from = `${cur}-01`, created = S().createdAt ? toISO(new Date(S().createdAt)) : from;
    created > from && (from = created);
    let elapsed = Math.max(7, diffDays(from, t) + 1);
    div = Math.min(1, elapsed / daysInMonth(cur)), res.days = elapsed;
  }
  res.div = div, res.total = round2(res.total / div), res.varConta = round2(res.varConta / div), res.varCartao = round2(res.varCartao / div);
  for (let k in res.byCat) res.byCat[k] = round2(res.byCat[k] / div);
  return res;
}
function avgDailyVariable() {
  let t = today(), from = addDays(t, -30), startApp = S().createdAt ? toISO(new Date(S().createdAt)) : from, realFrom = startApp > from ? startApp : from, days = Math.max(7, diffDays(realFrom, t) + 1), total = sum(state.transactions.filter((x) => x.type === "despesa" && x.paid && !x.billId && x.date >= realFrom && x.date <= t), (x) => x.amount);
  return { perDay: round2(total / days), total, days, from: realFrom };
}
function upcomingEvents(from, to, { withSavings = !0 } = {}) {
  let ev = [], cur = monthKey(from), months = monthRange(addMonths(cur, -1), monthKey(to));
  for (let key of months) {
    if (key >= cur)
      for (let o of incomeOccurrences(key)) {
        if (o.received) continue;
        let d = o.expectedDate, late = !1;
        if (d < from) {
          if (key !== cur) continue;
          d = from, late = !0;
        }
        d > to || (ev.push({ date: d, amount: o.amount, kind: "receita", label: o.income.name, late, ref: o }), withSavings && S().savingsPct > 0 && ev.push({ date: d, amount: -round2(o.amount * S().savingsPct / 100), kind: "poupanca", label: `Reserva planejada (${S().savingsPct}% de ${o.income.name})`, ref: o }));
      }
    for (let o of billOccurrences(key, "conta")) {
      if (o.paid) continue;
      let d = o.date, late = !1;
      d < from && (d = from, late = !0), !(d > to) && ev.push({ date: d, amount: -o.amount, kind: "conta", label: o.bill.description, late, ref: o });
    }
  }
  for (let t of state.transactions) {
    if (t.paid || t.billId || t.incomeId || t.type !== "despesa" && t.type !== "receita") continue;
    let d = t.date, late = !1;
    d < from && (d = from, late = !0), !(d > to) && ev.push({ date: d, amount: t.type === "despesa" ? -t.amount : t.amount, kind: t.type === "despesa" ? "conta" : "receita", label: t.description, late, ref: t });
  }
  for (let c of activeCards())
    for (let key of monthRange(firstInvoiceKey(c), addMonths(monthKey(to), 1))) {
      let inf = invoiceInfo(c, key);
      if (inf.remaining <= 0) continue;
      let d = inf.dueDate, late = !1;
      d < from && (d = from, late = !0), !(d > to) && ev.push({ date: d, amount: -inf.remaining, kind: "fatura", label: `Fatura ${c.name}`, late, ref: inf });
    }
  let order = { receita: 0, poupanca: 1, conta: 2, fatura: 3 };
  return ev.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind]);
}
function nextIncomes(fromISO, count = 2) {
  let out = [], key = monthKey(fromISO);
  for (let i = 0; i < 4 && out.length < count; i++, key = addMonths(key, 1))
    for (let o of incomeOccurrences(key)) !o.received && o.expectedDate > fromISO && out.push(o);
  return out.sort((a, b) => a.expectedDate.localeCompare(b.expectedDate)).slice(0, count);
}
function safeToSpend(extraEvents = []) {
  let t = today(), [n1, n2] = nextIncomes(t, 2), nextDate = n1 ? n1.expectedDate : addDays(t, 30), horizon = n2 ? addDays(n2.expectedDate, -1) : addDays(nextDate, 30), free = freeBalance(), events = upcomingEvents(t, horizon).concat(extraEvents).sort((a, b) => a.date.localeCompare(b.date)), run = free, min = free, minDate = t, firstNegative = null, beforeOut = 0, beforeIn = 0;
  for (let e of events)
    run = round2(run + e.amount), e.date < nextDate && (e.amount < 0 ? beforeOut += -e.amount : beforeIn += e.amount), run < min && (min = run, minDate = e.date), run < 0 && !firstNegative && (firstNegative = e.date);
  beforeOut = round2(beforeOut), beforeIn = round2(beforeIn);
  let untilNext = round2(free + beforeIn - beforeOut), safe = round2(min), extraReserve = round2(Math.max(0, untilNext - safe)), days = Math.max(1, diffDays(t, nextDate)), daily = safe > 0 ? round2(safe / days) : 0, weekly = round2(Math.min(safe > 0 ? safe : 0, daily * 7));
  return { today: t, next: n1, nextDate, horizon, free, events, beforeIn, beforeOut, untilNext, extraReserve, safe, min, minDate, firstNegative, days, daily, weekly };
}
function monthEndForecast() {
  let t = today(), key = monthKey(t), end = lastDayOfMonth(key), evs = upcomingEvents(t, end, { withSavings: !1 }), balance = accountBalance(), incomes = sum(evs.filter((e) => e.amount > 0), (e) => e.amount), bills = sum(evs.filter((e) => e.amount < 0), (e) => -e.amount), daysLeft = Math.max(0, diffDays(t, end)), avg = avgDailyVariable(), variable = round2(avg.perDay * daysLeft), forecast = round2(balance + incomes - bills - variable);
  return { balance, incomes, bills, variable, daysLeft, avg, forecast, end, events: evs };
}
function commitment(key = currentMonth()) {
  let income = expectedMonthlyIncome(key), fixed = sum(billOccurrences(key, "conta"), (o) => o.amount), invoices = sum(invoicesDueInMonth(key), (i) => i.total), committed = round2(fixed + invoices);
  return { key, income, fixed, invoices, committed, ratio: income > 0 ? committed / income : committed > 0 ? 9.99 : 0 };
}
function healthLevel(ratio) {
  return ratio * 100 > S().healthWarn ? "crit" : ratio * 100 > S().healthGood ? "warn" : "ok";
}
function goalInfo(g) {
  let acc = goalAccum(g.id), target = g.target || 0, remaining = round2(Math.max(0, target - acc)), pctDone = target > 0 ? Math.min(1, acc / target) : 0, cur = currentMonth(), deadlineKey = g.deadline ? g.deadline.slice(0, 7) : null, monthsLeft = deadlineKey ? Math.max(1, monthDiff(cur, deadlineKey) + (today() <= lastDayOfMonth(cur), 0)) : null, monthlyNeeded = monthsLeft ? round2(remaining / monthsLeft) : null, from = addMonths(cur, -2) + "-01", moves = state.goalMoves.filter((m) => m.goalId === g.id), firstMove = moves.reduce((a, m) => !a || m.date < a ? m.date : a, null), monthsSpan = 3;
  firstMove && firstMove >= from && (monthsSpan = Math.max(1, monthDiff(monthKey(firstMove), cur) + 1));
  let recent = sum(moves.filter((m) => m.date >= from), (m) => m.amount), avgMonthly = round2(Math.max(0, recent / monthsSpan)), projection = null, projMonths = null;
  remaining <= 0 ? projection = "done" : avgMonthly > 0 && (projMonths = Math.ceil(remaining / avgMonthly), projection = addMonths(cur, projMonths));
  let status = "neutro";
  return remaining <= 0 ? status = "concluida" : deadlineKey && projection && projection !== "done" ? status = projection <= deadlineKey ? "no-prazo" : "atrasada" : deadlineKey && !projection && (status = "sem-aportes"), { goal: g, acc, target, remaining, pct: pctDone, monthsLeft, monthlyNeeded, avgMonthly, projection, projMonths, status, deadlineKey };
}
function projectMonths(n = 12, extra = {}) {
  let cur = currentMonth(), t = today(), avg = averages(3), dailyVar = avgDailyVariable(), rows = [], run = freeBalance(), savePct = S().savingsPct / 100;
  for (let i = 0; i < n; i++) {
    let key = addMonths(cur, i), receitas, fixas, faturas, variavel, outros = 0, invAdd = extra.invoiceAdds && extra.invoiceAdds[key] || 0, accAdd = extra.accountAdds && extra.accountAdds[key] || 0;
    if (i === 0) {
      let evs = upcomingEvents(t, lastDayOfMonth(key), { withSavings: !1 });
      receitas = sum(evs.filter((e) => e.kind === "receita"), (e) => e.amount), fixas = sum(evs.filter((e) => e.kind === "conta"), (e) => -e.amount), faturas = sum(evs.filter((e) => e.kind === "fatura"), (e) => -e.amount), variavel = round2(dailyVar.perDay * Math.max(0, diffDays(t, lastDayOfMonth(key))));
    } else {
      receitas = expectedMonthlyIncome(key), fixas = sum(billOccurrences(key, "conta"), (o) => o.amount), faturas = sum(invoicesDueInMonth(key), (x) => x.remaining);
      let cardVarFactor = i === 1 ? Math.max(0, diffDays(t, lastDayOfMonth(cur))) / daysInMonth(cur) : 1;
      faturas = round2(faturas + avg.varCartao * cardVarFactor), variavel = avg.varConta;
    }
    faturas = round2(faturas + invAdd), outros = round2(accAdd);
    let poupanca = round2(receitas * savePct), start2 = run, sobra = round2(receitas - fixas - faturas - variavel - outros);
    run = round2(run + sobra - poupanca);
    let ratio = receitas > 0 ? (fixas + faturas) / receitas : 0;
    rows.push({ key, start: start2, receitas, fixas, faturas, variavel, outros, poupanca, sobra, end: run, ratio });
  }
  return { rows, avg, dailyVar };
}
function canIBuy({ amount, method, cardId, n = 1, date = today() }) {
  amount = round2(amount);
  let s0 = safeToSpend(), reasons = [], calc = [], verdict = "sim", out = { amount, method, n, before: s0, reasons, calc }, p0 = projectMonths(Math.max(4, n + 1));
  if (method !== "cartao") {
    let s1 = safeToSpend([{ date, amount: -amount, kind: "conta", label: "Compra simulada" }]);
    if (out.after = s1, calc.push(`Dispon\xEDvel at\xE9 ${fmtDate(s0.nextDate)}: ${brl(s0.safe)}`), calc.push(`${brl(s0.safe)} \u2212 ${brl(amount)} (compra) = ${brl(round2(s0.safe - amount))}`), s1.safe < 0)
      verdict = "nao", reasons.push(`A compra ultrapassa em ${brl(-s1.safe)} o valor dispon\xEDvel at\xE9 o pr\xF3ximo recebimento. Para pag\xE1-la, voc\xEA usaria dinheiro reservado para contas ou metas.`);
    else {
      let newDaily = s1.daily;
      calc.push(`Novo limite di\xE1rio: ${brl(s1.safe)} \xF7 ${s1.days} dia(s) = ${brl(newDaily)}`), s0.daily > 0 && newDaily < s0.daily * 0.5 ? (verdict = "atencao", reasons.push(`Cabe, mas seu limite di\xE1rio cai de ${brl(s0.daily)} para ${brl(newDaily)} at\xE9 ${fmtDate(s0.nextDate)}.`)) : reasons.push(`Cabe no or\xE7amento. Seu limite di\xE1rio passa de ${brl(s0.daily)} para ${brl(newDaily)}.`);
    }
  } else {
    let card = cardById(cardId);
    if (!card) return { ...out, verdict: "nao", reasons: ["Selecione um cart\xE3o."] };
    let usage = cardUsage(card), ins = installments({ id: "__sim", cardId, amount, installments: n, date, description: "Simula\xE7\xE3o" });
    out.installments = ins.map((x) => {
      let inf = invoiceInfo(card, x.invKey);
      return { ...x, before: inf.total, after: round2(inf.total + x.amount), dueDate: inf.dueDate };
    }), calc.push(`Parcelas: ${n}\xD7 de ${brl(ins[0].amount)}${n > 1 && ins[0].amount !== ins[n - 1].amount ? " (ajuste de centavos na primeira)" : ""}`), calc.push(`Limite dispon\xEDvel no ${card.name}: ${brl(usage.available)}`), amount > usage.available && (verdict = "nao", reasons.push(`O limite dispon\xEDvel do cart\xE3o (${brl(usage.available)}) \xE9 menor que o valor da compra.`));
    let invoiceAdds = {};
    for (let x of ins) invoiceAdds[x.invKey] = round2((invoiceAdds[x.invKey] || 0) + x.amount);
    let p1 = projectMonths(Math.max(4, n + 1), { invoiceAdds });
    out.projection = { before: p0.rows, after: p1.rows };
    let minBefore = Math.min(...p0.rows.map((r) => r.end)), minAfter = Math.min(...p1.rows.map((r) => r.end));
    calc.push(`Menor saldo livre projetado nos pr\xF3ximos meses: antes ${brl(minBefore)} \u2192 depois ${brl(minAfter)}`);
    let warnPct = S().healthWarn / 100, goodPct = S().healthGood / 100, worst = null;
    for (let r of p1.rows) {
      if (!invoiceAdds[r.key]) continue;
      let ratio = r.receitas > 0 ? (r.fixas + r.faturas) / r.receitas : 1;
      (!worst || ratio > worst.ratio) && (worst = { key: r.key, ratio, r });
    }
    worst && calc.push(`Maior comprometimento da renda com a compra: ${pct(worst.ratio)} em ${monthShort(worst.key)} = (contas fixas ${brl(worst.r.fixas)} + faturas ${brl(worst.r.faturas)}) \xF7 renda ${brl(worst.r.receitas)}`), minAfter < 0 ? (verdict = "nao", reasons.push(`A proje\xE7\xE3o indica saldo negativo (${brl(minAfter)}) em algum m\xEAs ap\xF3s a compra, j\xE1 considerando a reserva de ${S().savingsPct}% para metas.`)) : worst && worst.ratio > warnPct ? (verdict !== "nao" && (verdict = "nao"), reasons.push(`O comprometimento da renda passaria de ${S().healthWarn}% em ${monthShort(worst.key)} (${pct(worst.ratio)}).`)) : worst && worst.ratio > goodPct && (verdict === "sim" && (verdict = "atencao"), reasons.push(`O comprometimento da renda ficaria em ${pct(worst.ratio)} em ${monthShort(worst.key)}, acima do ideal de ${S().healthGood}%.`));
    let s1 = safeToSpend([{ date: ins[0].invKey ? dueDateOf(card, ins[0].invKey) : date, amount: -ins[0].amount, kind: "fatura", label: "Parcela simulada" }].filter((e) => e.date <= s0.horizon));
    out.after = s1, s1.safe < 0 && verdict !== "nao" && (verdict = "atencao", reasons.push(`A 1\xAA parcela vence em ${fmtDate(dueDateOf(card, ins[0].invKey))} e deixaria o caixa at\xE9 l\xE1 negativo em ${brl(-s1.safe)}.`)), verdict === "sim" && reasons.push("Cabe no planejamento: limite suficiente, saldo projetado positivo e comprometimento da renda dentro do ideal.");
  }
  let goals = state.goals.map(goalInfo).filter((g) => g.remaining > 0), savingCapacity = p0.rows.length ? round2(p0.rows.slice(1).reduce((a, r) => a + r.poupanca, 0) / Math.max(1, p0.rows.length - 1)) : 0;
  if (out.goalImpact = null, goals.length && savingCapacity > 0) {
    let months = amount / savingCapacity;
    out.goalImpact = { savingCapacity, months }, calc.push(`Impacto nas metas: ${brl(amount)} equivale a ${months.toFixed(1).replace(".", ",")} m\xEAs(es) da sua reserva planejada (${brl(savingCapacity)}/m\xEAs).`);
  }
  return out.verdict = verdict, out;
}
function insights() {
  let cur = currentMonth(), prev = addMonths(cur, -1), list = [], s = safeToSpend(), avg = averages(3), curExp = expensesInMonth(cur, { realized: !1 }), curCats = byCategory(curExp), dayOfMonth = +today().slice(8, 10), dim = daysInMonth(cur);
  if (s.firstNegative) {
    let neg = s.events.find((e) => e.date === s.firstNegative);
    list.push({ level: "crit", icon: "\u26A0\uFE0F", title: "Risco de faltar dinheiro", text: `Pelas contas registradas, o saldo livre fica negativo em ${fmtDate(s.firstNegative)}${neg ? ` (ap\xF3s "${neg.label}")` : ""}. Falta cerca de ${brl(-s.min)}.`, calc: [`Saldo livre hoje: ${brl(s.free)}`, ...s.events.filter((e) => e.date <= s.minDate).map((e) => `${fmtDay(e.date)} ${e.amount >= 0 ? "+" : "\u2212"} ${brl(Math.abs(e.amount))} \xB7 ${e.label}`), `Menor saldo: ${brl(s.min)} em ${fmtDate(s.minDate)}`] });
  } else s.next && list.push({ level: "ok", icon: "\u2705", title: "Sem risco de faltar dinheiro", text: `Suas contas registradas at\xE9 ${fmtDate(s.horizon)} est\xE3o cobertas. Voc\xEA pode gastar at\xE9 ${brl(s.safe)} at\xE9 ${fmtDate(s.nextDate)} (${brl(s.daily)}/dia).`, calc: [`Saldo livre: ${brl(s.free)}`, `+ Recebimentos at\xE9 ${fmtDate(s.nextDate)}: ${brl(s.beforeIn)}`, `\u2212 Contas e reservas at\xE9 ${fmtDate(s.nextDate)}: ${brl(s.beforeOut)}`, `\u2212 Reserva para contas seguintes: ${brl(s.extraReserve)}`, `= Dispon\xEDvel: ${brl(s.safe)}`] });
  for (let c of curCats) {
    let lim2 = c.cat.limit || 0;
    lim2 > 0 && c.total > lim2 ? list.push({ level: "crit", icon: c.cat.icon, title: `${c.cat.name}: limite estourado`, text: `Gasto de ${brl(c.total)} contra limite de ${brl(lim2)} (${pct(c.total / lim2)}).`, calc: [`Excesso: ${brl(c.total)} \u2212 ${brl(lim2)} = ${brl(c.total - lim2)}`] }) : lim2 > 0 && c.total > lim2 * (dayOfMonth / dim) * 1.2 && c.total > lim2 * 0.5 && list.push({ level: "warn", icon: c.cat.icon, title: `${c.cat.name}: ritmo acelerado`, text: `J\xE1 foram ${pct(c.total / lim2)} do limite, com ${pct(dayOfMonth / dim)} do m\xEAs percorrido.`, calc: [`Gasto: ${brl(c.total)} \xB7 Limite: ${brl(lim2)}`, `Ritmo esperado at\xE9 hoje: ${brl(lim2 * dayOfMonth / dim)}`] });
    let a = avg.byCat[c.id] || 0;
    !avg.partial && a > 50 && c.total > a * 1.3 && !(lim2 > 0 && c.total > lim2) && list.push({ level: "warn", icon: c.cat.icon, title: `${c.cat.name} acima da sua m\xE9dia`, text: `Este m\xEAs: ${brl(c.total)}. M\xE9dia dos \xFAltimos ${avg.months.length} meses: ${brl(a)} (+${pct(c.total / a - 1)}).`, calc: [`(${brl(c.total)} \xF7 ${brl(a)}) \u2212 1 = ${pct(c.total / a - 1)}`] });
  }
  let base = avg.months, disp = {};
  for (let k of base) for (let e of expensesInMonth(k)) e.priority === "dispensavel" && (disp[e.categoryId || ""] = (disp[e.categoryId || ""] || 0) + e.amount);
  let dispRank = Object.entries(disp).map(([id, v]) => ({ cat: catById(id), monthly: round2(v / avg.div) })).sort((a, b) => b.monthly - a.monthly).slice(0, 3);
  if (dispRank.length && dispRank[0].monthly > 0) {
    let tot = sum(dispRank, (d) => d.monthly);
    list.push({ level: "info", icon: "\u{1F4A1}", title: "Maior potencial de economia", text: `Gastos dispens\xE1veis concentrados em: ${dispRank.map((d) => `${d.cat.name} (${brl(d.monthly)}/m\xEAs)`).join(", ")}. Cortar 30% deles libera ${brl(tot * 0.3)} por m\xEAs (${brl(tot * 0.3 * 12)} por ano).`, calc: [`Soma mensal dispens\xE1vel (top 3): ${brl(tot)}`, `${brl(tot)} \xD7 30% = ${brl(tot * 0.3)}/m\xEAs`] });
  }
  let subs = state.bills.filter((b) => billActiveIn(b, cur) && (b.kind === "assinatura" || b.categoryId === "cat-assinaturas"));
  if (subs.length) {
    let m = sum(subs, (b) => b.amount), list2 = [...subs].sort((a, b) => b.amount - a.amount);
    list.push({ level: subs.length >= 3 || m > 100 ? "warn" : "info", icon: "\u{1F501}", title: "Assinaturas para reavaliar", text: `${subs.length} assinatura(s) somam ${brl(m)}/m\xEAs (${brl(m * 12)}/ano). Avalie se usa todas: ${list2.slice(0, 4).map((b) => `${b.description} ${brl(b.amount)}`).join(", ")}.`, calc: list2.map((b) => `${b.description}: ${brl(b.amount)} \xD7 12 = ${brl(b.amount * 12)}/ano`) });
  }
  let prevItems = expensesInMonth(prev).filter((e) => +e.date.slice(8, 10) <= dayOfMonth || e.recurring), curReal = expensesInMonth(cur), a1 = sum(curReal, (e) => e.amount), a0 = sum(prevItems, (e) => e.amount);
  if (a0 > 0) {
    let diff = a1 - a0;
    list.push({ level: diff > a0 * 0.15 ? "warn" : "info", icon: diff > 0 ? "\u{1F4C8}" : "\u{1F4C9}", title: "Compara\xE7\xE3o com o m\xEAs anterior", text: `At\xE9 o dia ${dayOfMonth}, voc\xEA gastou ${brl(a1)} neste m\xEAs contra ${brl(a0)} no mesmo per\xEDodo de ${monthShort(prev)} (${diff >= 0 ? "+" : ""}${pct(diff / a0)}).`, calc: [`${brl(a1)} \u2212 ${brl(a0)} = ${brl(diff)}`] });
  }
  let occ = incomeOccurrences(cur), income = sum(occ, (o) => o.amount);
  if (income > 0) {
    let fixed = sum(billOccurrences(cur, "conta"), (o) => o.amount) + sum(state.bills.filter((b) => b.method === "cartao" && billActiveIn(b, cur)), (b) => b.amount), variable = avg.varConta + avg.varCartao, installmentsM = sum(expensesInMonth(cur, { realized: !1 }).filter((e) => e.installment), (e) => e.amount), surplus = round2(income - fixed - variable - installmentsM), goalNeed = sum(state.goals.map(goalInfo).filter((g) => g.monthlyNeeded), (g) => g.monthlyNeeded), suggestion = round2(Math.max(0, Math.min(surplus, Math.max(income * 0.1, goalNeed)))), ratio = income > 0 ? suggestion / income : 0, per = occ.map((o) => `${o.income.name} (${fmtDay(o.expectedDate)}): guardar ${brl(o.amount * ratio)}`);
    list.push({ level: surplus <= 0 ? "crit" : "info", icon: "\u{1F3E6}", title: "Quanto guardar a cada recebimento", text: surplus <= 0 ? `Pelas m\xE9dias atuais, suas despesas (${brl(fixed + variable + installmentsM)}) consomem toda a renda (${brl(income)}). Reduzir gastos \xE9 a prioridade.` : `Sugest\xE3o: guardar ${brl(suggestion)} por m\xEAs (${pct(ratio)} da renda). ${per.join(" \xB7 ")}.`, calc: [`Renda prevista: ${brl(income)}`, `\u2212 Fixas e assinaturas: ${brl(fixed)}`, `\u2212 Parcelas do m\xEAs: ${brl(installmentsM)}`, `\u2212 Vari\xE1veis (m\xE9dia): ${brl(variable)}`, `= Sobra estimada: ${brl(surplus)}`, `Necessidade mensal das metas: ${brl(goalNeed)}`, "Sugest\xE3o = menor entre a sobra e o maior entre 10% da renda e a necessidade das metas"] });
  }
  let lim = S().smallExpense || 30, small = curReal.filter((e) => !e.recurring && e.amount <= lim);
  if (small.length >= 5) {
    let tot = sum(small, (e) => e.amount), proj = round2(tot / Math.max(1, dayOfMonth) * dim);
    list.push({ level: tot > income * 0.08 ? "warn" : "info", icon: "\u{1FA99}", title: "Pequenos gastos somados", text: `${small.length} gastos de at\xE9 ${brl(lim)} somam ${brl(tot)} neste m\xEAs. No ritmo atual, chegam a ${brl(proj)} no m\xEAs e ${brl(proj * 12)} no ano.`, calc: [`${brl(tot)} \xF7 ${dayOfMonth} dias \xD7 ${dim} dias = ${brl(proj)}`] });
  }
  let cm = commitment(cur);
  cm.income > 0 && healthLevel(cm.ratio) !== "ok" && list.push({ level: healthLevel(cm.ratio), icon: "\u{1F4B3}", title: "Comprometimento da renda alto", text: `${pct(cm.ratio)} da renda do m\xEAs j\xE1 est\xE1 comprometida com contas fixas e faturas.`, calc: [`(${brl(cm.fixed)} + ${brl(cm.invoices)}) \xF7 ${brl(cm.income)} = ${pct(cm.ratio)}`] });
  for (let c of activeCards()) {
    let u = cardUsage(c);
    c.limit && u.pct > 0.8 && list.push({ level: "warn", icon: "\u{1F4B3}", title: `${c.name}: limite quase todo usado`, text: `${pct(u.pct)} do limite comprometido. Dispon\xEDvel: ${brl(u.available)}.`, calc: [`${brl(u.used)} \xF7 ${brl(c.limit)} = ${pct(u.pct)}`] });
  }
  for (let g of state.goals.map(goalInfo))
    (g.status === "atrasada" || g.status === "sem-aportes") && list.push({ level: "warn", icon: g.goal.icon || "\u{1F3AF}", title: `Meta "${g.goal.name}" fora do prazo`, text: `Para chegar a ${brl(g.target)} at\xE9 ${monthShort(g.deadlineKey)}, guarde ${brl(g.monthlyNeeded)} por m\xEAs. M\xE9dia atual de aportes: ${brl(g.avgMonthly)}.`, calc: [`Falta: ${brl(g.remaining)} \xF7 ${g.monthsLeft} meses = ${brl(g.monthlyNeeded)}/m\xEAs`] });
  let order = { crit: 0, warn: 1, info: 2, ok: 3 };
  return list.sort((a, b) => order[a.level] - order[b.level]);
}
function overallHealth() {
  let s = safeToSpend(), m = monthEndForecast(), c = commitment(), reasons = [], level = "ok", bump = (l) => {
    (l === "crit" || l === "warn" && level === "ok") && (level = l);
  };
  s.firstNegative && (bump("crit"), reasons.push("Contas previstas maiores que o dinheiro dispon\xEDvel")), m.forecast < 0 && (bump("crit"), reasons.push("Saldo previsto negativo no fim do m\xEAs"));
  let hl = healthLevel(c.ratio);
  hl !== "ok" && c.income > 0 && (bump(hl), reasons.push(`Comprometimento da renda em ${pct(c.ratio)}`));
  let late = upcomingEvents(today(), today(), { withSavings: !1 }).filter((e) => e.late && e.amount < 0);
  late.length && (bump("warn"), reasons.push(`${late.length} conta(s) em atraso`));
  let overs = byCategory(expensesInMonth(currentMonth(), { realized: !1 })).filter((x) => x.cat.limit > 0 && x.total > x.cat.limit);
  return overs.length && (bump("warn"), reasons.push(`${overs.length} categoria(s) acima do limite`)), reasons.length || reasons.push("Contas cobertas e gastos sob controle"), { level, reasons, safe: s, month: m, commit: c };
}
function calendarEvents(key) {
  let ev = [], t = today();
  for (let o of incomeOccurrences(key)) ev.push({ date: o.date, type: "receita", label: o.income.name, amount: o.amount, done: o.received, ref: o });
  for (let tx of state.transactions)
    if (!tx.incomeId && (tx.billId && tx.refMonth ? tx.refMonth : monthKey(tx.date)) === key) {
      if (tx.type === "receita") ev.push({ date: tx.date, type: "receita", label: tx.description, amount: tx.amount, done: tx.paid, ref: tx });
      else if (tx.type === "despesa" && (tx.billId || !tx.paid)) {
        let bill = tx.billId && state.bills.find((b) => b.id === tx.billId), d = bill && tx.refMonth ? dateInMonth(tx.refMonth, bill.day || 1) : tx.date;
        ev.push({ date: d, type: tx.billId ? "conta" : "pendente", label: tx.description + (tx.paid && d !== tx.date ? ` (pago em ${fmtDay(tx.date)})` : ""), amount: tx.amount, done: tx.paid, ref: tx });
      }
    }
  for (let o of billOccurrences(key, "conta")) o.tx || ev.push({ date: o.date, type: "conta", label: o.bill.description, amount: o.amount, done: !1, ref: o, late: o.date < t });
  for (let c of activeCards()) {
    for (let invKey of [key, addMonths(key, 1), addMonths(key, 2)]) {
      let cd = closingDateOf(c, invKey);
      if (monthKey(cd) === key) {
        let inf2 = invoiceInfo(c, invKey);
        ev.push({ date: cd, type: "fechamento", label: `Fechamento ${c.name}`, amount: inf2.total, done: cd < t, ref: inf2 });
      }
    }
    let inf = invoiceInfo(c, key);
    (inf.total > 0 || inf.paid > 0) && ev.push({ date: inf.dueDate, type: "fatura", label: `Fatura ${c.name}`, amount: inf.total, done: inf.remaining <= 0, ref: inf, late: inf.status === "vencida" });
  }
  for (let b of state.bills)
    b.method !== "cartao" || !billActiveIn(b, key) || ev.push({ date: dateInMonth(key, b.day || 1), type: "assinatura", label: b.description, amount: b.amount, done: dateInMonth(key, b.day || 1) <= t, ref: b, info: !0 });
  return ev.sort((a, b) => a.date.localeCompare(b.date));
}
function paymentPlan(key) {
  let occ = incomeOccurrences(key), nextMonthOcc = incomeOccurrences(addMonths(key, 1)), all = [...occ, ...nextMonthOcc], plan = [];
  for (let i = 0; i < occ.length; i++) {
    let o = occ[i], from = o.expectedDate, nxt = all.find((x, j) => j > i && x.expectedDate > from), to = nxt ? addDays(nxt.expectedDate, -1) : lastDayOfMonth(key), obligations = [];
    for (let k of /* @__PURE__ */ new Set([monthKey(from), monthKey(to)])) {
      for (let b of billOccurrences(k, "conta")) b.dueDate >= from && b.dueDate <= to && obligations.push({ label: b.bill.description, date: b.dueDate, amount: b.amount, paid: b.paid });
      for (let inf of invoicesDueInMonth(k)) inf.dueDate >= from && inf.dueDate <= to && obligations.push({ label: `Fatura ${inf.card.name}`, date: inf.dueDate, amount: inf.total, paid: inf.remaining <= 0 });
    }
    for (let t of state.transactions) t.type === "despesa" && !t.billId && !t.paid && t.date >= from && t.date <= to && obligations.push({ label: t.description, date: t.date, amount: t.amount, paid: !1 });
    obligations.sort((a, b) => a.date.localeCompare(b.date));
    let need = sum(obligations, (x) => x.amount), savings = round2(o.amount * S().savingsPct / 100);
    plan.push({ occ: o, from, to, obligations, need, savings, free: round2(o.amount - need - savings), ratio: o.amount > 0 ? need / o.amount : 0, carry: 0, covered: 0 });
  }
  for (let i = plan.length - 1; i > 0; i--)
    if (plan[i].free < 0) {
      let d = -plan[i].free;
      plan[i - 1].carry = round2(plan[i - 1].carry + d), plan[i - 1].free = round2(plan[i - 1].free - d), plan[i].covered = d, plan[i].free = 0;
    }
  return plan;
}
function pendingAutoPays() {
  let t = today(), cur = monthKey(t), out = [];
  for (let b of state.bills) {
    if (!b.autoPay || (b.method || "conta") !== "conta") continue;
    let start2 = b.startMonth || cur;
    for (let key of monthRange(addMonths(cur, -3) > start2 ? addMonths(cur, -3) : start2, cur)) {
      if (!billActiveIn(b, key)) continue;
      let due = dateInMonth(key, b.day || 1);
      due > t || state.transactions.some((x) => x.billId === b.id && x.refMonth === key) || out.push({ bill: b, key, due });
    }
  }
  return out;
}
function dueAlerts(days = S().alertDays) {
  let t = today();
  return upcomingEvents(t, addDays(t, days), { withSavings: !1 }).filter((e) => e.amount < 0);
}

// rumo/js/ui.js
var bus = new EventTarget(), changed = () => bus.dispatchEvent(new Event("change")), P = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  pie: '<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  down: '<path d="M12 4v12M6 10l6 6 6-6M4 20h16"/>',
  up: '<path d="M12 20V8M6 14l6-6 6 6M4 4h16"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L21 8H6"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M16 13.5h2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>'
}, icon = (name, size = 20) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ""}</svg>`;
function toast(msg, type = "ok", ms = 2600) {
  let wrap = document.getElementById("toasts");
  wrap || (wrap = document.createElement("div"), wrap.id = "toasts", document.body.appendChild(wrap));
  let el = document.createElement("div");
  el.className = `toast t-${type}`, el.textContent = msg, wrap.appendChild(el), requestAnimationFrame(() => el.classList.add("show")), setTimeout(() => {
    el.classList.remove("show"), setTimeout(() => el.remove(), 300);
  }, ms);
}
var stack = [];
function openSheet({ title, body, actions = [], wide = !1, onMount, onClose, className = "" }) {
  let ov = document.createElement("div");
  ov.className = "overlay", ov.innerHTML = `<div class="sheet ${wide ? "wide" : ""} ${className}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header class="sheet-h"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></header>
    <div class="sheet-b">${body}</div>
    ${actions.length ? `<footer class="sheet-f">${actions.map((a, i) => `<button class="btn ${a.cls || ""}" data-act="${i}" type="button">${a.label}</button>`).join("")}</footer>` : ""}
  </div>`, document.body.appendChild(ov), document.body.classList.add("noscroll");
  let sheet = ov.querySelector(".sheet"), api = {
    el: sheet,
    close() {
      let i = stack.indexOf(api);
      i >= 0 && stack.splice(i, 1), ov.classList.remove("show"), setTimeout(() => ov.remove(), 200), stack.length || document.body.classList.remove("noscroll"), onClose && onClose();
    }
  };
  stack.push(api), ov.addEventListener("mousedown", (e) => {
    e.target === ov && api.close();
  }), sheet.querySelector("[data-close]").onclick = () => api.close(), sheet.querySelectorAll("[data-act]").forEach((b) => {
    b.onclick = async () => {
      let a = actions[+b.dataset.act];
      if (!a.onClick) return api.close();
      b.disabled = !0;
      try {
        await a.onClick(api) !== !1 && api.close();
      } catch (err) {
        console.error(err), toast(err.message || "Erro ao salvar", "err");
      } finally {
        b.disabled = !1;
      }
    };
  }), requestAnimationFrame(() => ov.classList.add("show")), onMount && onMount(sheet, api);
  let first = sheet.querySelector("[autofocus]");
  return first && setTimeout(() => first.focus(), 60), api;
}
document.addEventListener("keydown", (e) => {
  e.key === "Escape" && stack.length && stack[stack.length - 1].close();
});
function confirmDialog(message, { title = "Confirmar", ok = "Confirmar", danger = !1 } = {}) {
  return new Promise((resolve) => {
    let done = !1;
    openSheet({
      title,
      body: `<p class="lead">${esc(message)}</p>`,
      actions: [
        { label: "Cancelar", cls: "ghost" },
        { label: ok, cls: danger ? "danger" : "primary", onClick: () => {
          done = !0, resolve(!0);
        } }
      ],
      onClose: () => {
        done || resolve(!1);
      }
    });
  });
}
function formData(form) {
  let o = {};
  for (let el of form.elements)
    el.name && (el.type === "checkbox" ? o[el.name] = el.checked : el.type === "radio" ? el.checked ? o[el.name] = el.value : el.name in o || (o[el.name] = void 0) : o[el.name] = el.value);
  return o;
}
var opt = (value, label, sel) => `<option value="${esc(value)}" ${String(value) === String(sel) ? "selected" : ""}>${esc(label)}</option>`, field = (label, inner, hint = "", cls = "") => `<label class="field ${cls}"><span>${label}</span>${inner}${hint ? `<small>${hint}</small>` : ""}</label>`, chips = (name, options, sel) => `<div class="chips" role="radiogroup">${options.map((o) => `<label class="chip"><input type="radio" name="${name}" value="${esc(o.value)}" ${String(o.value) === String(sel) ? "checked" : ""}><span>${o.label}</span></label>`).join("")}</div>`, moneyField = (name, value, attrs = "") => `<div class="money"><span>R$</span><input name="${name}" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(value)}" ${attrs}></div>`;
function empty(text, actionHtml = "") {
  return `<div class="empty"><div class="empty-i">${icon("info", 28)}</div><p>${esc(text)}</p>${actionHtml}</div>`;
}
function calcBox(lines) {
  return !lines || !lines.length ? "" : `<details class="calc"><summary>Ver c\xE1lculo</summary><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></details>`;
}

// rumo/js/forms.js
var COLORS = ["#5b7cfa", "#2fa58f", "#f2a33a", "#e5627a", "#9b6cf0", "#3aa6d8", "#e0794a", "#7aa63c", "#d45fb0", "#64748b", "#c9a227", "#4c9a6a"], PRIOS = [{ value: "essencial", label: "Essencial" }, { value: "necessario", label: "Necess\xE1rio" }, { value: "dispensavel", label: "Dispens\xE1vel" }];
function money(form, name, { allowZero = !1, allowNeg = !1 } = {}) {
  let v = parseMoney(form.elements[name].value);
  if (!isFinite(v) || !allowNeg && v < 0 || !allowZero && v === 0)
    throw form.elements[name].focus(), new Error("Informe um valor v\xE1lido.");
  return v;
}
var catOptions = (sel) => state.categories.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => opt(c.id, `${c.icon} ${c.name}`, sel)).join("");
var colorPicker = (name, sel) => `<div class="colors">${COLORS.map((c) => `<label><input type="radio" name="${name}" value="${c}" ${c === sel ? "checked" : ""}><i style="background:${c}"></i></label>`).join("")}</div>`, monthOptions = (sel, from = -12, to = 36, allowEmpty = !1) => {
  let cur = currentMonth(), h = allowEmpty ? opt("", "Sem data final", sel || "") : "";
  for (let i = from; i <= to; i++) {
    let k = addMonths(cur, i);
    h += opt(k, monthLabel(k), sel);
  }
  return h;
};
function expenseForm(existing = null, { mode = null, preset = {} } = {}) {
  let isPurchase = existing ? !!existing.cardId : !1, tx = existing || { amount: preset.amount || "", installments: preset.installments || 1 }, cards = activeCards(), method = existing ? isPurchase ? existing.cardId : "conta" : preset.method || "conta", cat = tx.categoryId || preset.categoryId || "", since = addDays(today(), -60), freq = {};
  for (let t of [...state.transactions, ...state.purchases]) t.categoryId && t.date >= since && (freq[t.categoryId] = (freq[t.categoryId] || 0) + 1);
  let catGrid = state.categories.slice().sort((a, b) => (freq[b.id] || 0) - (freq[a.id] || 0) || a.name.localeCompare(b.name)).map((c) => `<label class="cat-chip"><input type="radio" name="categoryId" value="${c.id}" ${c.id === cat ? "checked" : ""}><span><em>${c.icon}</em>${esc(c.name)}</span></label>`).join(""), methodOpts = [{ value: "conta", label: `${icon("wallet", 16)} Conta / Pix / D\xE9bito` }, ...cards.map((c) => ({ value: c.id, label: `${icon("card", 16)} ${esc(c.name)}` }))], instOpts = Array.from({ length: 24 }, (_, i) => opt(i + 1, i === 0 ? "\xC0 vista" : `${i + 1}x`, tx.installments || 1)).join(""), body = `<form class="form" id="xf">
    <div class="big-money">${moneyField("amount", moneyInput(tx.amount), "autofocus required")}</div>
    <div class="field"><span>Categoria</span><div class="cat-grid">${catGrid}</div></div>
    ${existing ? "" : `<div class="field"><span>Forma de pagamento</span>${chips("method", methodOpts, method)}</div>`}
    <div class="row card-only">${field("Parcelas", `<select name="installments">${instOpts}</select>`, '<span id="instHint"></span>')}
      ${field("Fatura da 1\xAA parcela", '<select name="firstInvoice"></select>', "Calculada pela data de fechamento")}</div>
    <div class="field"><span>Classifica\xE7\xE3o</span>${chips("priority", PRIOS, tx.priority || "necessario")}</div>
    <div class="row">${field("Descri\xE7\xE3o", `<input name="description" maxlength="80" placeholder="Ex.: Mercado" value="${esc(tx.description || "")}">`)}
      ${field("Data", `<input type="date" name="date" value="${tx.date || today()}" required>`)}</div>
    <label class="check acct-only"><input type="checkbox" name="paid" ${tx.paid === !1 ? "" : "checked"}> J\xE1 est\xE1 pago</label>
    ${field("Observa\xE7\xE3o", `<input name="notes" maxlength="140" value="${esc(tx.notes || "")}">`, "", "opt")}
  </form>`;
  openSheet({
    title: existing ? "Editar despesa" : "Nova despesa",
    body,
    actions: [
      ...existing ? [{ label: `${icon("trash", 18)} Excluir`, cls: "ghost danger-t", onClick: async () => await deleteExpense(existing) }] : [],
      { label: "Cancelar", cls: "ghost" },
      { label: "Salvar", cls: "primary", onClick: async (sh) => saveExpense(sh.el.querySelector("#xf"), existing) }
    ],
    onMount: (el) => {
      let f = el.querySelector("#xf"), curMethod = () => existing ? method : (f.querySelector("[name=method]:checked") || {}).value || "conta", refresh = () => {
        let m = curMethod(), isCard = m !== "conta";
        if (el.querySelectorAll(".card-only").forEach((n) => n.hidden = !isCard), el.querySelectorAll(".acct-only").forEach((n) => n.hidden = isCard), isCard) {
          let card = cardById(m), auto = invoiceKeyForDate(card, f.date.value || today()), sel = f.firstInvoice.value || existing && existing.firstInvoice || "", h = opt("", `Autom\xE1tica (${monthShort(auto)})`, sel);
          for (let i = -2; i <= 3; i++) {
            let k = addMonths(auto, i);
            h += opt(k, `Fatura ${monthShort(k)} (vence ${fmtDay(dueDateOf(card, k))})`, sel);
          }
          f.firstInvoice.innerHTML = h;
          let v = parseMoney(f.amount.value), n = +f.installments.value;
          el.querySelector("#instHint").textContent = v > 0 && n > 1 ? `${n}x de ${brlRaw(v / n)}` : "";
        }
      };
      f.addEventListener("change", (e) => {
        if (e.target.name === "categoryId") {
          let c = catById(e.target.value);
          if (c.priority) {
            let r = f.querySelector(`[name=priority][value=${c.priority}]`);
            r && (r.checked = !0);
          }
        }
        refresh();
      }), f.amount.addEventListener("input", refresh), f.addEventListener("submit", (e) => {
        e.preventDefault(), el.querySelector(".sheet-f .primary").click();
      }), refresh();
    }
  });
}
async function saveExpense(f, existing) {
  let d = formData(f), amount = money(f, "amount");
  if (!d.categoryId) throw new Error("Escolha uma categoria.");
  let method = existing ? existing.cardId || "conta" : d.method || "conta", description = (d.description || "").trim() || catById(d.categoryId).name;
  if (method === "conta") {
    let tx = existing ? { ...existing } : { id: uid(), type: "despesa" };
    Object.assign(tx, { amount, categoryId: d.categoryId, priority: d.priority || "necessario", description, date: d.date || today(), paid: !!d.paid, notes: d.notes || "" }), await save("transactions", tx);
  } else {
    let card = cardById(method), n = Math.max(1, +d.installments || 1), p = existing ? { ...existing } : { id: uid(), cardId: card.id };
    Object.assign(p, { amount, installments: n, categoryId: d.categoryId, priority: d.priority || "necessario", description, date: d.date || today(), firstInvoice: d.firstInvoice || null, notes: d.notes || "" });
    let usage = cardUsage(card), prevAmount = existing ? existing.amount : 0;
    await save("purchases", p), amount - prevAmount > usage.available && toast(`Aten\xE7\xE3o: a compra passa do limite dispon\xEDvel do ${card.name}.`, "warn", 4e3);
  }
  toast(existing ? "Altera\xE7\xF5es salvas" : "Despesa registrada"), changed();
}
async function deleteExpense(item) {
  let isPurchase = !!item.cardId;
  return await confirmDialog(isPurchase && item.installments > 1 ? `Excluir "${item.description}" e todas as ${item.installments} parcelas?` : `Excluir "${item.description}"?`, { ok: "Excluir", danger: !0 }) ? (await remove(isPurchase ? "purchases" : "transactions", item.id), toast("Lan\xE7amento exclu\xEDdo"), changed(), !0) : !1;
}
function incomeTxForm(existing = null, occ = null) {
  let tx = existing || {}, amount = tx.amount ?? (occ ? occ.expected : ""), date = tx.date || (occ ? occ.expectedDate > today() ? today() : occ.expectedDate : today()), title = occ ? `Recebimento: ${occ.income.name}` : existing ? "Editar receita" : "Nova receita", body = `<form class="form" id="rf">
    <div class="big-money">${moneyField("amount", moneyInput(amount), "autofocus")}</div>
    ${occ ? `<p class="muted">Previsto: ${brl(occ.expected)} em ${fmtDate(occ.expectedDate)}</p>` : field("Descri\xE7\xE3o", `<input name="description" maxlength="80" placeholder="Ex.: Venda, reembolso" value="${esc(tx.description || "")}">`)}
    ${field("Data", `<input type="date" name="date" value="${date}">`)}
    ${occ ? "" : `<label class="check"><input type="checkbox" name="paid" ${tx.paid === !1 ? "" : "checked"}> J\xE1 recebido</label>`}
  </form>`;
  openSheet({
    title,
    body,
    actions: [
      ...existing ? [{ label: `${icon("trash", 18)} Excluir`, cls: "ghost danger-t", onClick: async () => {
        if (!await confirmDialog("Excluir esta receita?", { ok: "Excluir", danger: !0 })) return !1;
        await remove("transactions", existing.id), toast("Receita exclu\xEDda"), changed();
      } }] : [],
      { label: "Cancelar", cls: "ghost" },
      { label: occ ? "Confirmar recebimento" : "Salvar", cls: "primary", onClick: async (sh) => {
        let f = sh.el.querySelector("#rf"), d = formData(f), v = money(f, "amount"), o = existing ? { ...existing } : { id: uid(), type: "receita" };
        occ ? Object.assign(o, { incomeId: occ.income.id, refMonth: occ.refMonth, description: occ.income.name, paid: !0 }) : Object.assign(o, { description: (d.description || "").trim() || "Receita", paid: !!d.paid }), Object.assign(o, { amount: v, date: d.date || today() }), await save("transactions", o), toast("Receita registrada"), changed();
      } }
    ]
  });
}
async function undoIncome(occ) {
  occ.tx && await confirmDialog(`Desfazer o recebimento de "${occ.income.name}"? Ele volta a ficar como previsto.`, { ok: "Desfazer" }) && (await remove("transactions", occ.tx.id), toast("Recebimento desfeito"), changed());
}
function incomeSourceForm(existing = null) {
  let i = existing || { rule: "fixedDay", day: 10, weekend: "manter" }, body = `<form class="form" id="if">
    ${field("Nome", `<input name="name" required maxlength="60" value="${esc(i.name || "")}" placeholder="Ex.: Sal\xE1rio" autofocus>`)}
    ${field("Valor", moneyField("amount", moneyInput(i.amount)))}
    <div class="row">${field("Regra da data", `<select name="rule">${opt("businessDay", "N-\xE9simo dia \xFAtil", i.rule)}${opt("fixedDay", "Dia fixo do m\xEAs", i.rule)}</select>`)}
    ${field("Dia", `<input type="number" name="day" min="1" max="31" value="${i.day || 1}">`, '<span id="ruleHint"></span>')}</div>
    <div class="fixed-only">${field("Se cair em fim de semana/feriado", `<select name="weekend">${opt("manter", "Manter a data", i.weekend)}${opt("antecipar", "Antecipar para o dia \xFAtil anterior", i.weekend)}${opt("adiar", "Adiar para o pr\xF3ximo dia \xFAtil", i.weekend)}</select>`)}</div>
    <div class="row">${field("In\xEDcio", `<select name="startMonth">${monthOptions(i.startMonth || currentMonth(), -12, 24)}</select>`)}
    ${field("Fim", `<select name="endMonth">${monthOptions(i.endMonth || "", 0, 36, !0)}</select>`)}</div>
  </form>`;
  openSheet({
    title: existing ? "Editar fonte de renda" : "Nova fonte de renda",
    body,
    actions: [
      ...existing ? [{ label: `${icon("trash", 18)} Excluir`, cls: "ghost danger-t", onClick: async () => {
        if (!await confirmDialog("Excluir esta fonte de renda? Os recebimentos j\xE1 registrados continuam no hist\xF3rico.", { ok: "Excluir", danger: !0 })) return !1;
        await remove("incomes", existing.id), changed();
      } }] : [],
      { label: "Cancelar", cls: "ghost" },
      { label: "Salvar", cls: "primary", onClick: async (sh) => {
        let f = sh.el.querySelector("#if"), d = formData(f);
        if (!d.name.trim()) throw new Error("Informe o nome.");
        let o = existing ? { ...existing } : { id: uid(), active: !0 };
        Object.assign(o, { name: d.name.trim(), amount: money(f, "amount"), rule: d.rule, day: clamp(+d.day || 1, 1, 31), weekend: d.weekend, startMonth: d.startMonth, endMonth: d.endMonth || null }), await save("incomes", o), toast("Fonte de renda salva"), changed();
      } }
    ],
    onMount: (el) => {
      let f = el.querySelector("#if"), upd = () => {
        el.querySelector(".fixed-only").hidden = f.rule.value !== "fixedDay";
        let tmp = { rule: f.rule.value, day: +f.day.value || 1, weekend: f.weekend.value }, k = currentMonth();
        el.querySelector("#ruleHint").textContent = `Neste m\xEAs: ${fmtDate(incomeDate(tmp, k))} \xB7 Pr\xF3ximo: ${fmtDate(incomeDate(tmp, addMonths(k, 1)))}`;
      };
      f.addEventListener("input", upd), f.addEventListener("change", upd), upd();
    }
  });
}
function billForm(existing = null, preset = {}) {
  let b = existing || { method: "conta", day: 10, priority: "essencial", kind: "fixa", categoryId: "cat-fixas", ...preset }, cards = activeCards(), body = `<form class="form" id="bf">
    ${field("Descri\xE7\xE3o", `<input name="description" required maxlength="60" value="${esc(b.description || "")}" placeholder="Ex.: Aluguel, Internet, Netflix" autofocus>`)}
    <div class="row">${field("Valor mensal", moneyField("amount", moneyInput(b.amount)))}
    ${field("Dia do vencimento / cobran\xE7a", `<input type="number" name="day" min="1" max="31" value="${b.day || 10}">`)}</div>
    <div class="row">${field("Tipo", `<select name="kind">${opt("fixa", "Conta fixa", b.kind)}${opt("assinatura", "Assinatura", b.kind)}${opt("mensalidade", "Mensalidade", b.kind)}</select>`)}
    ${field("Categoria", `<select name="categoryId">${catOptions(b.categoryId)}</select>`)}</div>
    <div class="field"><span>Classifica\xE7\xE3o</span>${chips("priority", PRIOS, b.priority)}</div>
    <div class="row">${field("Pago com", `<select name="method">${opt("conta", "Conta / boleto / Pix", b.method === "cartao" ? "" : "conta")}${cards.map((c) => opt("card:" + c.id, "Cart\xE3o " + c.name, b.method === "cartao" ? "card:" + b.cardId : "")).join("")}</select>`, cards.length ? "" : "Cadastre um cart\xE3o para lan\xE7ar assinaturas no cart\xE3o")}
    ${field("Primeiro m\xEAs", `<select name="startMonth">${monthOptions(b.startMonth || currentMonth(), -12, 24)}</select>`, existing ? "" : "Se j\xE1 pagou a deste m\xEAs, comece no pr\xF3ximo")}</div>
    ${field("Termina em", `<select name="endMonth">${monthOptions(b.endMonth || "", -3, 60, !0)}</select>`, "Use para parcelamentos em boleto, mensalidades com fim ou assinaturas canceladas")}
    <label class="check acct-only"><input type="checkbox" name="autoPay" ${b.autoPay ? "checked" : ""}> D\xE9bito autom\xE1tico (marcar como pago sozinho no vencimento)</label>
  </form>`;
  openSheet({
    title: existing ? "Editar recorrente" : "Nova despesa recorrente",
    body,
    actions: [
      ...existing ? [{ label: `${icon("trash", 18)} Excluir`, cls: "ghost danger-t", onClick: async () => {
        if (!await confirmDialog("Excluir esta recorr\xEAncia? Pagamentos j\xE1 registrados continuam no hist\xF3rico.", { ok: "Excluir", danger: !0 })) return !1;
        await remove("bills", existing.id), changed();
      } }] : [],
      { label: "Cancelar", cls: "ghost" },
      { label: "Salvar", cls: "primary", onClick: async (sh) => {
        let f = sh.el.querySelector("#bf"), d = formData(f);
        if (!d.description.trim()) throw new Error("Informe a descri\xE7\xE3o.");
        let o = existing ? { ...existing } : { id: uid(), active: !0 }, isCard = d.method.startsWith("card:");
        if (d.endMonth && d.endMonth < d.startMonth) throw new Error("O m\xEAs final \xE9 anterior ao inicial.");
        Object.assign(o, { description: d.description.trim(), amount: money(f, "amount"), day: clamp(+d.day || 1, 1, 31), kind: d.kind, categoryId: d.categoryId, priority: d.priority, method: isCard ? "cartao" : "conta", cardId: isCard ? d.method.slice(5) : null, startMonth: d.startMonth, endMonth: d.endMonth || null, autoPay: !isCard && !!d.autoPay }), await save("bills", o), toast("Recorr\xEAncia salva"), changed();
      } }
    ],
    onMount: (el) => {
      let f = el.querySelector("#bf"), upd = () => {
        el.querySelector(".acct-only").hidden = f.method.value !== "conta";
      };
      if (f.method.addEventListener("change", upd), upd(), f.categoryId.addEventListener("change", () => {
        let c = catById(f.categoryId.value), r = c.priority && f.querySelector(`[name=priority][value=${c.priority}]`);
        r && (r.checked = !0);
      }), !existing) {
        let touched = !1;
        f.startMonth.addEventListener("change", () => {
          touched = !0;
        });
        let sugg = () => {
          if (touched) return;
          let cur = currentMonth();
          f.startMonth.value = dateInMonth(cur, +f.day.value || 1) < today() ? addMonths(cur, 1) : cur;
        };
        f.day.addEventListener("input", sugg), sugg();
      }
    }
  });
}
function payBillForm(occ) {
  let body = `<form class="form" id="pf">
    <p class="muted">${esc(occ.bill.description)} \xB7 vencimento ${fmtDate(occ.dueDate)}</p>
    <div class="big-money">${moneyField("amount", moneyInput(occ.amount), "autofocus")}</div>
    ${field("Data do pagamento", `<input type="date" name="date" value="${occ.dueDate < today() ? today() : occ.dueDate > today() ? today() : occ.dueDate}">`)}
  </form>`;
  openSheet({
    title: "Registrar pagamento",
    body,
    actions: [{ label: "Cancelar", cls: "ghost" }, { label: "Marcar como pago", cls: "primary", onClick: async (sh) => {
      let f = sh.el.querySelector("#pf"), d = formData(f), tx = occ.tx ? { ...occ.tx } : { id: uid(), type: "despesa", billId: occ.bill.id, refMonth: occ.refMonth };
      Object.assign(tx, { amount: money(f, "amount"), date: d.date || today(), paid: !0, description: occ.bill.description, categoryId: occ.bill.categoryId, priority: occ.bill.priority }), await save("transactions", tx), toast("Pagamento registrado"), changed();
    } }]
  });
}
async function unpayBill(occ) {
  occ.tx && await confirmDialog(`Desfazer o pagamento de "${occ.bill.description}"?`, { ok: "Desfazer" }) && (await remove("transactions", occ.tx.id), toast("Pagamento desfeito"), changed());
}
function autoStartInvoice(card) {
  let open = openInvoiceKey(card), prev = addMonths(open, -1);
  return dueDateOf(card, prev) >= today() ? prev : open;
}
function cardForm(existing = null) {
  let c = existing || { closingDay: 1, dueDay: 10, color: COLORS[0] }, suggestStart = () => c.startInvoice || currentMonth(), body = `<form class="form" id="cf">
    ${field("Nome do cart\xE3o", `<input name="name" required maxlength="40" value="${esc(c.name || "")}" placeholder="Ex.: Nubank" autofocus>`)}
    ${field("Limite total", moneyField("limit", moneyInput(c.limit)))}
    <div class="row">${field("Dia do fechamento", `<input type="number" name="closingDay" min="1" max="31" value="${c.closingDay}">`)}
    ${field("Dia do vencimento", `<input type="number" name="dueDay" min="1" max="31" value="${c.dueDay}">`)}</div>
    ${field("Acompanhar faturas a partir de", `<select name="startInvoice">${existing ? "" : opt("", "Autom\xE1tico: faturas que ainda n\xE3o venceram", "")}${monthOptions(existing ? suggestStart() : "x", -6, 3)}</select>`, "Faturas anteriores a este m\xEAs s\xE3o ignoradas (j\xE1 pagas antes de usar o app). Escolha a fatura mais antiga que ainda n\xE3o foi paga.")}
    <div class="field"><span>Cor</span>${colorPicker("color", c.color)}</div>
  </form>`;
  openSheet({
    title: existing ? "Editar cart\xE3o" : "Novo cart\xE3o",
    body,
    actions: [
      ...existing ? [{ label: `${icon("trash", 18)} Excluir`, cls: "ghost danger-t", onClick: async () => {
        if (!await confirmDialog(`Excluir o cart\xE3o ${existing.name}, com todas as compras e pagamentos dele?`, { ok: "Excluir tudo", danger: !0 })) return !1;
        for (let p of state.purchases.filter((p2) => p2.cardId === existing.id)) await remove("purchases", p.id);
        for (let p of state.payments.filter((p2) => p2.cardId === existing.id)) await remove("payments", p.id);
        for (let b of state.bills.filter((b2) => b2.cardId === existing.id)) await save("bills", { ...b, method: "conta", cardId: null });
        await remove("cards", existing.id), changed();
      } }] : [],
      { label: "Cancelar", cls: "ghost" },
      { label: "Salvar", cls: "primary", onClick: async (sh) => {
        let f = sh.el.querySelector("#cf"), d = formData(f);
        if (!d.name.trim()) throw new Error("Informe o nome do cart\xE3o.");
        let o = existing ? { ...existing } : { id: uid(), active: !0 };
        Object.assign(o, { name: d.name.trim(), limit: money(f, "limit", { allowZero: !0 }), closingDay: clamp(+d.closingDay || 1, 1, 31), dueDay: clamp(+d.dueDay || 1, 1, 31), color: d.color || COLORS[0] }), o.startInvoice = d.startInvoice || autoStartInvoice(o), await save("cards", o), toast("Cart\xE3o salvo"), changed();
      } }
    ],
    onMount: (el) => {
      let f = el.querySelector("#cf"), upd = () => {
        let tmp = { closingDay: +f.closingDay.value || 1, dueDay: +f.dueDay.value || 1 }, k = invoiceKeyForDate(tmp, today()), hint = el.querySelector(".cf-hint") || Object.assign(document.createElement("p"), { className: "muted cf-hint" });
        hint.textContent = `Compras feitas hoje entram na fatura que vence em ${fmtDate(dueDateOf(tmp, k))}.`, f.dueDay.closest(".row").after(hint);
      };
      f.addEventListener("input", upd), upd();
    }
  });
}
function payInvoiceForm(inf) {
  let body = `<form class="form" id="pif">
    <p class="muted">Fatura ${monthShort(inf.key)} do ${esc(inf.card.name)} \xB7 total ${brl(inf.total)} \xB7 j\xE1 pago ${brl(inf.paid)}</p>
    <div class="big-money">${moneyField("amount", moneyInput(inf.remaining || inf.total), "autofocus")}</div>
    ${field("Data do pagamento", `<input type="date" name="date" value="${today()}">`)}
    <p class="hint">O pagamento da fatura sai do seu saldo, mas n\xE3o \xE9 contado de novo como despesa: as compras j\xE1 foram registradas nas categorias.</p>
  </form>`;
  openSheet({
    title: "Pagar fatura",
    body,
    actions: [{ label: "Cancelar", cls: "ghost" }, { label: "Registrar pagamento", cls: "primary", onClick: async (sh) => {
      let f = sh.el.querySelector("#pif"), d = formData(f);
      await save("payments", { id: uid(), cardId: inf.card.id, invKey: inf.key, amount: money(f, "amount"), date: d.date || today() }), toast("Pagamento da fatura registrado"), changed();
    } }]
  });
}
var GOAL_TEMPLATES = [
  { name: "Reserva de emerg\xEAncia", icon: "\u{1F6DF}" },
  { name: "P\xF3s-gradua\xE7\xE3o", icon: "\u{1F393}" },
  { name: "Casamento", icon: "\u{1F48D}", deadline: "2028-12" },
  { name: "Viagem", icon: "\u2708\uFE0F" },
  { name: "Compra futura", icon: "\u{1F6CD}\uFE0F" }
];
function goalForm(existing = null) {
  let g = existing || { icon: "\u{1F3AF}", color: COLORS[1] }, body = `<form class="form" id="gf">
    ${existing ? "" : `<div class="field"><span>Modelos r\xE1pidos</span><div class="chips tpl">${GOAL_TEMPLATES.map((t, i) => `<button type="button" class="chip-btn" data-tpl="${i}">${t.icon} ${t.name}</button>`).join("")}</div></div>`}
    <div class="row">${field("\xCDcone", `<input name="icon" maxlength="4" value="${esc(g.icon)}" class="emoji-in">`, "", "narrow")}
    ${field("Nome da meta", `<input name="name" required maxlength="50" value="${esc(g.name || "")}" autofocus>`)}</div>
    <div class="row">${field("Valor desejado", moneyField("target", moneyInput(g.target)))}
    ${field("Prazo", `<input type="month" name="deadline" value="${g.deadline ? g.deadline.slice(0, 7) : ""}" min="${currentMonth()}">`, "M\xEAs em que quer atingir a meta")}</div>
    ${existing ? "" : field("Valor que j\xE1 tem guardado para ela (opcional)", moneyField("initial", ""), "Esse valor fica reservado: sai do saldo dispon\xEDvel para consumo")}
    <div class="field"><span>Cor</span>${colorPicker("color", g.color)}</div>
  </form>`;
  openSheet({
    title: existing ? "Editar meta" : "Nova meta",
    body,
    actions: [
      ...existing ? [{ label: `${icon("trash", 18)} Excluir`, cls: "ghost danger-t", onClick: async () => {
        if (!await confirmDialog(`Excluir a meta "${existing.name}"? O valor reservado volta a ficar dispon\xEDvel.`, { ok: "Excluir", danger: !0 })) return !1;
        for (let m of state.goalMoves.filter((m2) => m2.goalId === existing.id)) await remove("goalMoves", m.id);
        await remove("goals", existing.id), changed();
      } }] : [],
      { label: "Cancelar", cls: "ghost" },
      { label: "Salvar", cls: "primary", onClick: async (sh) => {
        let f = sh.el.querySelector("#gf"), d = formData(f);
        if (!d.name.trim()) throw new Error("Informe o nome da meta.");
        let o = existing ? { ...existing } : { id: uid() };
        if (Object.assign(o, { name: d.name.trim(), icon: d.icon || "\u{1F3AF}", target: money(f, "target"), deadline: d.deadline || null, color: d.color || COLORS[1] }), await save("goals", o), !existing && d.initial) {
          let v = parseMoney(d.initial);
          v > 0 && await save("goalMoves", { id: uid(), goalId: o.id, amount: v, date: today(), note: "Saldo inicial" });
        }
        toast("Meta salva"), changed();
      } }
    ],
    onMount: (el) => {
      el.querySelectorAll("[data-tpl]").forEach((b) => b.onclick = () => {
        let t = GOAL_TEMPLATES[+b.dataset.tpl], f = el.querySelector("#gf");
        f.name.value = t.name, f.icon.value = t.icon, t.deadline && (f.deadline.value = t.deadline), f.target.focus();
      });
    }
  });
}
function goalMoveForm(goal, sign = 1) {
  let info = goalInfo(goal), free = freeBalance(), body = `<form class="form" id="gmf">
    <p class="muted">${goal.icon} ${esc(goal.name)} \xB7 acumulado ${brl(info.acc)}${sign > 0 ? ` \xB7 saldo livre ${brl(free)}` : ""}</p>
    <div class="big-money">${moneyField("amount", sign > 0 && info.monthlyNeeded ? moneyInput(Math.min(info.monthlyNeeded, Math.max(0, free))) : "", "autofocus")}</div>
    ${field("Data", `<input type="date" name="date" value="${today()}">`)}
    ${field("Observa\xE7\xE3o", '<input name="note" maxlength="80">', "", "opt")}
    <p class="hint">${sign > 0 ? "O valor \xE9 separado virtualmente: continua na sua conta, mas deixa de aparecer como dispon\xEDvel para gastar." : "O valor resgatado volta a ficar dispon\xEDvel para uso."}</p>
  </form>`;
  openSheet({
    title: sign > 0 ? "Guardar dinheiro na meta" : "Resgatar da meta",
    body,
    actions: [{ label: "Cancelar", cls: "ghost" }, { label: sign > 0 ? "Guardar" : "Resgatar", cls: "primary", onClick: async (sh) => {
      let f = sh.el.querySelector("#gmf"), d = formData(f), v = money(f, "amount");
      if (sign < 0 && v > info.acc + 1e-3) throw new Error("Valor maior que o acumulado na meta.");
      if (sign > 0 && v > free + 1e-3 && !await confirmDialog(`O valor \xE9 maior que o saldo livre (${brl(free)}). Guardar mesmo assim?`)) return !1;
      await save("goalMoves", { id: uid(), goalId: goal.id, amount: sign * v, date: d.date || today(), note: d.note || "" }), toast(sign > 0 ? "Valor reservado na meta" : "Valor resgatado"), changed();
    } }]
  });
}
function categoryForm(existing = null) {
  let c = existing || { icon: "\u{1F3F7}\uFE0F", color: COLORS[0], priority: "necessario", limit: 0 }, body = `<form class="form" id="catf">
    <div class="row">${field("\xCDcone", `<input name="icon" maxlength="4" value="${esc(c.icon)}" class="emoji-in">`, "", "narrow")}
    ${field("Nome", `<input name="name" required maxlength="40" value="${esc(c.name || "")}" autofocus>`)}</div>
    ${field("Limite mensal", moneyField("limit", c.limit ? moneyInput(c.limit) : ""), "Deixe vazio para n\xE3o ter limite")}
    <div class="field"><span>Classifica\xE7\xE3o padr\xE3o</span>${chips("priority", PRIOS, c.priority)}</div>
    <div class="field"><span>Cor</span>${colorPicker("color", c.color)}</div>
  </form>`;
  openSheet({
    title: existing ? "Editar categoria" : "Nova categoria",
    body,
    actions: [
      ...existing ? [{ label: `${icon("trash", 18)} Excluir`, cls: "ghost danger-t", onClick: async () => {
        let used = state.transactions.filter((t) => t.categoryId === existing.id).length + state.purchases.filter((p) => p.categoryId === existing.id).length;
        if (!await confirmDialog(used ? `Excluir "${existing.name}"? ${used} lan\xE7amento(s) ser\xE3o movidos para "Outros".` : `Excluir "${existing.name}"?`, { ok: "Excluir", danger: !0 })) return !1;
        let target = state.categories.find((x) => x.id === "cat-outros" && x.id !== existing.id) || state.categories.find((x) => x.id !== existing.id);
        await saveMany("transactions", state.transactions.filter((t) => t.categoryId === existing.id).map((t) => ({ ...t, categoryId: target ? target.id : "" }))), await saveMany("purchases", state.purchases.filter((t) => t.categoryId === existing.id).map((t) => ({ ...t, categoryId: target ? target.id : "" }))), await saveMany("bills", state.bills.filter((t) => t.categoryId === existing.id).map((t) => ({ ...t, categoryId: target ? target.id : "" }))), await remove("categories", existing.id), changed();
      } }] : [],
      { label: "Cancelar", cls: "ghost" },
      { label: "Salvar", cls: "primary", onClick: async (sh) => {
        let f = sh.el.querySelector("#catf"), d = formData(f);
        if (!d.name.trim()) throw new Error("Informe o nome.");
        let lim = d.limit ? parseMoney(d.limit) : 0;
        if (!isFinite(lim) || lim < 0) throw new Error("Limite inv\xE1lido.");
        let o = existing ? { ...existing } : { id: "cat-" + uid() };
        Object.assign(o, { name: d.name.trim(), icon: d.icon || "\u{1F3F7}\uFE0F", limit: lim, priority: d.priority, color: d.color }), await save("categories", o), toast("Categoria salva"), changed();
      } }
    ]
  });
}
function adjustBalanceForm() {
  let cur = accountBalance(), body = `<form class="form" id="abf">
    <p class="muted">Saldo calculado pelo app: <b>${brl(cur)}</b></p>
    ${field("Saldo real na sua conta hoje", moneyField("real", moneyInput(cur), "autofocus"), "Some todas as contas e o dinheiro guardado para as metas, se estiver em outro lugar")}
    <p class="hint">O app cria um lan\xE7amento de ajuste com a diferen\xE7a. Ajustes n\xE3o entram nos relat\xF3rios de despesas e receitas.</p>
  </form>`;
  openSheet({
    title: "Ajustar saldo",
    body,
    actions: [{ label: "Cancelar", cls: "ghost" }, { label: "Ajustar", cls: "primary", onClick: async (sh) => {
      let f = sh.el.querySelector("#abf"), real = money(f, "real", { allowZero: !0, allowNeg: !0 }), diff = round2(real - cur);
      if (Math.abs(diff) < 5e-3) {
        toast("O saldo j\xE1 est\xE1 correto");
        return;
      }
      await save("transactions", { id: uid(), type: "ajuste", amount: diff, date: today(), description: "Ajuste de saldo", paid: !0 }), toast("Saldo ajustado"), changed();
    } }]
  });
}

// rumo/js/io.js
var enc = new TextEncoder(), dec = new TextDecoder(), b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function bigB64(buf) {
  let bytes = new Uint8Array(buf), s = "";
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}
async function deriveKey(password, salt) {
  let base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", !1, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 21e4, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, !1, ["encrypt", "decrypt"]);
}
async function hashPin(pin, saltB64 = null) {
  let salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16)), base = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", !1, ["deriveBits"]), bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 15e4, hash: "SHA-256" }, base, 256);
  return { hash: b64(bits), salt: b64(salt) };
}
function backupDialog() {
  openSheet({
    title: "Fazer backup completo",
    body: `<form class="form" id="bk"><p>O backup salva <b>todos</b> os seus dados num arquivo. Guarde-o no Google Drive, iCloud, e-mail ou num pendrive.</p>
      ${field("Senha do backup (opcional)", '<input type="password" name="pw" autocomplete="new-password" placeholder="Deixe vazio para n\xE3o proteger">', "Com senha, o arquivo fica criptografado. Sem a senha n\xE3o \xE9 poss\xEDvel restaurar.")}</form>`,
    actions: [{ label: "Cancelar", cls: "ghost" }, { label: "Baixar backup", cls: "primary", onClick: async (sh) => {
      let pw = sh.el.querySelector("[name=pw]").value;
      await doBackup(pw);
    } }]
  });
}
async function doBackup(password = "") {
  let data = snapshot(), content = JSON.stringify(data), stamp = today();
  if (password) {
    let salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), key = await deriveKey(password, salt), ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(content));
    content = JSON.stringify({ app: "rumo-financas", encrypted: !0, salt: b64(salt), iv: b64(iv), data: bigB64(ct) });
  }
  download(`rumo-backup-${stamp}${password ? "-protegido" : ""}.json`, content, "application/json"), await saveSettings({ lastBackup: (/* @__PURE__ */ new Date()).toISOString() }), toast("Backup gerado"), changed();
}
function restoreDialog() {
  openSheet({
    title: "Restaurar backup",
    body: `<form class="form" id="rs"><p class="banner lv-warn">A restaura\xE7\xE3o substitui todos os dados atuais pelos dados do arquivo.</p>
      ${field("Arquivo de backup (.json)", '<input type="file" name="file" accept=".json,application/json">')}
      ${field("Senha (se o backup for protegido)", '<input type="password" name="pw" autocomplete="off">')}</form>`,
    actions: [{ label: "Cancelar", cls: "ghost" }, { label: "Restaurar", cls: "danger", onClick: async (sh) => {
      let f = sh.el.querySelector("#rs"), file = f.file.files[0];
      if (!file) throw new Error("Escolha o arquivo de backup.");
      let obj = JSON.parse(await file.text());
      if (obj.encrypted) {
        if (!f.pw.value) throw new Error("Este backup \xE9 protegido. Informe a senha.");
        try {
          let key = await deriveKey(f.pw.value, unb64(obj.salt)), pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(obj.iv) }, key, unb64(obj.data));
          obj = JSON.parse(dec.decode(pt));
        } catch {
          throw new Error("Senha incorreta ou arquivo corrompido.");
        }
      }
      if (obj.app !== "rumo-financas") throw new Error("Este arquivo n\xE3o \xE9 um backup do app.");
      if (!await confirmDialog(`Restaurar backup de ${obj.exportedAt ? new Date(obj.exportedAt).toLocaleString("pt-BR") : "data desconhecida"}? Os dados atuais ser\xE3o substitu\xEDdos.`, { ok: "Restaurar", danger: !0 })) return !1;
      await replaceAll(obj), toast("Backup restaurado"), setTimeout(() => location.reload(), 500);
    } }]
  });
}
var csvCell = (v) => {
  let s = String(v ?? "");
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}, num = (v) => round2(v).toFixed(2).replace(".", ",");
function exportCSV() {
  let rows = [["Data", "Tipo", "Descri\xE7\xE3o", "Categoria", "Classifica\xE7\xE3o", "Valor", "Situa\xE7\xE3o", "Origem", "Parcela", "Fatura"]], prio = (p) => PRIORITIES[p] ? PRIORITIES[p].label : "";
  for (let t of [...state.transactions].sort((a, b) => a.date.localeCompare(b.date))) {
    let tipo = t.type === "receita" ? "Receita" : t.type === "ajuste" ? "Ajuste de saldo" : "Despesa";
    rows.push([fmtDate(t.date), tipo, t.description, t.type === "despesa" ? catById(t.categoryId).name : "", t.type === "despesa" ? prio(t.priority) : "", num(t.type === "despesa" ? -t.amount : t.amount), t.paid ? t.type === "receita" ? "Recebido" : "Pago" : "Pendente", "Conta", "", ""]);
  }
  for (let p of [...state.purchases].sort((a, b) => a.date.localeCompare(b.date))) {
    let card = cardById(p.cardId);
    for (let i of installments(p)) rows.push([fmtDate(p.date), "Compra no cart\xE3o", p.description, catById(p.categoryId).name, prio(p.priority), num(-i.amount), "", card ? card.name : "", i.n > 1 ? `${i.i}/${i.n}` : "\xE0 vista", monthShort(i.invKey)]);
  }
  for (let p of state.payments) {
    let card = cardById(p.cardId);
    rows.push([fmtDate(p.date), "Pagamento de fatura", `Fatura ${monthShort(p.invKey)}`, "", "", num(-p.amount), "Pago", card ? card.name : "", "", monthShort(p.invKey)]);
  }
  for (let m of state.goalMoves) {
    let g = goalById(m.goalId);
    rows.push([fmtDate(m.date), m.amount >= 0 ? "Reserva para meta" : "Resgate de meta", g ? g.name : "", "", "", num(m.amount), "", "Meta", "", ""]);
  }
  let csv = "\uFEFF" + rows.map((r) => r.map(csvCell).join(";")).join(`\r
`);
  download(`rumo-lancamentos-${today()}.csv`, csv, "text/csv;charset=utf-8"), toast("CSV exportado");
}
function parseCSV(text) {
  text = text.replace(/^﻿/, "");
  let firstLines = text.split(/\r?\n/).slice(0, 5).join(`
`), delim = [";", ",", "	"].map((d) => [d, (firstLines.match(new RegExp(d === "	" ? "	" : "\\" + d, "g")) || []).length]).sort((a, b) => b[1] - a[1])[0][0], rows = [], row2 = [], cell = "", q = !1;
  for (let i = 0; i < text.length; i++) {
    let ch = text[i];
    q ? ch === '"' ? text[i + 1] === '"' ? (cell += '"', i++) : q = !1 : cell += ch : ch === '"' ? q = !0 : ch === delim ? (row2.push(cell.trim()), cell = "") : ch === `
` || ch === "\r" ? (ch === "\r" && text[i + 1] === `
` && i++, row2.push(cell.trim()), row2.some((c) => c !== "") && rows.push(row2), row2 = [], cell = "") : cell += ch;
  }
  return row2.push(cell.trim()), row2.some((c) => c !== "") && rows.push(row2), rows;
}
function parseDate(s) {
  s = String(s || "").trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : (m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/), m ? `${m[3].length === 2 ? "20" + m[3] : m[3]}-${pad(+m[2])}-${pad(+m[1])}` : null);
}
var RULES = [
  ["cat-combustivel", ["posto", "shell", "ipiranga", "petrobras", "combust", "auto posto", "br mania", "gasolina", "etanol"]],
  ["cat-assinaturas", ["netflix", "spotify", "prime video", "amazon prime", "disney", "hbo", "globoplay", "youtube", "apple.com", "icloud", "google one", "deezer", "paramount", "crunchyroll", "chatgpt", "openai"]],
  ["cat-alimentacao", ["mercado", "supermerc", "ifood", "restaurante", "padaria", "lanch", "burger", "pizza", "acougue", "hortifruti", "atacad", "assai", "carrefour", "pao de acucar", "rappi", "cafe", "mc donald", "mcdonald", "subway", "bk ", "outback"]],
  ["cat-saude", ["farmacia", "drogaria", "droga", "raia", "pague menos", "panvel", "hospital", "clinica", "laborat", "unimed", "odonto", "medic", "consulta", "hapvida", "amil"]],
  ["cat-beleza", ["salao", "barbearia", "cabeleir", "estetica", "boticario", "natura", "sephora", "manicure", "depila", "cosmetic"]],
  ["cat-educacao", ["escola", "faculdade", "universidade", "curso", "udemy", "alura", "livraria", "pos-grad", "pos grad", "posgrad", "mensalidade", "coursera"]],
  ["cat-lazer", ["cinema", "ingresso", "sympla", "steam", "playstation", "xbox", "nintendo", "hotel", "airbnb", "booking", "decolar", "bar ", "show", "parque"]],
  ["cat-compras", ["shopee", "mercado livre", "mercadolivre", "amazon", "magalu", "magazine", "americanas", "shein", "aliexpress", "renner", "riachuelo", "c&a", "zara", "casas bahia", "kabum"]],
  ["cat-fixas", ["aluguel", "condominio", "energia", "enel", "cemig", "light", "copel", "celesc", "sabesp", "agua", "saneamento", "internet", "vivo", "claro", "tim ", "telefon", "iptu", "seguro"]]
];
function guessCategory(desc) {
  let n = normalize(desc), prev = [...state.transactions, ...state.purchases].filter((t) => t.categoryId && normalize(t.description) === n).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  if (prev) return prev.categoryId;
  for (let [cat, words] of RULES) if (words.some((w) => n.includes(w)) && state.categories.some((c) => c.id === cat)) return cat;
  return state.categories.some((c) => c.id === "cat-outros") ? "cat-outros" : (state.categories[0] || {}).id;
}
var importKey = (date, amount, desc) => `${date}|${round2(amount).toFixed(2)}|${normalize(desc).replace(/\s+/g, " ").slice(0, 40)}`;
function importDialog() {
  let cards = activeCards(), parsed = null;
  openSheet({
    title: "Importar extrato (CSV)",
    wide: !0,
    body: `<form class="form" id="imp">
      <p class="muted">Exporte o extrato da conta ou da fatura no app do seu banco em formato CSV e selecione o arquivo. Nada \xE9 enviado para a internet.</p>
      <div class="row">${field("Arquivo CSV", '<input type="file" name="file" accept=".csv,text/csv,.txt">')}
      ${field("Destino", `<select name="dest">${opt("conta", "Conta corrente / Pix / d\xE9bito", "conta")}${cards.map((c) => opt(c.id, "Fatura do cart\xE3o " + c.name, "")).join("")}</select>`)}</div>
      <div id="map"></div><div id="prev"></div></form>`,
    actions: [{ label: "Cancelar", cls: "ghost" }, { label: "Importar selecionados", cls: "primary", onClick: async (sh) => doImport(sh.el, parsed) }],
    onMount: (el) => {
      let f = el.querySelector("#imp");
      f.file.onchange = async () => {
        let file = f.file.files[0];
        if (!file) return;
        let text = await file.text();
        if (text.includes("\uFFFD"))
          try {
            text = new TextDecoder("windows-1252").decode(await file.arrayBuffer());
          } catch {
          }
        let rows = parseCSV(text);
        if (rows.length < 1) {
          toast("Arquivo vazio", "err");
          return;
        }
        parsed = { rows }, buildMapping(el, parsed);
      }, f.dest.onchange = () => parsed && buildPreview(el, parsed);
    }
  });
}
function buildMapping(el, parsed) {
  let rows = parsed.rows, headerIdx = rows.findIndex((r) => r.some((c) => parseDate(c)) && r.some((c) => isFinite(parseMoney(c)) && /\d/.test(c) && !parseDate(c))), head = headerIdx > 0 ? rows[headerIdx - 1] : rows[0].map((_, i) => `Coluna ${i + 1}`), sample = rows[Math.max(0, headerIdx)] || rows[0], guess = (test, avoid = []) => sample.findIndex((c, i) => !avoid.includes(i) && test(c, i)), dCol = guess((c) => !!parseDate(c)), hn = head.map((h) => normalize(h)), vCol = hn.findIndex((h) => /valor|amount|quantia/.test(h));
  vCol < 0 && (vCol = guess((c, i) => i !== dCol && /\d/.test(c) && isFinite(parseMoney(c)) && !parseDate(c), [dCol]));
  let sCol = hn.findIndex((h) => /descri|histor|title|estabelec|lancamento|memo/.test(h));
  sCol < 0 && (sCol = sample.findIndex((c, i) => i !== dCol && i !== vCol && /[a-z]/i.test(c))), parsed.start = Math.max(0, headerIdx);
  let cols = head.map((h, i) => opt(i, `${h || "Coluna " + (i + 1)} \u2014 ex.: ${String(sample[i] || "").slice(0, 24)}`, "")).join(""), sel = (name, v) => `<select name="${name}">${cols.replace(`value="${v}"`, `value="${v}" selected`)}</select>`;
  el.querySelector("#map").innerHTML = `<div class="row">${field("Coluna da data", sel("cDate", dCol))}${field("Coluna da descri\xE7\xE3o", sel("cDesc", sCol))}${field("Coluna do valor", sel("cVal", vCol))}</div>
    ${field("Como os valores aparecem", `<select name="sign">${opt("neg", "Despesas s\xE3o negativas (extrato de conta)", "neg")}${opt("pos", "Despesas s\xE3o positivas (fatura de cart\xE3o)", "")}</select>`)}`, el.querySelector("[name=dest]").value !== "conta" && (el.querySelector("[name=sign]").value = "pos"), el.querySelectorAll("#map select").forEach((s) => s.onchange = () => buildPreview(el, parsed)), buildPreview(el, parsed);
}
function suggestAction(item, dest) {
  if (dest !== "conta") return item.amount < 0 ? "ignorar" : "compra";
  let n = normalize(item.desc);
  if (item.amount < 0 && /fatura|pagamento cartao|pgto cartao|pag fat/.test(n)) {
    let c = activeCards().find((c2) => n.includes(normalize(c2.name))) || activeCards()[0];
    if (c) return "fatura:" + c.id;
  }
  if (item.amount > 0) {
    for (let inc of state.incomes) {
      let k2 = monthKey(item.date), occ = incomeOccurrences(k2).find((o) => o.income.id === inc.id);
      if (occ && !occ.received && Math.abs(occ.expected - item.amount) <= occ.expected * 0.1 && Math.abs(diffDays(occ.expectedDate, item.date)) <= 6) return "inc:" + inc.id;
    }
    return "receita";
  }
  let k = monthKey(item.date), b = billOccurrences(k, "conta").find((o) => !o.tx && Math.abs(o.amount + item.amount) <= o.amount * 0.05 + 0.01 && Math.abs(diffDays(o.dueDate, item.date)) <= 7);
  return b ? "bill:" + b.bill.id : "despesa";
}
function buildPreview(el, parsed) {
  let f = el.querySelector("#imp");
  if (!f.cDate) return;
  let dest = f.dest.value, cD = +f.cDate.value, cS = +f.cDesc.value, cV = +f.cVal.value, signPos = f.sign.value === "pos", existing = new Set([...state.transactions, ...state.purchases, ...state.payments].map((t) => t.importKey).filter(Boolean)), items = [];
  for (let r of parsed.rows.slice(parsed.start)) {
    let date = parseDate(r[cD]), v = parseMoney(r[cV]);
    if (!date || !isFinite(v) || v === 0) continue;
    signPos && (v = -v);
    let desc = (r[cS] || "").replace(/\s+/g, " ").trim() || "Sem descri\xE7\xE3o", it = { date, desc, amount: v };
    it.key = importKey(date, Math.abs(v), desc), it.dup = existing.has(it.key), it.action = it.dup ? "ignorar" : suggestAction({ ...it, amount: v }, dest), it.cat = guessCategory(desc), items.push(it);
  }
  parsed.items = items, parsed.dest = dest;
  let catOpts = (sel) => state.categories.map((c) => opt(c.id, `${c.icon} ${c.name}`, sel)).join(""), actOpts = (it) => {
    if (dest !== "conta") return opt("compra", "Compra no cart\xE3o", it.action) + opt("ignorar", "Ignorar", it.action);
    let h = it.amount < 0 ? opt("despesa", "Despesa", it.action) : opt("receita", "Receita avulsa", it.action);
    return it.amount > 0 ? h += state.incomes.map((i) => opt("inc:" + i.id, "Recebimento: " + i.name, it.action)).join("") : (h += state.bills.filter((b) => b.method !== "cartao").map((b) => opt("bill:" + b.id, "Pagamento: " + b.description, it.action)).join(""), h += activeCards().map((c) => opt("fatura:" + c.id, "Pagamento fatura " + c.name, it.action)).join("")), h + opt("ignorar", "Ignorar", it.action);
  };
  el.querySelector("#prev").innerHTML = items.length ? `<p class="muted">${items.length} lan\xE7amento(s) encontrados${items.some((i) => i.dup) ? ` \xB7 ${items.filter((i) => i.dup).length} j\xE1 importado(s) antes (marcados como Ignorar)` : ""}. Revise a a\xE7\xE3o e a categoria de cada um.</p>
    <div class="table-wrap imp"><table class="table"><thead><tr><th>Data</th><th>Descri\xE7\xE3o</th><th class="r">Valor</th><th>A\xE7\xE3o</th><th>Categoria</th></tr></thead><tbody>
    ${items.map((it, i) => `<tr class="${it.dup ? "dim" : ""}"><td>${fmtDay(it.date)}</td><td>${esc(it.desc)}</td><td class="r ${it.amount > 0 ? "pos" : ""}">${brl(it.amount)}</td><td><select data-a="${i}">${actOpts(it)}</select></td><td><select data-c="${i}">${catOpts(it.cat)}</select></td></tr>`).join("")}
    </tbody></table></div>` : '<p class="banner lv-warn">Nenhuma linha v\xE1lida. Confira as colunas de data e valor.</p>', el.querySelectorAll("[data-a]").forEach((s) => s.onchange = () => {
    items[+s.dataset.a].action = s.value;
  }), el.querySelectorAll("[data-c]").forEach((s) => s.onchange = () => {
    items[+s.dataset.c].cat = s.value;
  });
}
async function doImport(el, parsed) {
  if (!parsed || !parsed.items) throw new Error("Selecione um arquivo CSV.");
  let tx = [], pur = [], pays = [];
  for (let it of parsed.items) {
    let a = it.action;
    if (a === "ignorar") continue;
    let amt = Math.abs(it.amount), cat = catById(it.cat);
    if (a === "compra") pur.push({ id: uid(), cardId: parsed.dest, description: it.desc, amount: amt, installments: 1, date: it.date, categoryId: it.cat, priority: cat.priority || "necessario", importKey: it.key });
    else if (a === "despesa") tx.push({ id: uid(), type: "despesa", description: it.desc, amount: amt, date: it.date, categoryId: it.cat, priority: cat.priority || "necessario", paid: !0, importKey: it.key });
    else if (a === "receita") tx.push({ id: uid(), type: "receita", description: it.desc, amount: amt, date: it.date, paid: !0, importKey: it.key });
    else if (a.startsWith("inc:")) {
      let inc = state.incomes.find((i) => i.id === a.slice(4));
      tx.push({ id: uid(), type: "receita", description: inc ? inc.name : it.desc, amount: amt, date: it.date, paid: !0, incomeId: a.slice(4), refMonth: monthKey(it.date), importKey: it.key });
    } else if (a.startsWith("bill:")) {
      let b = state.bills.find((x) => x.id === a.slice(5));
      tx.push({ id: uid(), type: "despesa", description: b ? b.description : it.desc, amount: amt, date: it.date, categoryId: b ? b.categoryId : it.cat, priority: b ? b.priority : "essencial", paid: !0, billId: a.slice(5), refMonth: monthKey(it.date), importKey: it.key });
    } else if (a.startsWith("fatura:")) {
      let card = cardById(a.slice(7)), open = openInvoiceKey(card, it.date), key = addMonths(open, -1);
      for (let k of monthRange(addMonths(open, -3), open)) {
        let inf = invoiceInfo(card, k);
        if (inf.remaining > 0 && inf.closeDate <= it.date) {
          key = k;
          break;
        }
      }
      pays.push({ id: uid(), cardId: card.id, invKey: key, amount: amt, date: it.date, importKey: it.key });
    }
  }
  if (!tx.length && !pur.length && !pays.length) throw new Error("Nenhum lan\xE7amento selecionado para importar.");
  await saveMany("transactions", tx), await saveMany("purchases", pur), await saveMany("payments", pays), toast(`${tx.length + pur.length + pays.length} lan\xE7amento(s) importado(s)`), changed();
}
function exportICS() {
  let t = today(), months = monthRange(currentMonth(), addMonths(currentMonth(), 11)), lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Rumo Financas//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"], stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""), escI = (s) => String(s).replace(/[\\;,]/g, (m) => "\\" + m).replace(/\n/g, "\\n"), add = (date, summary, desc, uidStr) => {
    if (date < t) return;
    let d = date.replace(/-/g, ""), d2 = addDays(date, 1).replace(/-/g, "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uidStr}@rumo`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d}`,
      `DTEND;VALUE=DATE:${d2}`,
      `SUMMARY:${escI(summary)}`,
      `DESCRIPTION:${escI(desc)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escI(summary)}`,
      `TRIGGER:-P${Math.max(1, state.settings.alertDays) - 1}DT15H`,
      "END:VALARM",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escI(summary)}`,
      "TRIGGER:PT9H",
      "END:VALARM",
      "END:VEVENT"
    );
  };
  for (let k of months) {
    for (let o of billOccurrences(k, "conta")) o.paid || add(o.dueDate, `\u{1F4B8} Vence: ${o.bill.description}`, `Valor: ${brlRaw(o.amount)}`, `bill-${o.bill.id}-${k}`);
    for (let c of activeCards()) {
      let inf = invoiceInfo(c, k);
      add(inf.dueDate, `\u{1F4B3} Fatura ${c.name}`, `Valor atual: ${brlRaw(inf.total)} (confira no app)`, `inv-${c.id}-${k}`);
    }
    for (let o of incomeOccurrences(k)) o.received || add(o.expectedDate, `\u{1F4B0} Recebimento: ${o.income.name}`, `Previsto: ${brlRaw(o.amount)}`, `inc-${o.income.id}-${k}`);
  }
  lines.push("END:VCALENDAR"), download("rumo-vencimentos.ics", lines.join(`\r
`), "text/calendar;charset=utf-8"), toast("Arquivo de calend\xE1rio gerado. Abra-o para adicionar os lembretes.", "ok", 4500);
}
async function enableNotifications() {
  return "Notification" in window ? await Notification.requestPermission() !== "granted" ? (toast("Permiss\xE3o de notifica\xE7\xE3o negada.", "warn"), await saveSettings({ notifications: !1 }), !1) : (await saveSettings({ notifications: !0, lastNotify: "" }), await checkNotifications(!0), !0) : (toast("Este dispositivo n\xE3o permite notifica\xE7\xF5es do app. Use a exporta\xE7\xE3o para o calend\xE1rio.", "warn", 5e3), !1);
}
async function checkNotifications(force = !1) {
  let s = state.settings;
  if (!s.notifications || !("Notification" in window) || Notification.permission !== "granted") return;
  let t = today();
  if (!force && s.lastNotify === t) return;
  let al = dueAlerts(s.alertDays);
  if (await saveSettings({ lastNotify: t }), !al.length) {
    force && show("Rumo", "Notifica\xE7\xF5es ativadas. Nenhuma conta vencendo nos pr\xF3ximos dias.");
    return;
  }
  let late = al.filter((a) => a.late).length, body = al.slice(0, 5).map((a) => `${a.late ? "ATRASADA" : fmtDay(a.date)} \xB7 ${a.label}: ${brlRaw(-a.amount)}`).join(`
`);
  show(late ? `${late} conta(s) em atraso` : `${al.length} conta(s) vencendo em breve`, body);
}
async function show(title, body) {
  try {
    let reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    reg && reg.showNotification ? await reg.showNotification(title, { body, icon: "icon-192.png", badge: "icon-192.png", tag: "rumo-vencimentos" }) : new Notification(title, { body, icon: "icon-192.png" });
  } catch (e) {
    console.warn(e);
  }
}

// rumo/js/views/dashboard.js
var dashboard_exports = {};
__export(dashboard_exports, {
  payEvent: () => payEvent,
  render: () => render
});

// rumo/js/charts.js
function niceMax(v) {
  if (v <= 0) return 100;
  let p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function legend(series) {
  return series.length < 2 ? "" : `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("")}</div>`;
}
function barChart({ labels, series, height = 220, stacked = !1, highlight = -1, axisFmt = brlShort, tipFmt = brl, width = 480 }) {
  let W = width, H = height, pl = 48, pr = 8, pt = 12, pb = 28, iw = W - pl - pr, ih = H - pt - pb, maxV = 0, minV = 0;
  labels.forEach((_, i) => {
    if (stacked) {
      let pos = 0, neg = 0;
      series.forEach((s) => {
        let v = s.values[i] || 0;
        v >= 0 ? pos += v : neg += v;
      }), maxV = Math.max(maxV, pos), minV = Math.min(minV, neg);
    } else series.forEach((s) => {
      maxV = Math.max(maxV, s.values[i] || 0), minV = Math.min(minV, s.values[i] || 0);
    });
  });
  let top = niceMax(maxV), bot = minV < 0 ? -niceMax(-minV) : 0, y = (v) => pt + ih * (top - v) / (top - bot), gw = iw / labels.length, bw = stacked ? Math.min(36, gw * 0.6) : Math.min(22, gw * 0.75 / series.length), g = "";
  for (let k = 0; k <= 4; k++) {
    let v = bot + (top - bot) * k / 4, yy = y(v);
    g += `<line x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}" class="gl"/><text x="${pl - 6}" y="${yy + 4}" text-anchor="end" class="axis">${isHidden() ? "" : axisFmt(v)}</text>`;
  }
  return labels.forEach((lab, i) => {
    let cx = pl + gw * i + gw / 2;
    if (highlight === i && (g += `<rect x="${pl + gw * i + 2}" y="${pt}" width="${gw - 4}" height="${ih}" class="hl" rx="6"/>`), stacked) {
      let pos = 0, neg = 0;
      series.forEach((s) => {
        let v = s.values[i] || 0;
        if (!v) return;
        let a = v >= 0 ? pos : neg, b = a + v;
        v >= 0 ? pos = b : neg = b;
        let y1 = y(Math.max(a, b)), h = Math.abs(y(a) - y(b));
        g += `<rect x="${cx - bw / 2}" y="${y1}" width="${bw}" height="${Math.max(0.5, h)}" style="fill:${s.color}" rx="3"><title>${esc(s.name)}: ${tipFmt(v)}</title></rect>`;
      });
    } else {
      let start2 = cx - bw * series.length / 2;
      series.forEach((s, j) => {
        let v = s.values[i] || 0, y1 = y(Math.max(0, v)), h = Math.abs(y(v) - y(0));
        g += `<rect x="${start2 + j * bw + 1}" y="${y1}" width="${bw - 2}" height="${Math.max(0.5, h)}" style="fill:${s.color}" rx="3"><title>${esc(s.name)} \xB7 ${esc(lab)}: ${tipFmt(v)}</title></rect>`;
      });
    }
    (labels.length <= 8 || i % Math.ceil(labels.length / 8) === 0) && (g += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="axis">${esc(lab)}</text>`);
  }), bot < 0 && (g += `<line x1="${pl}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}" class="zero"/>`), `<div class="chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img">${g}</svg>${legend(series)}</div>`;
}
function lineChart({ labels, series, height = 220, area = !0, axisFmt = brlShort, tipFmt = brl, width = 480 }) {
  let W = width, H = height, pl = 48, pr = 26, pt = 12, pb = 28, iw = W - pl - pr, ih = H - pt - pb, all = series.flatMap((s) => s.values.filter((v) => v != null)), maxV = Math.max(0, ...all), minV = Math.min(0, ...all), top = niceMax(maxV), bot = minV < 0 ? -niceMax(-minV) : 0, y = (v) => pt + ih * (top - v) / (top - bot), x = (i) => pl + (labels.length === 1 ? iw / 2 : iw * i / (labels.length - 1)), g = "";
  for (let k = 0; k <= 4; k++) {
    let v = bot + (top - bot) * k / 4, yy = y(v);
    g += `<line x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}" class="gl"/><text x="${pl - 6}" y="${yy + 4}" text-anchor="end" class="axis">${isHidden() ? "" : axisFmt(v)}</text>`;
  }
  bot < 0 && (g += `<line x1="${pl}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}" class="zero"/>`);
  let step = Math.ceil(labels.length / 8);
  return labels.forEach((l, i) => {
    i % step === 0 && (g += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="axis">${esc(l)}</text>`);
  }), series.forEach((s) => {
    let pts = s.values.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean);
    if (!pts.length) return;
    let d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    area && series.length === 1 && (g += `<path d="${d} L${pts[pts.length - 1][0]},${y(Math.max(0, bot))} L${pts[0][0]},${y(Math.max(0, bot))} Z" style="fill:${s.color}" opacity=".12"/>`), g += `<path d="${d}" fill="none" style="stroke:${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" ${s.dashed ? 'stroke-dasharray="6 5"' : ""}/>`, s.values.forEach((v, i) => {
      v != null && (g += `<circle cx="${x(i)}" cy="${y(v)}" r="3.5" style="fill:${s.color}"><title>${esc(s.name)} \xB7 ${esc(labels[i])}: ${tipFmt(v)}</title></circle>`);
    });
  }), `<div class="chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img">${g}</svg>${legend(series)}</div>`;
}
function donut({ items, size = 180, center = "", sub = "" }) {
  let total = items.reduce((a, i) => a + Math.max(0, i.value), 0), r = 70, c = 2 * Math.PI * r, off = 0, arcs = "";
  return total <= 0 ? arcs = `<circle r="${r}" cx="90" cy="90" fill="none" style="stroke:var(--line)" stroke-width="22"/>` : items.forEach((i) => {
    let len = c * Math.max(0, i.value) / total;
    arcs += `<circle r="${r}" cx="90" cy="90" fill="none" style="stroke:${i.color}" stroke-width="22" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}" transform="rotate(-90 90 90)"><title>${esc(i.label)}: ${brl(i.value)}</title></circle>`, off += len;
  }), `<div class="donut-wrap"><svg viewBox="0 0 180 180" width="${size}" height="${size}">${arcs}<text x="90" y="88" text-anchor="middle" class="donut-c">${esc(center)}</text><text x="90" y="108" text-anchor="middle" class="axis">${esc(sub)}</text></svg>
  <ul class="donut-legend">${items.map((i) => `<li><i style="background:${i.color}"></i><span>${esc(i.label)}</span><b>${brl(i.value)}</b><small>${total ? Math.round(i.value / total * 100) : 0}%</small></li>`).join("")}</ul></div>`;
}
function progress(value, max, { level = null, thin = !1 } = {}) {
  let p = max > 0 ? Math.min(100, value / max * 100) : 0, lv = level || (p >= 100 ? "crit" : p >= 80 ? "warn" : "ok");
  return `<div class="bar ${thin ? "thin" : ""}"><span class="lv-${lv}" style="width:${p.toFixed(1)}%"></span></div>`;
}
function gauge(ratio, level) {
  let p = Math.max(0, Math.min(1, ratio)), a = Math.PI * (1 - p), x = 60 + 48 * Math.cos(a), y = 60 - 48 * Math.sin(a);
  return `<svg viewBox="0 0 120 70" class="gauge"><path d="M12 60 A48 48 0 0 1 108 60" fill="none" style="stroke:var(--line)" stroke-width="10" stroke-linecap="round"/>
  ${p > 0 ? `<path d="M12 60 A48 48 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}" fill="none" style="stroke:var(--${level})" stroke-width="10" stroke-linecap="round"/>` : ""}</svg>`;
}

// rumo/js/views/dashboard.js
var LV = { ok: "Equilibrado", warn: "Aten\xE7\xE3o", crit: "Cr\xEDtico" };
function render(el) {
  let key = currentMonth(), h = overallHealth(), s = h.safe, m = h.month, c = h.commit, balance = accountBalance(), reserved = totalReserved(), free = round2(balance - reserved), occ = incomeOccurrences(key), extraIncome = sum(state.transactions.filter((t) => t.type === "receita" && !t.incomeId && t.paid && monthKey(t.date) === key), (t) => t.amount), incReceived = round2(sum(occ.filter((o) => o.received), (o) => o.amount) + extraIncome), incExpected = round2(sum(occ, (o) => o.amount) + extraIncome), exp = expensesInMonth(key, { realized: !1 }), paidConta = sum(exp.filter((e) => e.source === "conta" && e.paid), (e) => e.amount), onCard = sum(exp.filter((e) => e.source === "cartao"), (e) => e.amount), pending = exp.filter((e) => e.source === "conta" && !e.paid), pendingTotal = sum(pending, (e) => e.amount), ms = monthSummary(key), goals = state.goals.map(goalInfo).sort((a, b) => a.pct - b.pct), cards = activeCards().map((c2) => cardSummary(c2)), openTotal = sum(cards, (x) => x.open.total), alerts = dueAlerts(Math.max(7, state.settings.alertDays)), cats = byCategory(exp).slice(0, 6), hello = (/* @__PURE__ */ new Date()).getHours() < 12 ? "Bom dia" : (/* @__PURE__ */ new Date()).getHours() < 18 ? "Boa tarde" : "Boa noite";
  el.innerHTML = `
  <div class="page-h">
    <div><h1>${hello}${state.settings.userName ? ", " + esc(state.settings.userName) : ""}</h1><p class="muted">${monthLabel(key)} \xB7 hoje, ${fmtDate(today())}</p></div>
  </div>

  <section class="health lv-${h.level}">
    <div class="health-pill">${h.level === "ok" ? icon("check", 18) : icon("info", 18)} ${LV[h.level]}</div>
    <div class="health-r">${h.reasons.map((r) => `<span>${esc(r)}</span>`).join("")}</div>
  </section>

  <div class="grid kpis">
    <article class="card kpi hero">
      <header><span>Saldo dispon\xEDvel</span><button class="link" data-act="adjust">Ajustar</button></header>
      <div class="kpi-v ${free < 0 ? "neg" : ""}">${brl(free)}</div>
      <p class="muted">Em conta ${brl(balance)} \xB7 Reservado em metas ${brl(reserved)}</p>
    </article>
    <article class="card kpi">
      <header><span>Dispon\xEDvel at\xE9 ${s.next ? "o pr\xF3ximo recebimento" : "os pr\xF3ximos 30 dias"}</span></header>
      <div class="kpi-v ${s.safe < 0 ? "neg" : ""}">${brl(s.safe)}</div>
      <p class="muted">${s.next ? `${esc(s.next.income.name)} em ${fmtDate(s.nextDate)} (${s.days} dia${s.days > 1 ? "s" : ""})` : "Cadastre suas receitas"}</p>
      <div class="split"><div><small>Por dia</small><b>${brl(s.daily)}</b></div><div><small>Por semana</small><b>${brl(s.weekly)}</b></div></div>
      ${calcBox([`Saldo dispon\xEDvel hoje: ${brl(s.free)}`, `+ Recebimentos at\xE9 ${fmtDate(s.nextDate)}: ${brl(s.beforeIn)}`, `\u2212 Contas, faturas e reservas at\xE9 ${fmtDate(s.nextDate)}: ${brl(s.beforeOut)}`, `= ${brl(s.untilNext)}`, `\u2212 Reserva para contas que o pr\xF3ximo recebimento n\xE3o cobre (at\xE9 ${fmtDate(s.horizon)}): ${brl(s.extraReserve)}`, `= Dispon\xEDvel: ${brl(s.safe)}`, `Por dia: ${brl(Math.max(0, s.safe))} \xF7 ${s.days} dia(s) = ${brl(s.daily)}`, `Reserva planejada para metas: ${state.settings.savingsPct}% de cada recebimento (altere em Ajustes)`])}
    </article>
    <article class="card kpi">
      <header><span>Previs\xE3o para ${fmtDate(m.end)}</span></header>
      <div class="kpi-v ${m.forecast < 0 ? "neg" : ""}">${brl(m.forecast)}</div>
      <p class="muted">Saldo em conta previsto no fim do m\xEAs</p>
      ${calcBox([`Saldo em conta hoje: ${brl(m.balance)}`, `+ Receitas a receber no m\xEAs: ${brl(m.incomes)}`, `\u2212 Contas e faturas a pagar no m\xEAs: ${brl(m.bills)}`, `\u2212 Gastos do dia a dia estimados: ${brl(m.avg.perDay)}/dia \xD7 ${m.daysLeft} dias = ${brl(m.variable)}`, `  (m\xE9dia dos gastos avulsos em conta desde ${fmtDate(m.avg.from)})`, `= ${brl(m.forecast)}`])}
    </article>
    <article class="card kpi">
      <header><span>Comprometimento da renda</span><span class="tag lv-${healthLevel(c.ratio)}">${LV[healthLevel(c.ratio)]}</span></header>
      <div class="gauge-row">${gauge(c.ratio, healthLevel(c.ratio))}<div class="kpi-v sm">${pct(c.ratio)}</div></div>
      ${calcBox([`Contas fixas do m\xEAs: ${brl(c.fixed)}`, `+ Faturas que vencem no m\xEAs: ${brl(c.invoices)}`, `\xF7 Renda prevista do m\xEAs: ${brl(c.income)}`, `= ${pct(c.ratio, 1)}`, `Faixas: at\xE9 ${state.settings.healthGood}% equilibrado \xB7 at\xE9 ${state.settings.healthWarn}% aten\xE7\xE3o \xB7 acima cr\xEDtico`])}
    </article>
  </div>

  <div class="grid two">
    <article class="card">
      <header class="card-h"><h3>Receitas do m\xEAs</h3><button class="link" data-act="income">${icon("plus", 16)} Receita avulsa</button></header>
      <div class="pair"><div><small>Recebidas</small><b class="pos">${brl(incReceived)}</b></div><div><small>Previstas</small><b>${brl(incExpected)}</b></div></div>
      ${progress(incReceived, incExpected, { level: "ok" })}
      <ul class="rows">${occ.map((o, i) => `<li><div><b>${esc(o.income.name)}</b><small>${o.received ? "Recebido em " + fmtDate(o.date) : "Previsto para " + fmtDate(o.expectedDate) + " (" + weekdayName(o.expectedDate) + ")"}</small></div>
        <span class="amt">${brl(o.amount)}</span>${o.received ? `<span class="tag lv-ok">${icon("check", 14)} Recebido</span>` : `<button class="btn sm" data-receive="${i}">Receber</button>`}</li>`).join("") || `<li class="muted">${state.incomes.length ? `Nenhum recebimento previsto para este m\xEAs.${s.next ? ` Pr\xF3ximo: ${esc(s.next.income.name)} em ${fmtDate(s.nextDate)}.` : ""}` : "Nenhuma fonte de renda cadastrada."}</li>`}</ul>
    </article>
    <article class="card">
      <header class="card-h"><h3>Despesas do m\xEAs</h3><a class="link" href="#lancamentos">Ver todas</a></header>
      <div class="pair three"><div><small>Pagas (conta)</small><b>${brl(paidConta)}</b></div><div><small>No cart\xE3o</small><b>${brl(onCard)}</b></div><div><small>Pendentes</small><b class="${pendingTotal ? "warn-t" : ""}">${brl(pendingTotal)}</b></div></div>
      <div class="pair"><div><small>Economizado no m\xEAs</small><b class="${ms.saved < 0 ? "neg" : "pos"}">${brl(ms.saved)}</b></div><div><small>Taxa de economia</small><b>${pct(ms.rate)}</b></div></div>
      ${calcBox([`Receitas recebidas no m\xEAs: ${brl(ms.income)}`, `\u2212 Despesas realizadas (conta + compras/parcelas do cart\xE3o no m\xEAs): ${brl(ms.expenses)}`, `= Economizado: ${brl(ms.saved)} (${pct(ms.rate, 1)} da renda)`])}
    </article>
  </div>

  <div class="grid two">
    <article class="card">
      <header class="card-h"><h3>Pr\xF3ximos vencimentos</h3><a class="link" href="#calendario">Calend\xE1rio</a></header>
      ${alerts.length ? `<ul class="rows">${alerts.slice(0, 8).map((e, i) => `<li class="${e.late ? "late" : ""}"><div><b>${esc(e.label)}</b><small>${e.late ? "Em atraso" : fmtDate(e.date) + " \xB7 " + (diffDays(today(), e.date) === 0 ? "hoje" : "em " + diffDays(today(), e.date) + " dia(s)")}</small></div><span class="amt">${brl(-e.amount)}</span><button class="btn sm" data-pay="${i}">Pagar</button></li>`).join("")}</ul>` : '<p class="muted">Nada vencendo nos pr\xF3ximos dias. \u{1F389}</p>'}
    </article>
    <article class="card">
      <header class="card-h"><h3>Cart\xF5es</h3><a class="link" href="#cartoes">Detalhes</a></header>
      ${cards.length ? `<div class="pair"><div><small>Faturas abertas</small><b>${brl(openTotal)}</b></div></div><ul class="rows">${cards.map((x, i) => `<li><div><b><i class="dot" style="background:${x.open.card.color}"></i>${esc(x.open.card.name)}</b><small>Aberta ${brl(x.open.total)} \xB7 fecha ${fmtDay(x.open.closeDate)} \xB7 dispon\xEDvel ${brl(x.usage.available)}</small>${progress(x.usage.used, x.open.card.limit, { thin: !0 })}</div>
        ${x.toPay ? `<div class="r"><span class="amt">${brl(x.toPay.remaining)}</span><small class="${x.toPay.status === "vencida" ? "neg" : ""}">${x.toPay.status === "vencida" ? "vencida" : "vence"} ${fmtDay(x.toPay.dueDate)}</small></div><button class="btn sm" data-inv="${i}">Pagar</button>` : '<span class="tag">Em dia</span>'}</li>`).join("")}</ul>` : empty("Nenhum cart\xE3o cadastrado.", '<a class="btn sm" href="#cartoes">Cadastrar cart\xE3o</a>')}
    </article>
  </div>

  <div class="grid two">
    <article class="card">
      <header class="card-h"><h3>Gastos por categoria</h3><a class="link" href="#orcamento">Limites</a></header>
      ${cats.length ? `<ul class="cat-bars">${cats.map((x) => `<li><div class="cb-h"><span>${x.cat.icon} ${esc(x.cat.name)}</span><b>${brl(x.total)}${x.cat.limit ? ` <small>/ ${brl(x.cat.limit)}</small>` : ""}</b></div>${x.cat.limit ? progress(x.total, x.cat.limit) : `<div class="bar"><span style="width:${Math.min(100, x.total / cats[0].total * 100)}%;background:${x.cat.color}"></span></div>`}</li>`).join("")}</ul>` : '<p class="muted">Sem despesas neste m\xEAs ainda.</p>'}
    </article>
    <article class="card">
      <header class="card-h"><h3>Metas</h3><a class="link" href="#metas">Ver metas</a></header>
      ${goals.length ? `<ul class="cat-bars">${goals.slice(0, 4).map((g) => `<li><div class="cb-h"><span>${g.goal.icon} ${esc(g.goal.name)}</span><b>${pct(g.pct)}</b></div>${progress(g.acc, g.target, { level: "ok" })}<small class="muted">${brl(g.acc)} de ${brl(g.target)}${g.monthlyNeeded ? ` \xB7 guardar ${brl(g.monthlyNeeded)}/m\xEAs` : ""}</small></li>`).join("")}</ul>` : empty("Nenhuma meta cadastrada.", '<a class="btn sm" href="#metas">Criar meta</a>')}
    </article>
  </div>`, el.querySelector("[data-act=adjust]").onclick = () => adjustBalanceForm(), el.querySelector("[data-act=income]").onclick = () => incomeTxForm(), el.querySelectorAll("[data-receive]").forEach((b) => b.onclick = () => incomeTxForm(null, occ[+b.dataset.receive])), el.querySelectorAll("[data-inv]").forEach((b) => b.onclick = () => payInvoiceForm(cards[+b.dataset.inv].toPay)), el.querySelectorAll("[data-pay]").forEach((b) => b.onclick = () => payEvent(alerts[+b.dataset.pay]));
}
function payEvent(e) {
  if (e.kind === "fatura") return payInvoiceForm(e.ref);
  if (e.ref && e.ref.kind === "bill") return payBillForm(e.ref);
  if (e.ref && e.ref.type === "despesa") return expenseForm(e.ref);
}

// rumo/js/views/transactions.js
var transactions_exports = {};
__export(transactions_exports, {
  render: () => render2
});
var flt = { month: null, type: "todos", cat: "", prio: "", status: "", q: "" };
function collect() {
  let key = flt.month, rows = [];
  for (let t of state.transactions)
    monthKey(t.date) === key && rows.push({ kind: t.type, date: t.date, amount: t.amount, description: t.description, categoryId: t.categoryId, priority: t.priority, paid: t.paid, ref: t, source: "conta" });
  for (let p of state.purchases) {
    let card = cardById(p.cardId);
    if (monthKey(p.date) === key) rows.push({ kind: "cartao", date: p.date, amount: p.amount, description: p.description, categoryId: p.categoryId, priority: p.priority, paid: !0, ref: p, source: "cartao", card });
    else if (flt.type === "parcelas") {
      let ins = installments(p).find((i) => i.competence === key && i.i > 1);
      ins && rows.push({ kind: "parcela", date: `${key}-01`, amount: ins.amount, description: `${p.description} (${ins.i}/${ins.n})`, categoryId: p.categoryId, priority: p.priority, paid: !0, ref: p, source: "cartao", card });
    }
  }
  let q = normalize(flt.q);
  return rows.filter((r) => !(flt.type === "despesas" && r.kind !== "despesa" || flt.type === "receitas" && r.kind !== "receita" || flt.type === "cartao" && r.kind !== "cartao" || flt.type === "parcelas" && r.kind !== "parcela" || flt.cat && r.categoryId !== flt.cat || flt.prio && r.priority !== flt.prio || flt.status === "pagos" && !r.paid || flt.status === "pendentes" && r.paid || q && !normalize(r.description + " " + catById(r.categoryId).name).includes(q))).sort((a, b) => b.date.localeCompare(a.date) || (b.ref.createdAt || 0) - (a.ref.createdAt || 0));
}
function render2(el) {
  flt.month || (flt.month = currentMonth());
  let rows = collect(), inc = sum(rows.filter((r) => r.kind === "receita"), (r) => r.amount), out = sum(rows.filter((r) => r.kind === "despesa"), (r) => r.amount), card = sum(rows.filter((r) => r.kind === "cartao" || r.kind === "parcela"), (r) => r.amount), groups = {};
  rows.forEach((r) => (groups[r.date] = groups[r.date] || []).push(r)), el.innerHTML = `
  <div class="page-h"><div><h1>Lan\xE7amentos</h1><p class="muted">Toque em um lan\xE7amento para editar ou excluir</p></div>
    <div class="actions"><button class="btn ghost" data-act="inc">${icon("plus", 18)} Receita</button><button class="btn primary" data-act="exp">${icon("plus", 18)} Despesa</button></div></div>
  <div class="toolbar">
    <div class="month-nav"><button class="icon-btn" data-m="-1" aria-label="M\xEAs anterior">${icon("left")}</button><b>${monthLabel(flt.month)}</b><button class="icon-btn" data-m="1" aria-label="Pr\xF3ximo m\xEAs">${icon("right")}</button></div>
    <div class="search">${icon("search", 18)}<input type="search" placeholder="Buscar" value="${esc(flt.q)}" id="q"></div>
  </div>
  <div class="filters">
    <select id="ft">${opt("todos", "Todos os tipos", flt.type)}${opt("despesas", "Despesas (conta)", flt.type)}${opt("receitas", "Receitas", flt.type)}${opt("cartao", "Compras no cart\xE3o", flt.type)}${opt("parcelas", "Parcelas de meses anteriores", flt.type)}</select>
    <select id="fc">${opt("", "Todas as categorias", flt.cat)}${state.categories.map((c) => opt(c.id, `${c.icon} ${c.name}`, flt.cat)).join("")}</select>
    <select id="fp">${opt("", "Toda classifica\xE7\xE3o", flt.prio)}${opt("essencial", "Essencial", flt.prio)}${opt("necessario", "Necess\xE1rio", flt.prio)}${opt("dispensavel", "Dispens\xE1vel", flt.prio)}</select>
    <select id="fs">${opt("", "Pagos e pendentes", flt.status)}${opt("pagos", "Somente pagos", flt.status)}${opt("pendentes", "Somente pendentes", flt.status)}</select>
  </div>
  <div class="pair three card"><div><small>Receitas</small><b class="pos">${brl(inc)}</b></div><div><small>Despesas em conta</small><b>${brl(out)}</b></div><div><small>Cart\xE3o</small><b>${brl(card)}</b></div></div>
  ${rows.length ? Object.keys(groups).map((d) => `<section class="day-group"><h4>${weekdayName(d)}, ${fmtDate(d)}</h4><ul class="tx-list">${groups[d].map((r) => row(r, rows.indexOf(r))).join("")}</ul></section>`).join("") : empty("Nenhum lan\xE7amento encontrado com esses filtros.")}
  `, el.querySelector("[data-act=exp]").onclick = () => expenseForm(), el.querySelector("[data-act=inc]").onclick = () => incomeTxForm(), el.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
    flt.month = addMonths(flt.month, +b.dataset.m), render2(el);
  }), el.querySelector("#q").oninput = debounce((e) => {
    flt.q = e.target.value, render2(el);
    let q = el.querySelector("#q");
    q.focus(), q.setSelectionRange(q.value.length, q.value.length);
  }, 300), el.querySelector("#ft").onchange = (e) => {
    flt.type = e.target.value, render2(el);
  }, el.querySelector("#fc").onchange = (e) => {
    flt.cat = e.target.value, render2(el);
  }, el.querySelector("#fp").onchange = (e) => {
    flt.prio = e.target.value, render2(el);
  }, el.querySelector("#fs").onchange = (e) => {
    flt.status = e.target.value, render2(el);
  }, el.querySelectorAll("[data-row]").forEach((li) => li.onclick = () => openRow(rows[+li.dataset.row])), el.querySelectorAll("[data-quickpay]").forEach((b) => b.onclick = async (e) => {
    e.stopPropagation();
    let r = rows[+b.dataset.quickpay];
    await save("transactions", { ...r.ref, paid: !0 }), toast("Marcado como pago"), changed();
  });
}
function openRow(r) {
  return r.kind === "receita" ? incomeTxForm(r.ref) : r.kind === "ajuste" ? adjustBalanceForm() : expenseForm(r.ref);
}
function row(r, i) {
  let c = catById(r.categoryId), isInc = r.kind === "receita", isAdj = r.kind === "ajuste", sub = isAdj ? "Ajuste de saldo" : isInc ? "Receita" + (r.paid ? "" : " \xB7 a receber") : [c.name, r.card ? `${r.card.name}${r.ref.installments > 1 && r.kind === "cartao" ? ` \xB7 ${r.ref.installments}x de ${brl(r.amount / r.ref.installments)}` : ""}` : null, PRIORITIES[r.priority] ? PRIORITIES[r.priority].label : null].filter(Boolean).join(" \xB7 "), sign = isInc || isAdj && r.amount >= 0 ? "+" : "\u2212";
  return `<li data-row="${i}" class="${r.paid ? "" : "pending"}">
    <span class="tx-ic" style="background:${isInc ? "var(--ok-bg)" : c.color + "22"}">${isInc ? "\u{1F4B0}" : isAdj ? "\u2696\uFE0F" : c.icon}</span>
    <div class="tx-main"><b>${esc(r.description)}</b><small>${esc(sub)}</small></div>
    ${!r.paid && r.kind === "despesa" ? `<button class="btn sm" data-quickpay="${i}">Pagar</button>` : ""}
    <span class="amt ${isInc || isAdj && r.amount >= 0 ? "pos" : ""}">${sign} ${brl(Math.abs(r.amount))}</span>
  </li>`;
}

// rumo/js/views/cards.js
var cards_exports = {};
__export(cards_exports, {
  invoiceSheet: () => invoiceSheet,
  render: () => render3
});
var selected = null;
function render3(el) {
  let cards = activeCards();
  if (!cards.length) {
    el.innerHTML = `<div class="page-h"><div><h1>Cart\xF5es de cr\xE9dito</h1></div></div>${empty("Cadastre seu cart\xE3o para controlar faturas, parcelas e limite.", `<button class="btn primary" data-act="new">${icon("plus", 18)} Cadastrar cart\xE3o</button>`)}`, el.querySelector("[data-act=new]").onclick = () => cardForm();
    return;
  }
  (!selected || !cardById(selected)) && (selected = cards[0].id);
  let card = cardById(selected), sum2 = cardSummary(card), invs = cardInvoices(card, 3, 12), future = invs.filter((i) => i.key >= sum2.open.key), cm = commitment(), subs = state.bills.filter((b) => b.method === "cartao" && b.cardId === card.id), pays = state.payments.filter((p) => p.cardId === card.id).sort((a, b) => b.date.localeCompare(a.date)), openIdx = invs.findIndex((i) => i.key === sum2.open.key);
  el.innerHTML = `
  <div class="page-h"><div><h1>Cart\xF5es de cr\xE9dito</h1><p class="muted">Faturas, parcelas, assinaturas e limite</p></div>
    <div class="actions"><button class="btn ghost" data-act="new">${icon("plus", 18)} Cart\xE3o</button><button class="btn ghost" data-act="sim">${icon("cart", 18)} Simular compra</button><button class="btn primary" data-act="buy">${icon("plus", 18)} Compra</button></div></div>
  <div class="tabs">${cards.map((c) => `<button class="tab ${c.id === card.id ? "on" : ""}" data-card="${c.id}"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</button>`).join("")}</div>
  ${healthLevel(cm.ratio) !== "ok" ? `<div class="banner lv-${healthLevel(cm.ratio)}">${icon("info", 18)} Contas fixas e faturas comprometem ${pct(cm.ratio)} da sua renda deste m\xEAs. Evite novas parcelas.</div>` : ""}

  <div class="grid kpis k3">
    <article class="card kpi" style="border-top:4px solid ${card.color}">
      <header><span>Limite dispon\xEDvel</span><button class="link" data-act="edit">Editar cart\xE3o</button></header>
      <div class="kpi-v">${brl(sum2.usage.available)}</div>
      ${progress(sum2.usage.used, card.limit)}
      <p class="muted">Usado ${brl(sum2.usage.used)} de ${brl(card.limit)} (${pct(sum2.usage.pct)}) \xB7 fecha dia ${card.closingDay}, vence dia ${card.dueDay}</p>
    </article>
    <article class="card kpi">
      <header><span>Fatura aberta (${monthShort(sum2.open.key)})</span><span class="tag">${STATUS_LABEL[sum2.open.status]}</span></header>
      <div class="kpi-v">${brl(sum2.open.total)}</div>
      <p class="muted">Fecha em ${fmtDate(sum2.open.closeDate)} \xB7 vence em ${fmtDate(sum2.open.dueDate)}</p>
      <button class="btn sm ghost" data-inv="${sum2.open.key}">Ver itens</button>
    </article>
    <article class="card kpi">
      <header><span>Fatura a pagar</span></header>
      ${sum2.toPay ? `<div class="kpi-v ${sum2.toPay.status === "vencida" ? "neg" : ""}">${brl(sum2.toPay.remaining)}</div><p class="muted">${sum2.toPay.status === "vencida" ? "Venceu" : "Vence"} em ${fmtDate(sum2.toPay.dueDate)} \xB7 fatura ${monthShort(sum2.toPay.key)}</p><button class="btn primary sm" data-act="pay">Pagar fatura</button>` : '<div class="kpi-v sm">Nenhuma</div><p class="muted">N\xE3o h\xE1 fatura fechada aguardando pagamento.</p>'}
    </article>
  </div>

  <article class="card">
    <header class="card-h"><h3>Proje\xE7\xE3o das pr\xF3ximas 12 faturas</h3></header>
    ${barChart({ labels: future.map((i) => monthShort(i.key)), series: [{ name: "Fatura", color: card.color, values: future.map((i) => i.total) }], height: 260, highlight: 0, width: 900 })}
    <div class="table-wrap"><table class="table"><thead><tr><th>Fatura</th><th>Vencimento</th><th>Itens</th><th class="r">Total</th><th class="r">Pago</th><th>Situa\xE7\xE3o</th><th></th></tr></thead><tbody>
    ${invs.map((i) => `<tr class="${i.key === sum2.open.key ? "hl" : ""}"><td><b>${monthLabel(i.key)}</b></td><td>${fmtDate(i.dueDate)}</td><td>${i.items.length}</td><td class="r">${brl(i.total)}</td><td class="r">${i.paid ? brl(i.paid) : "\u2014"}</td><td><span class="tag st-${i.status}">${STATUS_LABEL[i.status]}</span></td><td><button class="btn sm ghost" data-inv="${i.key}">Abrir</button></td></tr>`).join("")}
    </tbody></table></div>
  </article>

  <div class="grid two">
    <article class="card">
      <header class="card-h"><h3>Assinaturas e recorrentes no cart\xE3o</h3><button class="link" data-act="sub">${icon("plus", 16)} Adicionar</button></header>
      ${subs.length ? `<ul class="rows">${subs.map((b, i) => `<li data-sub="${i}" class="click"><div><b>${esc(b.description)}</b><small>Todo dia ${b.day} \xB7 ${catById(b.categoryId).name}${b.endMonth ? " \xB7 at\xE9 " + monthShort(b.endMonth) : ""}${billActiveIn(b, currentMonth()) ? "" : " \xB7 inativa"}</small></div><span class="amt">${brl(b.amount)}</span></li>`).join("")}</ul><p class="muted">Total: ${brl(sum(subs.filter((b) => billActiveIn(b, currentMonth())), (b) => b.amount))}/m\xEAs \xB7 lan\xE7adas automaticamente em cada fatura</p>` : '<p class="muted">Nenhuma assinatura neste cart\xE3o.</p>'}
    </article>
    <article class="card">
      <header class="card-h"><h3>Hist\xF3rico de pagamentos</h3></header>
      ${pays.length ? `<ul class="rows">${pays.slice(0, 12).map((p) => `<li><div><b>Fatura ${monthShort(p.invKey)}</b><small>Pago em ${fmtDate(p.date)}</small></div><span class="amt">${brl(p.amount)}</span><button class="icon-btn" data-delpay="${p.id}" aria-label="Excluir pagamento">${icon("trash", 18)}</button></li>`).join("")}</ul>` : '<p class="muted">Nenhum pagamento registrado ainda.</p>'}
    </article>
  </div>`, el.querySelectorAll("[data-card]").forEach((b) => b.onclick = () => {
    selected = b.dataset.card, render3(el);
  }), el.querySelector("[data-act=new]").onclick = () => cardForm(), el.querySelector("[data-act=edit]").onclick = () => cardForm(card), el.querySelector("[data-act=buy]").onclick = () => expenseForm(null, { preset: { method: card.id } }), el.querySelector("[data-act=sim]").onclick = () => {
    location.hash = "#assistente?sim=" + card.id;
  }, el.querySelector("[data-act=sub]").onclick = () => billForm(null, { method: "cartao", cardId: card.id, kind: "assinatura", categoryId: "cat-assinaturas", priority: "dispensavel" });
  let payBtn = el.querySelector("[data-act=pay]");
  payBtn && (payBtn.onclick = () => payInvoiceForm(sum2.toPay)), el.querySelectorAll("[data-inv]").forEach((b) => b.onclick = () => invoiceSheet(card, b.dataset.inv)), el.querySelectorAll("[data-sub]").forEach((li) => li.onclick = () => billForm(subs[+li.dataset.sub])), el.querySelectorAll("[data-delpay]").forEach((b) => b.onclick = async () => {
    await confirmDialog("Excluir este pagamento de fatura? O valor volta para o seu saldo.", { ok: "Excluir", danger: !0 }) && (await remove("payments", b.dataset.delpay), toast("Pagamento exclu\xEDdo"), changed());
  });
}
function invoiceSheet(card, key) {
  let inf = invoiceInfo(card, key), pays = state.payments.filter((p) => p.cardId === card.id && p.invKey === key), body = `
    <div class="pair three"><div><small>Total</small><b>${brl(inf.total)}</b></div><div><small>Pago</small><b>${brl(inf.paid)}</b></div><div><small>Restante</small><b>${brl(inf.remaining)}</b></div></div>
    <p class="muted">Ciclo at\xE9 ${fmtDate(inf.closeDate)} \xB7 vencimento ${fmtDate(inf.dueDate)} \xB7 <span class="tag st-${inf.status}">${STATUS_LABEL[inf.status]}</span></p>
    ${inf.items.length ? `<ul class="tx-list">${inf.items.map((it, i) => {
    let c = catById(it.categoryId);
    return `<li ${it.kind === "purchase" ? `data-item="${i}"` : ""}><span class="tx-ic" style="background:${c.color}22">${c.icon}</span><div class="tx-main"><b>${esc(it.description)}</b><small>${fmtDate(it.date)}${it.n > 1 ? ` \xB7 parcela ${it.i}/${it.n}` : ""}${it.kind === "sub" ? " \xB7 assinatura" : ""}</small></div><span class="amt">${brl(it.amount)}</span></li>`;
  }).join("")}</ul>` : '<p class="muted">Nenhum item nesta fatura.</p>'}
    ${pays.length ? `<h4>Pagamentos</h4><ul class="rows">${pays.map((p) => `<li><div><b>${brl(p.amount)}</b><small>${fmtDate(p.date)}</small></div></li>`).join("")}</ul>` : ""}`;
  openSheet({
    title: `Fatura ${monthLabel(key)} \xB7 ${card.name}`,
    body,
    wide: !0,
    actions: [{ label: "Fechar", cls: "ghost" }, ...inf.remaining > 0 && inf.status !== "futura" ? [{ label: "Pagar fatura", cls: "primary", onClick: () => {
      payInvoiceForm(inf);
    } }] : []],
    onMount: (el, api) => el.querySelectorAll("[data-item]").forEach((li) => li.onclick = () => {
      api.close(), expenseForm(inf.items[+li.dataset.item].purchase);
    })
  });
}

// rumo/js/views/recurring.js
var recurring_exports = {};
__export(recurring_exports, {
  render: () => render4
});
var month = null, ruleText = (i) => i.rule === "businessDay" ? `${i.day}\xBA dia \xFAtil` : `Dia ${i.day}${i.weekend === "antecipar" ? " (antecipa se n\xE3o for dia \xFAtil)" : i.weekend === "adiar" ? " (adia se n\xE3o for dia \xFAtil)" : ""}`;
function render4(el) {
  month || (month = currentMonth());
  let t = today(), occ = incomeOccurrences(month), bills = billOccurrences(month, "conta"), cardSubs = state.bills.filter((b) => b.method === "cartao" && billActiveIn(b, month)), totalInc = sum(occ, (o) => o.amount), totalBills = sum(bills, (o) => o.amount), totalSubs = sum(cardSubs, (b) => b.amount), inactive = state.bills.filter((b) => !billActiveIn(b, month));
  el.innerHTML = `
  <div class="page-h"><div><h1>Receitas e contas fixas</h1><p class="muted">Tudo que se repete todo m\xEAs</p></div>
    <div class="actions"><button class="btn ghost" data-act="inc">${icon("plus", 18)} Fonte de renda</button><button class="btn primary" data-act="bill">${icon("plus", 18)} Conta recorrente</button></div></div>
  <div class="toolbar"><div class="month-nav"><button class="icon-btn" data-m="-1">${icon("left")}</button><b>${monthLabel(month)}</b><button class="icon-btn" data-m="1">${icon("right")}</button></div></div>
  <div class="pair three card"><div><small>Renda prevista</small><b class="pos">${brl(totalInc)}</b></div><div><small>Contas fixas em conta</small><b>${brl(totalBills)}</b></div><div><small>Assinaturas no cart\xE3o</small><b>${brl(totalSubs)}</b></div></div>

  <div class="grid two">
    <article class="card">
      <header class="card-h"><h3>Recebimentos de ${monthShort(month)}</h3></header>
      ${occ.length ? `<ul class="rows">${occ.map((o, i) => `<li><div><b>${esc(o.income.name)}</b><small>${ruleText(o.income)} \xB7 ${o.received ? "recebido " + fmtDate(o.date) : weekdayName(o.expectedDate) + ", " + fmtDate(o.expectedDate)}</small></div><span class="amt pos">${brl(o.amount)}</span>
        ${o.received ? `<button class="btn sm ghost" data-undo="${i}">Desfazer</button>` : `<button class="btn sm" data-rec="${i}">Receber</button>`}</li>`).join("")}</ul>` : '<p class="muted">Nenhuma fonte de renda ativa neste m\xEAs.</p>'}
      <h4>Fontes de renda</h4>
      <ul class="rows">${state.incomes.map((inc, i) => `<li class="click" data-inc="${i}"><div><b>${esc(inc.name)}</b><small>${ruleText(inc)} \xB7 desde ${monthShort(inc.startMonth || currentMonth())}${inc.endMonth ? " at\xE9 " + monthShort(inc.endMonth) : ""}</small></div><span class="amt">${brl(inc.amount)}</span>${icon("edit", 18)}</li>`).join("") || '<li class="muted">Nenhuma cadastrada.</li>'}</ul>
    </article>
    <article class="card">
      <header class="card-h"><h3>Contas de ${monthShort(month)}</h3></header>
      ${bills.length ? `<ul class="rows">${bills.map((o, i) => {
    let late = !o.paid && o.dueDate < t;
    return `<li class="${late ? "late" : ""}"><div class="click" data-edit="${i}"><b>${esc(o.bill.description)}</b><small>Vence ${fmtDate(o.dueDate)} \xB7 ${catById(o.bill.categoryId).name}${o.bill.autoPay ? " \xB7 d\xE9bito autom\xE1tico" : ""}${o.paid ? " \xB7 pago " + fmtDate(o.date) : late ? " \xB7 em atraso" : ""}</small></div><span class="amt">${brl(o.amount)}</span>
        ${o.paid ? `<button class="btn sm ghost" data-unpay="${i}">Desfazer</button>` : `<button class="btn sm" data-pay="${i}">Pagar</button>`}</li>`;
  }).join("")}</ul>` : empty("Nenhuma conta recorrente neste m\xEAs.", '<p class="muted">Ex.: aluguel, condom\xEDnio, internet, mensalidade da p\xF3s.</p>')}
      ${cardSubs.length ? `<h4>No cart\xE3o (entram na fatura)</h4><ul class="rows">${cardSubs.map((b) => `<li class="click" data-sub="${b.id}"><div><b>${esc(b.description)}</b><small>Dia ${b.day} \xB7 ${esc(cardById(b.cardId) ? cardById(b.cardId).name : "")}</small></div><span class="amt">${brl(b.amount)}</span></li>`).join("")}</ul>` : ""}
      ${inactive.length ? `<details class="calc"><summary>Recorr\xEAncias fora deste m\xEAs (${inactive.length})</summary><ul class="rows">${inactive.map((b) => `<li class="click" data-sub="${b.id}"><div><b>${esc(b.description)}</b><small>${b.startMonth ? "de " + monthShort(b.startMonth) : ""}${b.endMonth ? " at\xE9 " + monthShort(b.endMonth) : ""}</small></div><span class="amt">${brl(b.amount)}</span></li>`).join("")}</ul></details>` : ""}
    </article>
  </div>`, el.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
    month = addMonths(month, +b.dataset.m), render4(el);
  }), el.querySelector("[data-act=inc]").onclick = () => incomeSourceForm(), el.querySelector("[data-act=bill]").onclick = () => billForm(), el.querySelectorAll("[data-rec]").forEach((b) => b.onclick = () => incomeTxForm(null, occ[+b.dataset.rec])), el.querySelectorAll("[data-undo]").forEach((b) => b.onclick = () => undoIncome(occ[+b.dataset.undo])), el.querySelectorAll("[data-inc]").forEach((b) => b.onclick = () => incomeSourceForm(state.incomes[+b.dataset.inc])), el.querySelectorAll("[data-pay]").forEach((b) => b.onclick = () => payBillForm(bills[+b.dataset.pay])), el.querySelectorAll("[data-unpay]").forEach((b) => b.onclick = () => unpayBill(bills[+b.dataset.unpay])), el.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => billForm(bills[+b.dataset.edit].bill)), el.querySelectorAll("[data-sub]").forEach((b) => b.onclick = () => billForm(state.bills.find((x) => x.id === b.dataset.sub)));
}

// rumo/js/views/budget.js
var budget_exports = {};
__export(budget_exports, {
  render: () => render5
});
var month2 = null;
function render5(el) {
  month2 || (month2 = currentMonth());
  let items = expensesInMonth(month2, { realized: !1 }), spent = {};
  for (let it of items) spent[it.categoryId || ""] = round2((spent[it.categoryId || ""] || 0) + it.amount);
  let cats = state.categories.slice().sort((a, b) => (spent[b.id] || 0) - (spent[a.id] || 0) || a.name.localeCompare(b.name)), totalLimit = sum(cats, (c) => c.limit || 0), totalSpentLimited = sum(cats.filter((c) => c.limit), (c) => spent[c.id] || 0), total = sum(items, (i) => i.amount), pr = byPriority(items), isCur = month2 === currentMonth(), dim = daysInMonth(month2), day = isCur ? +today().slice(8, 10) : dim, daysLeft = Math.max(1, dim - day + 1);
  el.innerHTML = `
  <div class="page-h"><div><h1>Categorias e limites</h1><p class="muted">Defina quanto quer gastar por categoria e acompanhe o saldo de cada uma</p></div>
    <div class="actions"><button class="btn primary" data-act="new">${icon("plus", 18)} Categoria</button></div></div>
  <div class="toolbar"><div class="month-nav"><button class="icon-btn" data-m="-1">${icon("left")}</button><b>${monthLabel(month2)}</b><button class="icon-btn" data-m="1">${icon("right")}</button></div></div>
  <div class="grid two">
    <article class="card">
      <header class="card-h"><h3>Resumo do m\xEAs</h3></header>
      <div class="pair three"><div><small>Gasto total</small><b>${brl(total)}</b></div><div><small>Soma dos limites</small><b>${brl(totalLimit)}</b></div><div><small>Livre nos limites</small><b class="${totalLimit - totalSpentLimited < 0 ? "neg" : "pos"}">${brl(totalLimit - totalSpentLimited)}</b></div></div>
      ${totalLimit ? progress(totalSpentLimited, totalLimit) : '<p class="muted">Toque numa categoria para definir um limite mensal.</p>'}
      <p class="hint">Inclui despesas pagas, pendentes, contas fixas do m\xEAs e compras/parcelas do cart\xE3o que caem neste m\xEAs.</p>
    </article>
    <article class="card">
      <header class="card-h"><h3>Essencial \xD7 necess\xE1rio \xD7 dispens\xE1vel</h3></header>
      ${donut({ items: [{ label: "Essencial", value: pr.essencial, color: "var(--ok)" }, { label: "Necess\xE1rio", value: pr.necessario, color: "var(--info)" }, { label: "Dispens\xE1vel", value: pr.dispensavel, color: "var(--warn)" }], size: 150, center: brlShort(total), sub: "no m\xEAs" })}
    </article>
  </div>
  <article class="card">
    <ul class="budget-list">${cats.map((c) => {
    let s = spent[c.id] || 0, lim = c.limit || 0, rest = round2(lim - s);
    return `<li data-cat="${c.id}" class="click"><span class="tx-ic" style="background:${c.color}22">${c.icon}</span>
        <div class="b-main"><div class="cb-h"><b>${esc(c.name)}</b><span>${brl(s)}${lim ? ` <small>de ${brl(lim)}</small>` : ""}</span></div>
        ${lim ? progress(s, lim) : '<div class="bar"><span style="width:0"></span></div>'}
        <small class="${rest < 0 ? "neg" : "muted"}">${lim ? rest >= 0 ? `Pode gastar ${brl(rest)}${isCur ? ` \xB7 ${brl(rest / daysLeft)}/dia` : ""}` : `Excedeu ${brl(-rest)}` : "Sem limite definido"} \xB7 ${PRIORITIES[c.priority] ? PRIORITIES[c.priority].label : ""}</small></div></li>`;
  }).join("")}</ul>
  </article>`, el.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
    month2 = addMonths(month2, +b.dataset.m), render5(el);
  }), el.querySelector("[data-act=new]").onclick = () => categoryForm(), el.querySelectorAll("[data-cat]").forEach((li) => li.onclick = () => categoryForm(state.categories.find((c) => c.id === li.dataset.cat)));
}

// rumo/js/views/goals.js
var goals_exports = {};
__export(goals_exports, {
  render: () => render6
});
var ST = { concluida: ["ok", "Conclu\xEDda \u{1F389}"], "no-prazo": ["ok", "No prazo"], atrasada: ["warn", "Abaixo do ritmo"], "sem-aportes": ["warn", "Sem aportes recentes"], neutro: ["", "Sem prazo"] };
function render6(el) {
  let goals = state.goals.map(goalInfo), reserved = totalReserved(), need = sum(goals.filter((g) => g.monthlyNeeded), (g) => g.monthlyNeeded), income = expectedMonthlyIncome(currentMonth());
  el.innerHTML = `
  <div class="page-h"><div><h1>Metas financeiras</h1><p class="muted">O dinheiro guardado nas metas fica separado do saldo dispon\xEDvel para consumo</p></div>
    <div class="actions"><button class="btn primary" data-act="new">${icon("plus", 18)} Nova meta</button></div></div>
  <div class="pair three card"><div><small>Total reservado</small><b class="pos">${brl(reserved)}</b></div><div><small>Saldo livre para consumo</small><b>${brl(freeBalance())}</b></div><div><small>Necess\xE1rio por m\xEAs (todas)</small><b>${brl(need)}</b>${income ? `<small>${pct(need / income)} da renda</small>` : ""}</div></div>
  ${goals.length ? `<div class="grid goals">${goals.map((g, i) => {
    let st = ST[g.status] || ST.neutro, moves = state.goalMoves.filter((m) => m.goalId === g.goal.id).sort((a, b) => b.date.localeCompare(a.date));
    return `<article class="card goal" style="--gc:${g.goal.color}">
      <header class="card-h"><h3><span class="g-ic">${g.goal.icon}</span>${esc(g.goal.name)}</h3>${st[1] ? `<span class="tag ${st[0] ? "lv-" + st[0] : ""}">${st[1]}</span>` : ""}</header>
      <div class="g-top"><div class="kpi-v sm">${brl(g.acc)}</div><span class="muted">de ${brl(g.target)} \xB7 ${pct(g.pct)}</span></div>
      <div class="bar goal-bar"><span style="width:${(g.pct * 100).toFixed(1)}%;background:${g.goal.color}"></span></div>
      <div class="facts">
        <div><small>Prazo</small><b>${g.deadlineKey ? monthShort(g.deadlineKey) : "\u2014"}</b></div>
        <div><small>Guardar por m\xEAs</small><b>${g.monthlyNeeded !== null ? brl(g.monthlyNeeded) : "\u2014"}</b></div>
        <div><small>Falta</small><b>${brl(g.remaining)}</b></div>
        <div><small>Previs\xE3o de conclus\xE3o</small><b>${g.projection === "done" ? "Conclu\xEDda" : g.projection ? monthShort(g.projection) : "Sem aportes"}</b></div>
      </div>
      ${calcBox([`Falta: ${brl(g.target)} \u2212 ${brl(g.acc)} = ${brl(g.remaining)}`, g.monthsLeft ? `Meses at\xE9 o prazo: ${g.monthsLeft} \u2192 ${brl(g.remaining)} \xF7 ${g.monthsLeft} = ${brl(g.monthlyNeeded)}/m\xEAs` : "Sem prazo definido", `M\xE9dia de aportes (\xFAltimos 3 meses): ${brl(g.avgMonthly)}/m\xEAs`, g.projMonths ? `Previs\xE3o: ${brl(g.remaining)} \xF7 ${brl(g.avgMonthly)} \u2248 ${g.projMonths} m\xEAs(es)` : "Sem aportes recentes para projetar"])}
      <div class="g-actions"><button class="btn sm primary" data-add="${i}">${icon("plus", 16)} Guardar</button><button class="btn sm ghost" data-out="${i}">${icon("minus", 16)} Resgatar</button><button class="btn sm ghost" data-edit="${i}">${icon("edit", 16)} Editar</button></div>
      ${moves.length ? `<details class="calc"><summary>Movimenta\xE7\xF5es (${moves.length})</summary><ul class="rows">${moves.map((m) => `<li><div><b class="${m.amount < 0 ? "neg" : "pos"}">${m.amount < 0 ? "\u2212" : "+"} ${brl(Math.abs(m.amount))}</b><small>${fmtDate(m.date)}${m.note ? " \xB7 " + esc(m.note) : ""}</small></div><button class="icon-btn" data-delmove="${m.id}" aria-label="Excluir">${icon("trash", 16)}</button></li>`).join("")}</ul></details>` : ""}
    </article>`;
  }).join("")}</div>` : empty("Crie metas como reserva de emerg\xEAncia, p\xF3s-gradua\xE7\xE3o ou casamento em 2028.", `<button class="btn primary" data-act="new2">${icon("plus", 18)} Criar primeira meta</button>`)}
  `, el.querySelectorAll("[data-act^=new]").forEach((b) => b.onclick = () => goalForm()), el.querySelectorAll("[data-add]").forEach((b) => b.onclick = () => goalMoveForm(goals[+b.dataset.add].goal, 1)), el.querySelectorAll("[data-out]").forEach((b) => b.onclick = () => goalMoveForm(goals[+b.dataset.out].goal, -1)), el.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => goalForm(goals[+b.dataset.edit].goal)), el.querySelectorAll("[data-delmove]").forEach((b) => b.onclick = async () => {
    await confirmDialog("Excluir esta movimenta\xE7\xE3o?", { ok: "Excluir", danger: !0 }) && (await remove("goalMoves", b.dataset.delmove), toast("Movimenta\xE7\xE3o exclu\xEDda"), changed());
  });
}

// rumo/js/views/calendar.js
var calendar_exports = {};
__export(calendar_exports, {
  render: () => render7
});
var month3 = null, selDay = null, TYPES = {
  receita: ["Recebimento", "var(--ok)"],
  conta: ["Conta", "var(--crit)"],
  pendente: ["Despesa pendente", "var(--crit)"],
  fatura: ["Vencimento de fatura", "var(--purple)"],
  fechamento: ["Fechamento do cart\xE3o", "var(--info)"],
  assinatura: ["Assinatura no cart\xE3o", "var(--muted)"]
};
function render7(el) {
  month3 || (month3 = currentMonth());
  let t = today();
  (!selDay || monthKey(selDay) !== month3) && (selDay = month3 === currentMonth() ? t : `${month3}-01`);
  let events = calendarEvents(month3), byDay = {};
  events.forEach((e) => (byDay[e.date] = byDay[e.date] || []).push(e));
  let first = parseISO(`${month3}-01`).getDay(), dim = daysInMonth(month3), cells = "";
  for (let i = 0; i < first; i++) cells += '<div class="cal-c empty"></div>';
  for (let d = 1; d <= dim; d++) {
    let iso = `${month3}-${pad(d)}`, evs = byDay[iso] || [], inn = sum(evs.filter((e) => e.type === "receita"), (e) => e.amount), out = sum(evs.filter((e) => ["conta", "pendente", "fatura"].includes(e.type)), (e) => e.amount);
    cells += `<button class="cal-c ${iso === t ? "today" : ""} ${iso === selDay ? "sel" : ""} ${isBusinessDay(iso, !0) ? "" : "off"}" data-day="${iso}">
      <span class="cal-d">${d}</span>
      <span class="cal-dots">${evs.slice(0, 4).map((e) => `<i style="background:${TYPES[e.type][1]}" class="${e.done ? "done" : ""}"></i>`).join("")}</span>
      ${inn ? `<small class="pos">+${brlShort(inn)}</small>` : ""}${out ? `<small class="neg">\u2212${brlShort(out)}</small>` : ""}
    </button>`;
  }
  let dayEvs = byDay[selDay] || [], plan = paymentPlan(month3), totIn = sum(events.filter((e) => e.type === "receita"), (e) => e.amount), totOut = sum(events.filter((e) => ["conta", "pendente", "fatura"].includes(e.type)), (e) => e.amount);
  el.innerHTML = `
  <div class="page-h"><div><h1>Calend\xE1rio financeiro</h1><p class="muted">Recebimentos, vencimentos, fechamentos e faturas</p></div></div>
  <div class="toolbar"><div class="month-nav"><button class="icon-btn" data-m="-1">${icon("left")}</button><b>${monthLabel(month3)}</b><button class="icon-btn" data-m="1">${icon("right")}</button></div>
    <div class="legend">${Object.values(TYPES).map(([l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join("")}</div></div>
  <div class="cal-layout">
    <article class="card cal">
      <div class="cal-g">${WEEKDAYS.map((w) => `<div class="cal-w">${w}</div>`).join("")}${cells}</div>
      <div class="pair"><div><small>Entradas no m\xEAs</small><b class="pos">${brl(totIn)}</b></div><div><small>Sa\xEDdas programadas</small><b class="neg">${brl(totOut)}</b></div></div>
    </article>
    <article class="card">
      <header class="card-h"><h3>${weekdayName(selDay)}, ${fmtDate(selDay)}</h3></header>
      ${dayEvs.length ? `<ul class="rows">${dayEvs.map((e, i) => `<li class="${e.late && !e.done ? "late" : ""}"><i class="dot" style="background:${TYPES[e.type][1]}"></i><div><b>${esc(e.label)}</b><small>${TYPES[e.type][0]} \xB7 ${e.type === "fechamento" ? "fatura at\xE9 agora" : e.done ? e.type === "receita" ? "realizado" : e.type === "assinatura" ? "cobrado" : "pago" : e.late ? "em atraso" : "previsto"}</small></div><span class="amt ${e.type === "receita" ? "pos" : ""}">${brl(e.amount)}</span>${actionBtn(e, i)}</li>`).join("")}</ul>` : '<p class="muted">Nada programado para este dia.</p>'}
    </article>
  </div>
  <h2 class="sec">Quanto reservar de cada recebimento</h2>
  <p class="muted">Para cada pagamento, o valor que precisa ficar guardado para as contas que vencem at\xE9 o recebimento seguinte.</p>
  <div class="grid three">${plan.map((p) => `<article class="card">
      <header class="card-h"><h3>${esc(p.occ.income.name)}</h3><span class="tag">${fmtDay(p.occ.expectedDate)}</span></header>
      <div class="pair"><div><small>Recebe</small><b class="pos">${brl(p.occ.amount)}</b></div><div><small>Reservar para contas</small><b>${brl(p.need)}</b></div></div>
      ${progress(p.need, p.occ.amount)}
      <ul class="mini">${p.obligations.map((o) => `<li><span>${fmtDay(o.date)} ${esc(o.label)}${o.paid ? " \u2713" : ""}</span><b>${brl(o.amount)}</b></li>`).join("") || '<li class="muted">Nenhuma conta neste per\xEDodo</li>'}</ul>
      ${p.carry ? `<p class="banner lv-warn">Guarde tamb\xE9m ${brl(p.carry)} para completar as contas do pr\xF3ximo per\xEDodo.</p>` : ""}
      ${p.covered ? `<p class="hint">${brl(p.covered)} destas contas v\xEAm do recebimento anterior.</p>` : ""}
      <div class="pair"><div><small>Guardar p/ metas (${pct(p.savings / (p.occ.amount || 1))})</small><b>${brl(p.savings)}</b></div><div><small>Livre para gastar</small><b class="${p.free < 0 ? "neg" : "pos"}">${brl(p.free)}</b></div></div>
      ${calcBox([`Per\xEDodo: ${fmtDate(p.from)} a ${fmtDate(p.to)}`, `${brl(p.occ.amount)} \u2212 ${brl(p.need)} (contas)${p.covered ? ` + ${brl(p.covered)} (vindos do recebimento anterior)` : ""}${p.carry ? ` \u2212 ${brl(p.carry)} (reserva p/ pr\xF3ximo per\xEDodo)` : ""} \u2212 ${brl(p.savings)} (metas) = ${brl(p.free)}`])}
    </article>`).join("") || '<p class="muted">Cadastre fontes de renda para ver o plano.</p>'}</div>`, el.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
    month3 = addMonths(month3, +b.dataset.m), selDay = null, render7(el);
  }), el.querySelectorAll("[data-day]").forEach((b) => b.onclick = () => {
    selDay = b.dataset.day, render7(el);
  }), el.querySelectorAll("[data-ev]").forEach((b) => b.onclick = () => act(dayEvs[+b.dataset.ev]));
}
function actionBtn(e, i) {
  return e.done || e.type === "fechamento" || e.type === "assinatura" ? "" : `<button class="btn sm" data-ev="${i}">${e.type === "receita" ? "Receber" : "Pagar"}</button>`;
}
function act(e) {
  return e.type === "receita" ? e.ref.kind === "income" ? incomeTxForm(null, e.ref) : incomeTxForm(e.ref) : e.type === "fatura" ? payInvoiceForm(e.ref) : e.ref.kind === "bill" ? payBillForm(e.ref) : expenseForm(e.ref);
}

// rumo/js/views/assistant.js
var assistant_exports = {};
__export(assistant_exports, {
  render: () => render8
});
var tab = "comprar", sim = { amount: "", method: "conta", n: 1 }, lastResult = null, cuts = {}, VERD = { sim: ["ok", "\u2705 Cabe no planejamento"], atencao: ["warn", "\u26A0\uFE0F Cabe, mas com aten\xE7\xE3o"], nao: ["crit", "\u274C N\xE3o cabe agora"] };
function render8(el, params = {}) {
  params.sim && cardById(params.sim) && (tab = "comprar", sim.method = params.sim, history.replaceState(null, "", "#assistente")), el.innerHTML = `
  <div class="page-h"><div><h1>Assistente financeiro</h1><p class="muted">An\xE1lises feitas com os seus dados reais, sempre com o c\xE1lculo \xE0 mostra</p></div></div>
  <div class="tabs">${[["comprar", "Posso comprar?"], ["analises", "An\xE1lises e recomenda\xE7\xF5es"], ["reducao", "Simulador de redu\xE7\xE3o"]].map(([k, l]) => `<button class="tab ${tab === k ? "on" : ""}" data-tab="${k}">${l}</button>`).join("")}</div>
  <div id="tabc"></div>`, el.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => {
    tab = b.dataset.tab, render8(el);
  });
  let c = el.querySelector("#tabc");
  tab === "comprar" ? renderBuy(c) : tab === "analises" ? renderInsights(c) : renderCuts(c);
}
function renderBuy(el) {
  let cards = activeCards(), methods = [{ value: "conta", label: `${icon("wallet", 16)} \xC0 vista (conta/Pix/d\xE9bito)` }, ...cards.map((c) => ({ value: c.id, label: `${icon("card", 16)} ${esc(c.name)}` }))];
  el.innerHTML = `<div class="grid buy">
    <article class="card">
      <form class="form" id="bf">
        <div class="field"><span>Valor da compra</span><div class="big-money">${moneyField("amount", sim.amount)}</div></div>
        <div class="field"><span>Forma de pagamento</span>${chips("method", methods, sim.method)}</div>
        <label class="field card-only"><span>Parcelas</span><select name="n">${Array.from({ length: 24 }, (_, i) => opt(i + 1, i ? `${i + 1}x` : "\xC0 vista no cart\xE3o", sim.n)).join("")}</select></label>
        <button class="btn primary block" type="submit">${icon("spark", 18)} Simular impacto</button>
      </form>
    </article>
    <div id="res">${lastResult ? resultHtml(lastResult) : '<article class="card muted-card"><p>Informe o valor, a forma de pagamento e as parcelas. O app calcula o impacto no seu dinheiro at\xE9 o pr\xF3ximo recebimento, nas pr\xF3ximas faturas, no comprometimento da renda e nas suas metas.</p></article>'}</div>
  </div>`;
  let f = el.querySelector("#bf"), upd = () => {
    let m = (f.querySelector("[name=method]:checked") || {}).value || "conta";
    el.querySelector(".card-only").hidden = m === "conta";
  };
  f.addEventListener("change", upd), upd(), f.onsubmit = (e) => {
    e.preventDefault();
    let amount = parseMoney(f.amount.value);
    if (!(amount > 0)) {
      f.amount.focus();
      return;
    }
    let method = (f.querySelector("[name=method]:checked") || {}).value || "conta";
    sim = { amount: f.amount.value, method, n: method === "conta" ? 1 : +f.n.value }, lastResult = canIBuy({ amount, method: method === "conta" ? "conta" : "cartao", cardId: method === "conta" ? null : method, n: sim.n }), el.querySelector("#res").innerHTML = resultHtml(lastResult), bindResult(el);
  }, bindResult(el);
}
function bindResult(el) {
  let b = el.querySelector("[data-act=register]");
  b && (b.onclick = () => expenseForm(null, { preset: { method: sim.method, amount: parseMoney(sim.amount), installments: sim.n } }));
}
function resultHtml(r) {
  let [lv, label] = VERD[r.verdict], before = r.before, after = r.after, extra = "";
  return r.installments && (extra += `<h4>Impacto nas faturas</h4><div class="table-wrap"><table class="table"><thead><tr><th>Fatura</th><th>Vence</th><th class="r">Antes</th><th class="r">Parcela</th><th class="r">Depois</th></tr></thead><tbody>
      ${r.installments.map((i) => `<tr><td>${monthShort(i.invKey)}</td><td>${fmtDate(i.dueDate)}</td><td class="r">${brl(i.before)}</td><td class="r">+ ${brl(i.amount)}</td><td class="r"><b>${brl(i.after)}</b></td></tr>`).join("")}</tbody></table></div>`, extra += `<h4>Proje\xE7\xE3o do saldo livre (ap\xF3s reservar ${state.settings.savingsPct}% para metas)</h4><div class="table-wrap"><table class="table"><thead><tr><th>M\xEAs</th><th class="r">Sem a compra</th><th class="r">Com a compra</th><th class="r">Comprometimento</th></tr></thead><tbody>
      ${r.projection.after.map((row2, i) => `<tr><td>${monthShort(row2.key)}</td><td class="r">${brl(r.projection.before[i].end)}</td><td class="r ${row2.end < 0 ? "neg" : ""}"><b>${brl(row2.end)}</b></td><td class="r"><span class="tag lv-${healthLevel(row2.ratio)}">${pct(row2.ratio)}</span></td></tr>`).join("")}</tbody></table></div>`), `<article class="card verdict lv-${lv}">
    <h2>${label}</h2>
    <ul class="reasons">${r.reasons.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    <div class="pair three"><div><small>Dispon\xEDvel at\xE9 ${fmtDay(before.nextDate)}</small><b>${brl(before.safe)}</b></div><div><small>Depois da compra</small><b class="${after && after.safe < 0 ? "neg" : ""}">${after ? brl(after.safe) : "\u2014"}</b></div><div><small>Limite por dia</small><b>${brl(before.daily)} \u2192 ${after ? brl(after.daily) : "\u2014"}</b></div></div>
    ${r.goalImpact ? `<p class="hint">\u{1F3AF} Esta compra equivale a ${r.goalImpact.months.toFixed(1).replace(".", ",")} m\xEAs(es) da sua reserva planejada para metas (${brl(r.goalImpact.savingCapacity)}/m\xEAs). Se for paga com o dinheiro das metas, elas atrasam nesse tempo.</p>` : ""}
    ${extra}
    ${calcBox(r.calc)}
    <button class="btn ghost" data-act="register">${icon("plus", 18)} Registrar esta compra</button>
  </article>`;
}
function renderInsights(el) {
  let list = insights();
  el.innerHTML = list.length ? `<div class="insights">${list.map((i) => `<article class="card insight lv-${i.level}"><div class="ins-ic">${i.icon}</div><div><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p>${calcBox(i.calc)}</div></article>`).join("")}</div>` : '<article class="card muted-card"><p>Registre receitas e despesas por alguns dias para receber an\xE1lises personalizadas.</p></article>';
}
function renderCuts(el) {
  let avg = averages(3), cats = Object.entries(avg.byCat).map(([id, v]) => ({ cat: catById(id), id, avg: v })).filter((x) => x.avg > 0).sort((a, b) => b.avg - a.avg), goals = state.goals.map(goalInfo).filter((g) => g.remaining > 0);
  el.innerHTML = cats.length ? `<div class="grid buy">
    <article class="card">
      <p class="muted">M\xE9dia mensal por categoria ${avg.partial ? "(estimada a partir do m\xEAs atual)" : `(${avg.months.map(monthShort).join(", ")})`}. Arraste para simular cortes.</p>
      <ul class="cuts">${cats.map((x) => `<li><div class="cb-h"><span>${x.cat.icon} ${esc(x.cat.name)}</span><b>${brl(x.avg)}/m\xEAs</b></div>
        <input type="range" min="0" max="100" step="5" value="${cuts[x.id] || 0}" data-cut="${x.id}" aria-label="Redu\xE7\xE3o em ${esc(x.cat.name)}"><small><span data-pl="${x.id}">${cuts[x.id] || 0}%</span> de redu\xE7\xE3o = <b data-sv="${x.id}"></b>/m\xEAs</small></li>`).join("")}</ul>
    </article>
    <article class="card" id="cutres"></article></div>` : '<article class="card muted-card"><p>Ainda n\xE3o h\xE1 despesas suficientes para simular. Registre seus gastos e volte aqui.</p></article>';
  let upd = () => {
    let total = 0;
    for (let x of cats) {
      let p = cuts[x.id] || 0, v = round2(x.avg * p / 100);
      total += v;
      let sv = el.querySelector(`[data-sv="${x.id}"]`);
      sv && (sv.textContent = brl(v));
      let pl = el.querySelector(`[data-pl="${x.id}"]`);
      pl && (pl.textContent = p + "%");
    }
    total = round2(total);
    let res = el.querySelector("#cutres");
    res && (res.innerHTML = `<h3>Resultado</h3><div class="pair"><div><small>Economia por m\xEAs</small><b class="pos">${brl(total)}</b></div><div><small>Em 12 meses</small><b class="pos">${brl(total * 12)}</b></div></div>
      ${goals.length ? `<h4>Efeito nas metas (se a economia for guardada)</h4><ul class="rows">${goals.map((g) => {
      let base = g.avgMonthly, now = base + total, m0 = base > 0 ? Math.ceil(g.remaining / base) : null, m1 = now > 0 ? Math.ceil(g.remaining / now) : null;
      return `<li><div><b>${g.goal.icon} ${esc(g.goal.name)}</b><small>Falta ${brl(g.remaining)} \xB7 hoje: ${m0 ? m0 + " meses (" + monthShort(addMonths(currentMonth(), m0)) + ")" : "sem aportes"} \u2192 com a economia: ${m1 ? m1 + " meses (" + monthShort(addMonths(currentMonth(), m1)) + ")" : "\u2014"}</small></div></li>`;
    }).join("")}</ul>` : '<p class="muted">Crie metas para ver em quanto tempo a economia as antecipa.</p>'}
      ${calcBox(cats.filter((x) => cuts[x.id]).map((x) => `${x.cat.name}: ${brl(x.avg)} \xD7 ${cuts[x.id]}% = ${brl(x.avg * cuts[x.id] / 100)}`))}`);
  };
  el.querySelectorAll("[data-cut]").forEach((r) => r.oninput = () => {
    cuts[r.dataset.cut] = +r.value, upd();
  }), upd();
}

// rumo/js/views/reports.js
var reports_exports = {};
__export(reports_exports, {
  render: () => render9
});
var span = 6, selMonth = null;
function render9(el) {
  let cur = currentMonth();
  selMonth || (selMonth = cur);
  let startKey = state.settings.createdAt ? monthKey(toISO(new Date(state.settings.createdAt))) : cur, firstData = [...state.transactions, ...state.purchases].reduce((a, t) => t.date && monthKey(t.date) < a ? monthKey(t.date) : a, startKey), months = Array.from({ length: span }, (_, i) => addMonths(cur, i - span + 1)).filter((k) => k >= firstData);
  months.length < 2 && (months = [addMonths(cur, -1), cur].filter((k) => k >= firstData || k === cur));
  let labels = months.map(monthShort), sums = months.map(monthSummary), worth = months.map((k) => netWorth(k === cur ? today() : lastDayOfMonth(k))), reserved = months.map((k) => totalReserved(k === cur ? today() : lastDayOfMonth(k))), prio = months.map((k) => byPriority(expensesInMonth(k))), sel = monthSummary(selMonth), prevSel = monthSummary(addMonths(selMonth, -1)), catsSel = byCategory(sel.items), catsPrev = byCategory(prevSel.items), top = [...sel.items].sort((a, b) => b.amount - a.amount).slice(0, 10), invMonths = monthRange(months[0], addMonths(cur, 6)), cards = activeCards(), invSeries = cards.map((c) => ({ name: c.name, color: c.color, values: invMonths.map((k) => invoiceInfo(c, k).total) }));
  el.innerHTML = `
  <div class="page-h"><div><h1>Relat\xF3rios</h1><p class="muted">Como seu dinheiro evolui ao longo dos meses</p></div>
    <div class="actions"><select id="span">${opt(3, "\xDAltimos 3 meses", span)}${opt(6, "\xDAltimos 6 meses", span)}${opt(12, "\xDAltimos 12 meses", span)}</select>
    <button class="btn ghost" data-act="csv">${icon("down", 18)} Exportar CSV</button></div></div>

  <div class="grid two">
    <article class="card"><header class="card-h"><h3>Evolu\xE7\xE3o patrimonial</h3></header>
      ${lineChart({ labels, series: [{ name: "Patrim\xF4nio (saldo \u2212 d\xEDvida do cart\xE3o)", color: "var(--primary)", values: worth }, { name: "Reservado em metas", color: "var(--ok)", values: reserved, dashed: !0 }] })}
      <p class="hint">Patrim\xF4nio = saldo em conta (incluindo o que est\xE1 reservado nas metas) \u2212 compras no cart\xE3o ainda n\xE3o pagas.</p></article>
    <article class="card"><header class="card-h"><h3>Receitas \xD7 despesas</h3></header>
      ${barChart({ labels, series: [{ name: "Receitas", color: "var(--ok)", values: sums.map((s) => s.income) }, { name: "Despesas", color: "var(--crit)", values: sums.map((s) => s.expenses) }] })}</article>
  </div>
  <div class="grid two">
    <article class="card"><header class="card-h"><h3>Evolu\xE7\xE3o das despesas por classifica\xE7\xE3o</h3></header>
      ${barChart({ labels, stacked: !0, series: [{ name: "Essencial", color: "var(--ok)", values: prio.map((p) => p.essencial) }, { name: "Necess\xE1rio", color: "var(--info)", values: prio.map((p) => p.necessario) }, { name: "Dispens\xE1vel", color: "var(--warn)", values: prio.map((p) => p.dispensavel) }] })}</article>
    <article class="card"><header class="card-h"><h3>Taxa de economia mensal</h3></header>
      ${lineChart({ labels, series: [{ name: "Taxa de economia", color: "var(--primary)", values: sums.map((s) => s.income > 0 ? round2(s.rate * 100) : null) }], axisFmt: (v) => Math.round(v) + "%", tipFmt: (v) => pct(v / 100, 1) })}
      <p class="hint">Quanto da renda recebida sobrou depois das despesas do m\xEAs.</p></article>
  </div>
  <article class="card"><header class="card-h"><h3>Comparativo mensal</h3></header>
    <div class="table-wrap"><table class="table"><thead><tr><th>M\xEAs</th><th class="r">Receitas</th><th class="r">Despesas</th><th class="r">Economia</th><th class="r">Taxa</th><th class="r">Essencial</th><th class="r">Dispens\xE1vel</th><th class="r">Varia\xE7\xE3o despesas</th></tr></thead><tbody>
    ${sums.map((s, i) => {
    let prevE = i ? sums[i - 1].expenses : null;
    return `<tr><td><b>${monthLabel(s.key)}</b></td><td class="r">${brl(s.income)}</td><td class="r">${brl(s.expenses)}</td><td class="r ${s.saved < 0 ? "neg" : "pos"}">${brl(s.saved)}</td><td class="r">${s.income ? pct(s.rate) : "\u2014"}</td><td class="r">${brl(prio[i].essencial)}</td><td class="r">${brl(prio[i].dispensavel)}</td><td class="r">${prevE ? `${s.expenses >= prevE ? "+" : ""}${pct((s.expenses - prevE) / prevE)}` : "\u2014"}</td></tr>`;
  }).join("")}
    </tbody></table></div></article>

  <div class="toolbar"><div class="month-nav"><button class="icon-btn" data-m="-1">${icon("left")}</button><b>${monthLabel(selMonth)}</b><button class="icon-btn" data-m="1">${icon("right")}</button></div></div>
  <div class="grid two">
    <article class="card"><header class="card-h"><h3>Gastos por categoria</h3></header>
      ${catsSel.length ? donut({ items: catsSel.map((c) => ({ label: `${c.cat.icon} ${c.cat.name}`, value: c.total, color: c.cat.color })), center: brlShort(sel.expenses), sub: monthShort(selMonth) }) : '<p class="muted">Sem despesas neste m\xEAs.</p>'}
      ${catsSel.length ? `<h4>Comparado a ${monthShort(addMonths(selMonth, -1))}</h4><ul class="mini">${catsSel.map((c) => {
    let p = (catsPrev.find((x) => x.id === c.id) || {}).total || 0, d = c.total - p;
    return `<li><span>${c.cat.icon} ${esc(c.cat.name)}</span><b class="${d > 0 ? "neg" : "pos"}">${d >= 0 ? "+" : "\u2212"} ${brl(Math.abs(d))}</b></li>`;
  }).join("")}</ul>` : ""}</article>
    <article class="card"><header class="card-h"><h3>Maiores despesas</h3></header>
      ${top.length ? `<ul class="tx-list">${top.map((t) => {
    let c = catById(t.categoryId);
    return `<li><span class="tx-ic" style="background:${c.color}22">${c.icon}</span><div class="tx-main"><b>${esc(t.description)}</b><small>${fmtDate(t.date)} \xB7 ${t.source === "cartao" ? "cart\xE3o" : "conta"} \xB7 ${PRIORITIES[t.priority] ? PRIORITIES[t.priority].label : ""}</small></div><span class="amt">${brl(t.amount)}</span></li>`;
  }).join("")}</ul>` : '<p class="muted">Sem despesas neste m\xEAs.</p>'}</article>
  </div>
  ${cards.length ? `<article class="card"><header class="card-h"><h3>Evolu\xE7\xE3o das faturas</h3></header>
    ${barChart({ labels: invMonths.map(monthShort), series: invSeries, stacked: !0, highlight: invMonths.indexOf(cur), width: 900, height: 260 })}
    <p class="hint">M\xEAs de vencimento da fatura. O destaque marca o m\xEAs atual; \xE0 direita, as faturas futuras j\xE1 comprometidas (parcelas e assinaturas).</p></article>` : ""}`, el.querySelector("#span").onchange = (e) => {
    span = +e.target.value, render9(el);
  }, el.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => {
    selMonth = addMonths(selMonth, +b.dataset.m), render9(el);
  }), el.querySelector("[data-act=csv]").onclick = () => exportCSV();
}

// rumo/js/views/planning.js
var planning_exports = {};
__export(planning_exports, {
  render: () => render10
});
function render10(el) {
  let p = projectMonths(12), rows = p.rows, tot = (k) => sum(rows, (r) => r[k]), goals = state.goals.map(goalInfo).filter((g) => g.remaining > 0), goalNeedYear = sum(goals, (g) => (g.monthlyNeeded || 0) * Math.min(12, g.monthsLeft || 12)), cur = currentMonth(), y = cur.slice(0, 4), past = monthRange(`${y}-01`, cur).map(monthSummary).filter((s) => s.income || s.expenses);
  el.innerHTML = `
  <div class="page-h"><div><h1>Planejamento anual</h1><p class="muted">Proje\xE7\xE3o dos pr\xF3ximos 12 meses com base nas receitas, contas, faturas e na m\xE9dia dos seus gastos</p></div></div>
  <article class="card">
    <div class="plan-ctrl"><label for="sp">Guardar para metas: <b id="spv">${state.settings.savingsPct}%</b> de cada recebimento</label><input type="range" id="sp" min="0" max="50" step="1" value="${state.settings.savingsPct}"></div>
    <div class="pair three"><div><small>Receitas em 12 meses</small><b class="pos">${brl(tot("receitas"))}</b></div><div><small>Reserva para metas em 12 meses</small><b>${brl(tot("poupanca"))}</b></div><div><small>Saldo livre projetado em ${monthShort(rows[11].key)}</small><b class="${rows[11].end < 0 ? "neg" : "pos"}">${brl(rows[11].end)}</b></div></div>
    ${p.avg.partial ? '<p class="banner lv-warn">Ainda h\xE1 poucos dias de registros: a estimativa de gastos do dia a dia fica mais precisa conforme voc\xEA usa o app.</p>' : ""}
    ${goals.length ? `<p class="hint">Suas metas precisam de ${brl(goalNeedYear)} nos pr\xF3ximos 12 meses para cumprir os prazos. A reserva planejada \xE9 de ${brl(tot("poupanca"))}${tot("poupanca") < goalNeedYear ? " \u2014 aumente o percentual ou reduza gastos." : " \u2014 suficiente."}</p>` : ""}
    ${lineChart({ labels: rows.map((r) => monthShort(r.key)), series: [{ name: "Saldo livre acumulado", color: "var(--primary)", values: rows.map((r) => r.end) }, { name: "Sobra do m\xEAs (antes das metas)", color: "var(--ok)", values: rows.map((r) => r.sobra), dashed: !0 }], width: 900, height: 280 })}
  </article>
  <article class="card">
    <div class="table-wrap"><table class="table"><thead><tr><th>M\xEAs</th><th class="r">Receitas</th><th class="r">Contas fixas</th><th class="r">Faturas</th><th class="r">Dia a dia (est.)</th><th class="r">Sobra</th><th class="r">Metas</th><th class="r">Saldo livre</th><th class="r">Comprom.</th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr class="${i === 0 ? "hl" : ""}"><td><b>${monthLabel(r.key)}</b>${i === 0 ? "<small> (restante)</small>" : ""}</td><td class="r">${brl(r.receitas)}</td><td class="r">${brl(r.fixas)}</td><td class="r">${brl(r.faturas)}</td><td class="r">${brl(r.variavel)}</td><td class="r ${r.sobra < 0 ? "neg" : ""}">${brl(r.sobra)}</td><td class="r">${brl(r.poupanca)}</td><td class="r ${r.end < 0 ? "neg" : ""}"><b>${brl(r.end)}</b></td><td class="r"><span class="tag lv-${healthLevel(r.ratio)}">${pct(r.ratio)}</span></td></tr>`).join("")}
    <tr class="total"><td>Total</td><td class="r">${brl(tot("receitas"))}</td><td class="r">${brl(tot("fixas"))}</td><td class="r">${brl(tot("faturas"))}</td><td class="r">${brl(tot("variavel"))}</td><td class="r">${brl(tot("sobra"))}</td><td class="r">${brl(tot("poupanca"))}</td><td></td><td></td></tr>
    </tbody></table></div>
    ${calcBox([`Saldo livre inicial (hoje): ${brl(rows[0].start)}`, "M\xEAs atual: apenas o que ainda falta acontecer (recebimentos, contas e faturas pendentes, gastos do dia a dia nos dias restantes).", `Faturas futuras: parcelas e assinaturas j\xE1 registradas + m\xE9dia de compras avulsas no cart\xE3o (${brl(p.avg.varCartao)}/m\xEAs).`, `Dia a dia: m\xE9dia de gastos avulsos em conta (${brl(p.avg.varConta)}/m\xEAs${p.avg.partial ? ", estimada pelo m\xEAs atual" : `, meses ${p.avg.months.map(monthShort).join(", ")}`}).`, "Sobra = receitas \u2212 contas fixas \u2212 faturas \u2212 dia a dia.", `Saldo livre = saldo anterior + sobra \u2212 reserva para metas (${state.settings.savingsPct}% das receitas).`])}
  </article>
  ${past.length ? `<article class="card"><header class="card-h"><h3>Realizado em ${y}</h3></header><div class="table-wrap"><table class="table"><thead><tr><th>M\xEAs</th><th class="r">Receitas</th><th class="r">Despesas</th><th class="r">Economia</th><th class="r">Taxa</th></tr></thead><tbody>
    ${past.map((s) => `<tr><td>${monthLabel(s.key)}</td><td class="r">${brl(s.income)}</td><td class="r">${brl(s.expenses)}</td><td class="r ${s.saved < 0 ? "neg" : "pos"}">${brl(s.saved)}</td><td class="r">${s.income ? pct(s.rate) : "\u2014"}</td></tr>`).join("")}
    </tbody></table></div></article>` : ""}`;
  let sp = el.querySelector("#sp");
  sp.oninput = () => {
    el.querySelector("#spv").textContent = sp.value + "%";
  }, sp.onchange = async () => {
    await saveSettings({ savingsPct: +sp.value }), changed();
  };
}

// rumo/js/views/settings.js
var settings_exports = {};
__export(settings_exports, {
  render: () => render11
});
async function render11(el) {
  let s = state.settings, persisted = null;
  try {
    persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null;
  } catch {
  }
  let lastB = s.lastBackup ? new Date(s.lastBackup) : null, daysSince = lastB ? Math.floor((Date.now() - lastB) / 864e5) : null, notifSupported = "Notification" in window;
  el.innerHTML = `
  <div class="page-h"><div><h1>Ajustes</h1><p class="muted">Prefer\xEAncias, seguran\xE7a e seus dados</p></div></div>
  <div class="grid two">
    <article class="card set">
      <h3>Geral</h3>
      ${field("Seu nome", `<input id="name" value="${esc(s.userName)}" maxlength="30">`)}
      ${field("Tema", `<select id="theme">${opt("auto", "Autom\xE1tico (segue o sistema)", s.theme)}${opt("light", "Claro", s.theme)}${opt("dark", "Escuro", s.theme)}</select>`)}
      <label class="check"><input type="checkbox" id="hide" ${s.hideValues ? "checked" : ""}> Ocultar valores na tela (modo discreto)</label>
      <button class="btn ghost" data-act="adjust">${icon("wallet", 18)} Ajustar saldo da conta</button>
    </article>
    <article class="card set">
      <h3>Planejamento</h3>
      ${field("Reservar para metas (% de cada recebimento)", `<input type="number" id="savingsPct" min="0" max="80" value="${s.savingsPct}">`)}
      <div class="row">${field("Renda comprometida: equilibrado at\xE9 (%)", `<input type="number" id="healthGood" min="10" max="100" value="${s.healthGood}">`)}
      ${field("Cr\xEDtico acima de (%)", `<input type="number" id="healthWarn" min="10" max="150" value="${s.healthWarn}">`)}</div>
      <div class="row">${field("Avisar vencimentos com (dias)", `<input type="number" id="alertDays" min="1" max="15" value="${s.alertDays}">`)}
      ${field('Considerar "gasto pequeno" at\xE9 (R$)', `<input type="number" id="smallExpense" min="1" value="${s.smallExpense}">`)}</div>
      <label class="check"><input type="checkbox" id="sat" ${s.saturdayBusiness ? "checked" : ""}> Contar s\xE1bado como dia \xFAtil (para o "5\xBA dia \xFAtil")</label>
    </article>
  </div>
  <div class="grid two">
    <article class="card set">
      <h3>Seguran\xE7a e privacidade</h3>
      <p class="muted">Seus dados ficam somente neste aparelho (IndexedDB). Nada \xE9 enviado para servidores.</p>
      ${s.pinHash ? `<p>${icon("lock", 16)} Bloqueio por PIN <b>ativado</b>.</p>
        ${field("Bloquear ap\xF3s inatividade de", `<select id="lockMinutes">${[1, 3, 5, 10, 30].map((m) => opt(m, m + " min", s.lockMinutes)).join("")}</select>`)}
        <div class="btns"><button class="btn ghost" data-act="pin">Trocar PIN</button><button class="btn ghost danger-t" data-act="nopin">Remover PIN</button></div>` : `<button class="btn ghost" data-act="pin">${icon("lock", 18)} Criar PIN de acesso</button>`}
      <p class="hint">Armazenamento persistente: ${persisted === !0 ? "\u2705 garantido pelo navegador" : persisted === !1 ? "\u26A0\uFE0F n\xE3o garantido \u2014 fa\xE7a backups regulares" : "n\xE3o informado pelo navegador"}.</p>
    </article>
    <article class="card set">
      <h3>Alertas de vencimento</h3>
      ${notifSupported ? `<label class="check"><input type="checkbox" id="notif" ${s.notifications && Notification.permission === "granted" ? "checked" : ""}> Notificar contas a vencer ao abrir o app</label>` : '<p class="muted">Este navegador n\xE3o oferece notifica\xE7\xF5es para o app.</p>'}
      <p class="hint">Para lembretes mesmo com o app fechado, exporte os vencimentos para o calend\xE1rio do tablet (Google Agenda / Calend\xE1rio do iPad) \u2014 eles chegam com alarme.</p>
      <button class="btn ghost" data-act="ics">${icon("calendar", 18)} Exportar vencimentos para o calend\xE1rio (.ics)</button>
    </article>
  </div>
  <article class="card set">
    <h3>Seus dados</h3>
    <p class="${daysSince === null || daysSince > 7 ? "banner lv-warn" : "muted"}">${lastB ? `\xDAltimo backup: ${lastB.toLocaleString("pt-BR")} (${daysSince} dia(s) atr\xE1s).` : "Voc\xEA ainda n\xE3o fez nenhum backup."} Recomendado: backup semanal.</p>
    <div class="btns">
      <button class="btn primary" data-act="backup">${icon("down", 18)} Fazer backup</button>
      <button class="btn ghost" data-act="restore">${icon("up", 18)} Restaurar backup</button>
      <button class="btn ghost" data-act="csv">${icon("down", 18)} Exportar CSV</button>
      <button class="btn ghost" data-act="import">${icon("up", 18)} Importar extrato CSV</button>
    </div>
    <hr>
    <button class="btn ghost danger-t" data-act="wipe">${icon("trash", 18)} Apagar todos os dados</button>
  </article>
  <article class="card set">
    <h3>Instalar no tablet</h3>
    <p><b>Android (Chrome):</b> menu \u22EE \u2192 <i>Instalar app</i> ou <i>Adicionar \xE0 tela inicial</i>.<br><b>iPad (Safari):</b> bot\xE3o Compartilhar \u2192 <i>Adicionar \xE0 Tela de In\xEDcio</i>.</p>
    <p class="muted">Depois de instalado, o app funciona sem internet. Vers\xE3o 1.0</p>
  </article>`;
  let num2 = (id, min, max) => clamp(+el.querySelector("#" + id).value || min, min, max);
  el.querySelector("#name").onchange = async (e) => {
    await saveSettings({ userName: e.target.value.trim() }), toast("Salvo");
  }, el.querySelector("#theme").onchange = async (e) => {
    await saveSettings({ theme: e.target.value }), applyTheme();
  }, el.querySelector("#hide").onchange = async (e) => {
    await saveSettings({ hideValues: e.target.checked }), setHideValues(e.target.checked), changed();
  };
  for (let [id, min, max] of [["savingsPct", 0, 80], ["healthGood", 10, 100], ["healthWarn", 10, 150], ["alertDays", 1, 15], ["smallExpense", 1, 1e5]])
    el.querySelector("#" + id).onchange = async () => {
      let patch = { [id]: num2(id, min, max) };
      id === "healthWarn" && patch.healthWarn < s.healthGood && (patch.healthWarn = s.healthGood), id === "healthGood" && patch.healthGood > s.healthWarn && (patch.healthGood = s.healthWarn), await saveSettings(patch), toast("Salvo"), changed();
    };
  el.querySelector("#sat").onchange = async (e) => {
    await saveSettings({ saturdayBusiness: e.target.checked }), toast("Salvo"), changed();
  };
  let lm = el.querySelector("#lockMinutes");
  lm && (lm.onchange = async (e) => {
    await saveSettings({ lockMinutes: +e.target.value }), toast("Salvo");
  });
  let nt = el.querySelector("#notif");
  nt && (nt.onchange = async (e) => {
    e.target.checked ? await enableNotifications() || (e.target.checked = !1) : await saveSettings({ notifications: !1 });
  });
  let A = (k, fn) => {
    let b = el.querySelector(`[data-act=${k}]`);
    b && (b.onclick = fn);
  };
  A("adjust", () => adjustBalanceForm()), A("pin", () => setupPin()), A("nopin", async () => {
    await confirmDialog("Remover o PIN de acesso?", { ok: "Remover", danger: !0 }) && (await saveSettings({ pinHash: null, pinSalt: null }), toast("PIN removido"), changed());
  }), A("ics", () => exportICS()), A("backup", () => backupDialog()), A("restore", () => restoreDialog()), A("csv", () => exportCSV()), A("import", () => importDialog()), A("wipe", async () => {
    await confirmDialog("Isso apaga TODOS os lan\xE7amentos, cart\xF5es, metas e configura\xE7\xF5es deste aparelho. Fa\xE7a um backup antes. Continuar?", { ok: "Apagar tudo", danger: !0 }) && openSheet({
      title: "Confirma\xE7\xE3o final",
      body: `<p>Digite <b>APAGAR</b> para confirmar.</p>${field("", '<input id="cf" autocomplete="off" autofocus>')}`,
      actions: [{ label: "Cancelar", cls: "ghost" }, { label: "Apagar tudo", cls: "danger", onClick: async (sh) => {
        if (sh.el.querySelector("#cf").value.trim().toUpperCase() !== "APAGAR") throw new Error("Digite APAGAR para confirmar.");
        await replaceAll({}), location.hash = "", location.reload();
      } }]
    });
  });
}

// rumo/js/app.js
var ROUTES = [
  { id: "inicio", label: "In\xEDcio", icon: "home", view: dashboard_exports, main: !0 },
  { id: "lancamentos", label: "Lan\xE7amentos", icon: "list", view: transactions_exports, main: !0 },
  { id: "cartoes", label: "Cart\xF5es", icon: "card", view: cards_exports, main: !0 },
  { id: "recorrentes", label: "Receitas e contas", icon: "repeat", view: recurring_exports },
  { id: "orcamento", label: "Categorias e limites", icon: "pie", view: budget_exports },
  { id: "metas", label: "Metas", icon: "target", view: goals_exports },
  { id: "calendario", label: "Calend\xE1rio", icon: "calendar", view: calendar_exports },
  { id: "assistente", label: "Assistente", icon: "spark", view: assistant_exports, main: !0 },
  { id: "relatorios", label: "Relat\xF3rios", icon: "chart", view: reports_exports },
  { id: "planejamento", label: "Planejamento anual", icon: "map", view: planning_exports },
  { id: "ajustes", label: "Ajustes", icon: "gear", view: settings_exports }
], DEFAULT_CATEGORIES = [
  ["cat-educacao", "Educa\xE7\xE3o e p\xF3s-gradua\xE7\xE3o", "\u{1F393}", "#5b7cfa", "necessario"],
  ["cat-combustivel", "Combust\xEDvel", "\u26FD", "#e0794a", "necessario"],
  ["cat-alimentacao", "Alimenta\xE7\xE3o", "\u{1F37D}\uFE0F", "#2fa58f", "essencial"],
  ["cat-saude", "Sa\xFAde", "\u{1FA7A}", "#e5627a", "essencial"],
  ["cat-lazer", "Lazer", "\u{1F389}", "#9b6cf0", "dispensavel"],
  ["cat-beleza", "Beleza e cuidados pessoais", "\u{1F485}", "#d45fb0", "dispensavel"],
  ["cat-compras", "Compras", "\u{1F6CD}\uFE0F", "#f2a33a", "dispensavel"],
  ["cat-assinaturas", "Assinaturas", "\u{1F501}", "#3aa6d8", "dispensavel"],
  ["cat-fixas", "Despesas fixas", "\u{1F3E0}", "#64748b", "essencial"],
  ["cat-casamento", "Casamento", "\u{1F48D}", "#c9a227", "necessario"],
  ["cat-outros", "Outros", "\u{1F4E6}", "#7aa63c", "necessario"]
], current = null, main = null;
function applyTheme() {
  let t = state.settings.theme, dark = t === "dark" || t === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  let meta = document.querySelector("meta[name=theme-color]");
  meta && (meta.content = dark ? "#14171f" : "#f5f6fa"), document.querySelectorAll("[data-shell=theme]").forEach((b) => b.innerHTML = icon(dark ? "sun" : "moon"));
}
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme());
function shell() {
  let nav = ROUTES.map((r) => `<a href="#${r.id}" data-nav="${r.id}">${icon(r.icon)}<span>${r.label}</span></a>`).join(""), bottom = ROUTES.filter((r) => r.main).map((r) => `<a href="#${r.id}" data-nav="${r.id}">${icon(r.icon)}<span>${r.label}</span></a>`).join("");
  document.getElementById("app").innerHTML = `
    <aside class="side">
      <div class="brand"><img src="icon-192.png" alt="" width="34" height="34"><b>Rumo</b><small>finan\xE7as</small></div>
      <nav class="nav">${nav}</nav>
      <div class="side-foot"><button class="icon-btn" data-shell="hide" aria-label="Ocultar valores"></button><button class="icon-btn" data-shell="theme" aria-label="Alternar tema"></button></div>
    </aside>
    <header class="topbar"><div class="brand"><img src="icon-192.png" alt="" width="28" height="28"><b>Rumo</b></div>
      <div><button class="icon-btn" data-shell="hide" aria-label="Ocultar valores"></button><button class="icon-btn" data-shell="theme" aria-label="Alternar tema"></button></div></header>
    <main id="main" tabindex="-1"></main>
    <nav class="bottom">${bottom}<button data-shell="more">${icon("more")}<span>Mais</span></button></nav>
    <button class="fab" data-shell="add" aria-label="Registrar despesa">${icon("plus", 28)}</button>`, main = document.getElementById("main"), document.querySelectorAll("[data-shell=theme]").forEach((b) => b.onclick = async () => {
    let dark = document.documentElement.dataset.theme === "dark";
    await saveSettings({ theme: dark ? "light" : "dark" }), applyTheme();
  }), document.querySelectorAll("[data-shell=hide]").forEach((b) => b.onclick = async () => {
    await saveSettings({ hideValues: !state.settings.hideValues }), setHideValues(state.settings.hideValues), updateHideBtn(), changed();
  }), document.querySelector("[data-shell=add]").onclick = () => quickMenu(), document.querySelector("[data-shell=more]").onclick = () => {
    openSheet({
      title: "Menu",
      body: `<nav class="more-nav">${ROUTES.map((r) => `<a href="#${r.id}" data-go>${icon(r.icon)}<span>${r.label}</span></a>`).join("")}</nav>`,
      onMount: (el, api) => el.querySelectorAll("[data-go]").forEach((a) => a.addEventListener("click", () => api.close()))
    });
  }, updateHideBtn(), applyTheme();
}
function updateHideBtn() {
  document.querySelectorAll("[data-shell=hide]").forEach((b) => b.innerHTML = icon(state.settings.hideValues ? "eyeoff" : "eye"));
}
function quickMenu() {
  state.settings.setupDone && expenseForm();
}
function parseHash() {
  let h = location.hash.replace(/^#/, ""), [id, qs] = h.split("?"), params = Object.fromEntries(new URLSearchParams(qs || ""));
  return { id: ROUTES.some((r) => r.id === id) ? id : "inicio", params };
}
async function render12(keepScroll = !1) {
  let { id, params } = parseHash(), route = ROUTES.find((r) => r.id === id), y = window.scrollY;
  current !== id && (keepScroll = !1, current = id), document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === id)), document.title = `${route.label} \xB7 Rumo`;
  try {
    await route.view.render(main, params);
  } catch (e) {
    console.error(e), main.innerHTML = `<div class="banner lv-crit">Ocorreu um erro ao montar esta tela: ${esc(e.message)}</div>`;
  }
  window.scrollTo(0, keepScroll ? y : 0);
}
window.addEventListener("hashchange", () => render12());
bus.addEventListener("change", () => render12(!0));
async function seedCategories() {
  state.categories.length || await saveMany("categories", DEFAULT_CATEGORIES.map(([id, name, ic, color, priority]) => ({ id, name, icon: ic, color, priority, limit: 0 })));
}
function setupWizard() {
  let cur = currentMonth(), incs = [
    { name: "Sal\xE1rio", amount: 2050, rule: "businessDay", day: 5, weekend: "manter" },
    { name: "Recebimento do dia 20", amount: 1200, rule: "fixedDay", day: 20, weekend: "manter" },
    { name: "Aluguel (renda extra)", amount: 600, rule: "fixedDay", day: 10, weekend: "manter" }
  ], incRow = (i, n) => `<div class="inc-row" data-i="${n}">
    <input name="iname${n}" value="${esc(i.name)}" placeholder="Nome" aria-label="Nome">
    ${moneyField("iamt" + n, moneyInput(i.amount))}
    <select name="irule${n}" aria-label="Regra">${opt("businessDay", "dia \xFAtil n\xBA", i.rule)}${opt("fixedDay", "todo dia", i.rule)}</select>
    <input type="number" name="iday${n}" min="1" max="31" value="${i.day}" aria-label="Dia">
    <label class="check sm"><input type="checkbox" name="ion${n}" checked> ativa</label></div>`;
  openSheet({
    title: "Vamos configurar seu app",
    wide: !0,
    className: "setup",
    body: `<form class="form" id="wz">
      <p class="lead">Leva 1 minuto. Tudo pode ser alterado depois.</p>
      <h3>1. Voc\xEA</h3>
      <div class="row">${field("Como quer ser chamado(a)?", '<input name="name" maxlength="30" autofocus>')}
      ${field("Quanto voc\xEA tem hoje na conta?", moneyField("balance", ""), "Some contas e dinheiro dispon\xEDvel. Se tiver dinheiro guardado para metas, inclua aqui e informe nas metas depois.")}</div>
      <h3>2. Suas receitas</h3>
      <p class="muted">J\xE1 preenchi com a estrutura que voc\xEA informou. Ajuste a data do aluguel e o que mais precisar.</p>
      <div class="inc-list">${incs.map(incRow).join("")}</div>
      <h3>3. Cart\xE3o de cr\xE9dito (opcional)</h3>
      <div class="row">${field("Nome", '<input name="cname" placeholder="Ex.: Nubank">')}${field("Limite", moneyField("climit", ""))}
      ${field("Fecha dia", '<input type="number" name="cclose" min="1" max="31" placeholder="Ex.: 3">')}${field("Vence dia", '<input type="number" name="cdue" min="1" max="31" placeholder="Ex.: 10">')}</div>
    </form>`,
    actions: [{ label: "Come\xE7ar a usar", cls: "primary", onClick: async (sh) => finishSetup(sh.el.querySelector("#wz"), incs.length) }],
    onClose: () => {
      state.settings.setupDone || setTimeout(setupWizard, 50);
    }
  });
}
async function finishSetup(f, nInc) {
  let d = new FormData(f), balance = parseMoney(d.get("balance") || "0");
  if (!isFinite(balance)) throw new Error("Saldo inv\xE1lido.");
  let cur = currentMonth();
  await seedCategories();
  let incomes = [];
  for (let n = 0; n < nInc; n++) {
    if (!f.elements["ion" + n].checked) continue;
    let amount = parseMoney(d.get("iamt" + n));
    if (!(amount > 0)) continue;
    let inc = { id: uid(), name: (d.get("iname" + n) || "Receita").trim(), amount, rule: d.get("irule" + n), day: clamp(+d.get("iday" + n) || 1, 1, 31), weekend: "manter", startMonth: cur, endMonth: null, active: !0 };
    incomeDate(inc, cur) < today() && (inc.startMonth = addMonths(cur, 1)), incomes.push(inc);
  }
  await saveMany("incomes", incomes), Math.abs(balance) > 0 && await save("transactions", { id: uid(), type: "ajuste", description: "Saldo inicial", amount: balance, date: today(), paid: !0 });
  let cname = (d.get("cname") || "").trim();
  if (cname) {
    let card = { id: uid(), name: cname, limit: parseMoney(d.get("climit") || "0") || 0, closingDay: clamp(+d.get("cclose") || 1, 1, 31), dueDay: clamp(+d.get("cdue") || 10, 1, 31), color: COLORS[0], active: !0 };
    card.startInvoice = autoStartInvoice(card), await save("cards", card);
  }
  await saveSettings({ setupDone: !0, userName: (d.get("name") || "").trim(), createdAt: Date.now() }), toast('Tudo pronto! Registre suas contas fixas em "Receitas e contas".', "ok", 4500), changed();
}
var lastActive = Date.now(), locked = !1;
function setupPin() {
  openSheet({
    title: state.settings.pinHash ? "Trocar PIN" : "Criar PIN",
    body: `<form class="form" id="pinf">${field("Novo PIN (4 a 8 n\xFAmeros)", '<input type="password" inputmode="numeric" name="p1" maxlength="8" autocomplete="new-password" autofocus>')}${field("Repita o PIN", '<input type="password" inputmode="numeric" name="p2" maxlength="8" autocomplete="new-password">')}
      <p class="hint">Se esquecer o PIN, s\xF3 ser\xE1 poss\xEDvel acessar apagando os dados do app no navegador. Mantenha backups.</p></form>`,
    actions: [{ label: "Cancelar", cls: "ghost" }, { label: "Salvar PIN", cls: "primary", onClick: async (sh) => {
      let f = sh.el.querySelector("#pinf"), p1 = f.p1.value.trim(), p2 = f.p2.value.trim();
      if (!/^\d{4,8}$/.test(p1)) throw new Error("O PIN deve ter de 4 a 8 n\xFAmeros.");
      if (p1 !== p2) throw new Error("Os PINs n\xE3o conferem.");
      if (!(window.crypto && crypto.subtle)) throw new Error("Este navegador n\xE3o permite criar PIN fora de HTTPS.");
      let { hash, salt } = await hashPin(p1);
      await saveSettings({ pinHash: hash, pinSalt: salt }), toast("PIN ativado"), changed();
    } }]
  });
}
async function lock() {
  if (locked || !state.settings.pinHash) return;
  locked = !0;
  let ov = document.createElement("div");
  ov.className = "lock", ov.innerHTML = `<div class="lock-box"><img src="icon-192.png" width="64" height="64" alt=""><h2>Rumo bloqueado</h2><p class="muted">Digite seu PIN</p>
    <input type="password" inputmode="numeric" maxlength="8" autocomplete="off" id="pin" aria-label="PIN">
    <div class="pinpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "", 0, "\u232B"].map((k) => `<button type="button" ${k === "" ? "disabled" : ""} data-k="${k}">${k}</button>`).join("")}</div>
    <button class="btn primary block" id="unlock">Entrar</button><p class="err" id="perr"></p></div>`, document.body.appendChild(ov), document.body.classList.add("noscroll");
  let inp = ov.querySelector("#pin"), tryUnlock = async () => {
    let { hash } = await hashPin(inp.value, state.settings.pinSalt);
    hash === state.settings.pinHash ? (ov.remove(), locked = !1, lastActive = Date.now(), document.body.classList.remove("noscroll")) : (ov.querySelector("#perr").textContent = "PIN incorreto", inp.value = "");
  };
  ov.querySelectorAll("[data-k]").forEach((b) => b.onclick = () => {
    let k = b.dataset.k;
    k === "\u232B" ? inp.value = inp.value.slice(0, -1) : inp.value.length < 8 && (inp.value += k), inp.value.length >= 4 && inp.value.length === inp.maxLength && tryUnlock();
  }), ov.querySelector("#unlock").onclick = tryUnlock, inp.onkeydown = (e) => {
    e.key === "Enter" && tryUnlock();
  }, setTimeout(() => inp.focus(), 100);
}
["pointerdown", "keydown", "scroll"].forEach((ev) => window.addEventListener(ev, () => {
  locked || (lastActive = Date.now());
}, { passive: !0 }));
var hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    return;
  }
  let mins = state.settings.lockMinutes || 5;
  state.settings.pinHash && Date.now() - Math.max(hiddenAt, lastActive) > mins * 6e4 && lock(), dailyTasks().then(() => render12(!0));
});
setInterval(() => {
  state.settings.pinHash && !locked && Date.now() - lastActive > (state.settings.lockMinutes || 5) * 6e4 && lock();
}, 2e4);
async function dailyTasks() {
  let pend = pendingAutoPays();
  pend.length && (await saveMany("transactions", pend.map((p) => ({ id: uid(), type: "despesa", billId: p.bill.id, refMonth: p.key, description: p.bill.description, amount: p.bill.amount, date: p.due, categoryId: p.bill.categoryId, priority: p.bill.priority, paid: !0, auto: !0 }))), toast(`${pend.length} conta(s) em d\xE9bito autom\xE1tico lan\xE7ada(s) como pagas`, "ok", 4e3)), checkNotifications();
}
async function start() {
  try {
    await openDB(), await loadAll();
  } catch (e) {
    document.getElementById("app").innerHTML = `<div class="fatal"><h2>N\xE3o foi poss\xEDvel abrir o banco de dados</h2><p>${esc(e.message)}</p><p>Verifique se o navegador n\xE3o est\xE1 em modo an\xF4nimo e se h\xE1 espa\xE7o livre.</p></div>`;
    return;
  }
  setHideValues(state.settings.hideValues), shell(), state.settings.setupDone || await seedCategories(), render12(), state.settings.setupDone ? (state.settings.pinHash && lock(), await dailyTasks(), pendingAutoPays().length === 0 && render12(!0)) : setupWizard(), requestPersistence(), "serviceWorker" in navigator && location.protocol !== "file:" && navigator.serviceWorker.register("sw.js").then((reg) => {
    reg.addEventListener("updatefound", () => {
      let nw = reg.installing;
      nw && nw.addEventListener("statechange", () => {
        nw.state === "installed" && navigator.serviceWorker.controller && toast("Nova vers\xE3o dispon\xEDvel. Feche e abra o app para atualizar.", "ok", 6e3);
      });
    });
  }).catch((err) => console.warn("SW", err));
}
start();
export {
  applyTheme,
  setupPin
};
