const APP_VERSION = "2.3-payment-methods";
const STORAGE_KEY = "trip-expense-tracker-v1";
const icons = { Food: "🍽️", Transport: "🚕", Stay: "🏨", Activities: "🎟️", Shopping: "🛍️", Health: "💊", Other: "🧾" };

let state = loadState();
let currentKind = "group";
let people = Math.max(2, Number(state.lastPeople) || 4);
let selectedPeople = new Set(state.people || []);
const $ = (id) => document.getElementById(id);
const els = {
  currency: $("currency"), totalSpent: $("totalSpent"), todaySpent: $("todaySpent"), budgetLeft: $("budgetLeft"),
  budgetHint: $("budgetHint"), expenseCount: $("expenseCount"), budgetForm: $("budgetForm"), budgetInput: $("budgetInput"),
  budgetProgress: $("budgetProgress"), budgetProgressText: $("budgetProgressText"), form: $("expenseForm"),
  formTitle: $("formTitle"), expenseId: $("expenseId"), title: $("title"), amount: $("amount"), date: $("date"),
  category: $("category"), payment: $("payment"), note: $("note"), submitButton: $("submitButton"),
  cancelEdit: $("cancelEdit"), breakdown: $("categoryBreakdown"), list: $("expenseList"), empty: $("emptyState"),
  recentList: $("recentList"), recentEmpty: $("recentEmpty"), search: $("search"), filterCategory: $("filterCategory"),
  exportCsv: $("exportCsv"), importCsv: $("importCsv"), importFile: $("importFile"), toast: $("toast"),
  pendingRecovery: $("pendingRecovery"), groupPaid: $("groupPaid"), groupRecovered: $("groupRecovered"),
  recoverPaid: $("recoverPaid"), recoverGot: $("recoverGot"), recoverPending: $("recoverPending"),
  groupList: $("groupList"), groupEmpty: $("groupEmpty"), groupFields: $("groupFields"),
  peopleCount: $("peopleCount"), splitPreview: $("splitPreview"), recoveredInput: $("recoveredInput"),
  amountLabel: $("amountLabel"), kindGroup: $("kindGroup"), kindPersonal: $("kindPersonal"),
  peopleChips: $("peopleChips"), newPerson: $("newPerson"), addPerson: $("addPerson"),
  peopleList: $("peopleList"), peopleEmpty: $("peopleEmpty"), filterPayment: $("filterPayment"),
  paymentBreakdown: $("paymentBreakdown"), paymentOther: $("paymentOther"),
  payCash: $("payCash"), payUpi: $("payUpi"), payCard: $("payCard"),
  payCashMeta: $("payCashMeta"), payUpiMeta: $("payUpiMeta"), payCardMeta: $("payCardMeta")
};

function normalizeExpense(item) {
  const amount = Number(item.amount) || 0;
  const kind = item.kind === "group" ? "group" : "personal";
  const peopleCount = Math.max(2, Number(item.people) || 2);
  const myShare = kind === "group"
    ? Math.min(amount, Math.max(0, Number(item.myShare ?? amount / peopleCount) || 0))
    : amount;
  const recoverable = kind === "group" ? Math.max(0, amount - myShare) : 0;
  const participants = kind === "group" && Array.isArray(item.participants)
    ? item.participants.filter((person) => person?.name).map((person) => ({
        name: String(person.name).trim(),
        share: round2(Math.max(0, Number(person.share) || 0)),
        recovered: round2(Math.min(Math.max(0, Number(person.share) || 0), Math.max(0, Number(person.recovered) || 0)))
      }))
    : [];
  const participantRecovered = participants.reduce((sum, person) => sum + person.recovered, 0);
  return {
    ...item, id: item.id || crypto.randomUUID(), amount, kind, people: peopleCount,
    myShare: round2(myShare), participants,
    recovered: participants.length ? Math.min(recoverable, participantRecovered)
      : Math.min(recoverable, Math.max(0, Number(item.recovered) || 0)),
    category: icons[item.category] ? item.category : "Other", payment: item.payment || "Other",
    note: item.note || "", createdAt: item.createdAt || Date.now(), schemaVersion: 2
  };
}
function normalizeState(saved) {
  return {
    currency: "INR", budget: 0, lastPeople: 4, people: [], ...saved,
    expenses: Array.isArray(saved?.expenses) ? saved.expenses.map(normalizeExpense) : [],
    schemaVersion: 2
  };
}
function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.expenses)) return normalizeState(saved);
  } catch (_) {}
  return normalizeState({});
}
function round2(value) { return Math.round((Number(value) || 0) * 100) / 100; }
function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("IndexedDB unavailable"));
    const request = indexedDB.open("trip-expense-tracker", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("data");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function saveToIndexedDb() {
  try {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("data", "readwrite");
      tx.objectStore("data").put(state, "state");
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (_) {}
}
async function loadFromIndexedDb() {
  try {
    const db = await openDatabase();
    const saved = await new Promise((resolve, reject) => {
      const request = db.transaction("data", "readonly").objectStore("data").get("state");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    if (saved && Array.isArray(saved.expenses) &&
        ((saved.updatedAt || 0) > (state.updatedAt || 0) || saved.expenses.length > state.expenses.length)) {
      state = normalizeState(saved);
      people = Math.max(2, Number(state.lastPeople) || people);
      selectedPeople = new Set(state.people || []);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } else if (state.expenses.length || state.budget) {
      saveToIndexedDb();
    }
    applyRestoreExpenses();
    syncPeople(); renderPeopleChips(); render();
  } catch (_) {
    applyRestoreExpenses(); render();
  }
}
function saveState() {
  state.updatedAt = Date.now(); state.schemaVersion = 2; state.lastPeople = people;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
  saveToIndexedDb();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
}
const RESTORE_EXPENSES = [
  { title: "Bam Bir stay", category: "Stay", amount: 2162 },
  { title: "Mcleodganj stay", category: "Stay", amount: 1045 },
  { title: "Return train", category: "Transport", amount: 2500 },
  { title: "Barot stay", category: "Stay", amount: 633 }
];
function applyRestoreExpenses() {
  const hasTicks = state.expenses.some((item) => item.title.toLowerCase() === "ticks" && item.amount === 3600);
  if (hasTicks) {
    const before = state.expenses.length;
    state.expenses = state.expenses.filter((item) =>
      !(item.title === "Train Ticket Mumbai to Chandigarh" && item.amount === 3600 && item.note === "Restored from screenshot"));
    if (state.expenses.length !== before) saveState();
  }
  if (state.restoredScreenshotExpenses) return;
  const existing = new Set(state.expenses.map((item) => `${item.title}|${item.amount}`));
  RESTORE_EXPENSES.forEach((item, index) => {
    if (!existing.has(`${item.title}|${item.amount}`)) {
      state.expenses.push(normalizeExpense({
        id: crypto.randomUUID(), title: item.title, amount: item.amount, date: "2026-12-21",
        category: item.category, payment: "Other", note: "Restored from screenshot",
        createdAt: Date.now() + index, kind: "personal"
      }));
    }
  });
  state.restoredScreenshotExpenses = true;
  saveState();
}
function money(value) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: state.currency, maximumFractionDigits: 2 }).format(value || 0);
}
function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
function prettyDate(value) {
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${value}T12:00:00`));
}
function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
}
function toast(message) {
  els.toast.textContent = message; els.toast.classList.add("show");
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => els.toast.classList.remove("show"), 2400);
}
function myShareOf(item) { return item.kind === "group" ? item.myShare : item.amount; }
function pendingOf(item) {
  return item.kind === "group" ? Math.max(0, round2(item.amount - item.myShare - item.recovered)) : 0;
}
function totals() {
  const group = state.expenses.filter((item) => item.kind === "group");
  return {
    trueSpend: state.expenses.reduce((sum, item) => sum + myShareOf(item), 0),
    today: state.expenses.filter((item) => item.date === todayKey()).reduce((sum, item) => sum + myShareOf(item), 0),
    groupPaid: group.reduce((sum, item) => sum + item.amount, 0),
    recovered: group.reduce((sum, item) => sum + item.recovered, 0),
    pending: group.reduce((sum, item) => sum + pendingOf(item), 0)
  };
}
const paymentIcons = { Cash: "💵", UPI: "📱", Card: "💳", Wallet: "👛", Other: "🧾" };
function paymentTotals() {
  const methods = ["Cash", "UPI", "Card", "Wallet", "Other"];
  const result = Object.fromEntries(methods.map((m) => [m, { paid: 0, share: 0, count: 0 }]));
  state.expenses.forEach((item) => {
    const method = methods.includes(item.payment) ? item.payment : "Other";
    result[method].paid += item.amount;
    result[method].share += myShareOf(item);
    result[method].count += 1;
  });
  return result;
}
function effectivePeople() { return selectedPeople.size ? selectedPeople.size + 1 : people; }
function renderPeopleChips() {
  const names = state.people || [];
  els.peopleChips.innerHTML = names.length
    ? names.map((name) => `<button type="button" class="person-chip ${selectedPeople.has(name) ? "selected" : ""}" data-person="${escapeHtml(name)}">${selectedPeople.has(name) ? "✓ " : ""}${escapeHtml(name)}</button>`).join("")
    : `<span class="muted">No names yet — add your group below.</span>`;
}
function addNamesFromInput() {
  const names = els.newPerson.value.split(",").map((name) => name.trim()).filter(Boolean);
  if (!names.length) return;
  state.people = state.people || [];
  names.forEach((name) => {
    if (!state.people.some((existing) => existing.toLowerCase() === name.toLowerCase())) state.people.push(name);
    const saved = state.people.find((existing) => existing.toLowerCase() === name.toLowerCase());
    selectedPeople.add(saved);
  });
  els.newPerson.value = "";
  saveState(); renderPeopleChips(); updateSplitPreview();
  toast("Names saved for every dinner");
}
function showPage(page) {
  document.querySelectorAll(".page").forEach((el) => el.classList.toggle("active", el.dataset.page === page));
  document.querySelectorAll(".nav-item").forEach((el) => el.classList.toggle("active", el.dataset.nav === page));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function setKind(kind) {
  currentKind = kind;
  els.kindGroup.classList.toggle("active", kind === "group");
  els.kindPersonal.classList.toggle("active", kind === "personal");
  els.groupFields.classList.toggle("hidden", kind !== "group");
  els.amountLabel.textContent = kind === "group" ? "Total bill paid" : "Amount";
  els.submitButton.textContent = els.expenseId.value ? "Save changes" : kind === "group" ? "＋ Add group payment" : "＋ Add personal expense";
  updateSplitPreview();
}
function syncPeople() { els.peopleCount.textContent = people; updateSplitPreview(); }
function updateSplitPreview() {
  if (currentKind !== "group") return;
  const amount = Number(els.amount.value) || 0;
  if (!amount) {
    els.splitPreview.textContent = "Enter the bill to see your share and what to recover.";
    return;
  }
  const splitCount = effectivePeople();
  const share = round2(amount / splitCount);
  const recover = round2(amount - share);
  const already = Math.min(recover, Math.max(0, Number(els.recoveredInput.value) || 0));
  els.splitPreview.innerHTML = `Split ${splitCount} ways · Your share <strong>${money(share)}</strong> · To recover <strong>${money(recover)}</strong>` +
    (selectedPeople.size ? `<br>${[...selectedPeople].map((name) => `${escapeHtml(name)} owes <strong>${money(share)}</strong>`).join(" · ")}` : "") +
    (already ? `<br>Still pending <strong>${money(recover - already)}</strong>` : "");
}
function resetForm(kind = currentKind) {
  els.form.reset(); els.expenseId.value = ""; els.date.value = todayKey();
  els.title.value = kind === "group" ? "Dinner" : "";
  els.category.value = "Food"; els.payment.value = "Card"; els.recoveredInput.value = "";
  els.formTitle.textContent = "Add expense"; els.cancelEdit.classList.add("hidden");
  selectedPeople = new Set(state.people || []);
  renderPeopleChips();
  setKind(kind);
}
function expenseCard(item, actions = true) {
  const pending = pendingOf(item);
  const group = item.kind === "group";
  return `<article class="expense">
    <div class="expense-icon" aria-hidden="true">${group ? "👥" : icons[item.category] || icons.Other}</div>
    <div class="expense-main">
      <strong>${escapeHtml(item.title)}</strong>
      <span>${group ? `Group · split ${item.people}` : escapeHtml(item.category)} · ${prettyDate(item.date)} · ${escapeHtml(item.payment)}</span>
      ${group ? `<br><span class="badge ${pending ? "" : "done"}">${pending ? `${money(pending)} to recover` : "Fully recovered"}</span>` : ""}
      ${item.note ? `<br><span>${escapeHtml(item.note)}</span>` : ""}
    </div>
    <div class="expense-side">
      <span class="expense-amount">${money(myShareOf(item))}${group ? `<small>paid ${money(item.amount)}</small>` : ""}</span>
      ${actions ? `<div class="expense-actions"><button class="small" type="button" data-edit="${item.id}">Edit</button><button class="danger" type="button" data-delete="${item.id}">Delete</button></div>` : ""}
    </div>
  </article>`;
}
function render() {
  const t = totals();
  els.currency.value = state.currency;
  els.totalSpent.textContent = money(t.trueSpend);
  els.todaySpent.textContent = money(t.today);
  els.pendingRecovery.textContent = money(t.pending);
  els.groupPaid.textContent = money(t.groupPaid);
  els.groupRecovered.textContent = money(t.recovered);
  els.recoverPaid.textContent = money(t.groupPaid);
  els.recoverGot.textContent = money(t.recovered);
  els.recoverPending.textContent = money(t.pending);
  els.expenseCount.textContent = state.expenses.length
    ? `${state.expenses.length} entr${state.expenses.length === 1 ? "y" : "ies"} · your share only`
    : "No expenses yet";
  els.budgetInput.value = state.budget || "";
  if (state.budget > 0) {
    const left = state.budget - t.trueSpend;
    const percent = Math.min(100, (t.trueSpend / state.budget) * 100);
    els.budgetLeft.textContent = money(left);
    els.budgetHint.textContent = left >= 0 ? "Still available" : "Over budget";
    els.budgetProgress.style.width = `${percent}%`;
    els.budgetProgressText.textContent = `${money(t.trueSpend)} of ${money(state.budget)} used (${percent.toFixed(0)}%).`;
  } else {
    els.budgetLeft.textContent = "Set budget"; els.budgetHint.textContent = "Optional";
    els.budgetProgress.style.width = "0%";
    els.budgetProgressText.textContent = "Add a budget to track what is left.";
  }
  const sorted = [...state.expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  els.recentList.innerHTML = sorted.slice(0, 4).map((item) => expenseCard(item, false)).join("");
  els.recentEmpty.classList.toggle("hidden", sorted.length > 0);

  const pay = paymentTotals();
  const paidOut = Object.values(pay).reduce((sum, v) => sum + v.paid, 0);
  const setPay = (amountEl, metaEl, method) => {
    amountEl.textContent = money(pay[method].paid);
    metaEl.textContent = `${pay[method].count} entr${pay[method].count === 1 ? "y" : "ies"} · my share ${money(pay[method].share)}`;
  };
  setPay(els.payCash, els.payCashMeta, "Cash");
  setPay(els.payUpi, els.payUpiMeta, "UPI");
  setPay(els.payCard, els.payCardMeta, "Card");
  const otherPaid = pay.Wallet.paid + pay.Other.paid;
  els.paymentOther.textContent = otherPaid ? `Wallet / Other: ${money(otherPaid)} paid out` : "";
  els.paymentBreakdown.innerHTML = ["Cash", "UPI", "Card", "Wallet", "Other"]
    .filter((method) => pay[method].count > 0)
    .map((method) => `
    <div class="breakdown-row"><div class="breakdown-label"><span>${paymentIcons[method]} ${method}</span><span>${money(pay[method].paid)} · ${paidOut ? Math.round(pay[method].paid / paidOut * 100) : 0}%</span></div>
    <div class="bar"><span style="width:${paidOut ? pay[method].paid / paidOut * 100 : 0}%"></span></div>
    <small class="muted">${pay[method].count} entr${pay[method].count === 1 ? "y" : "ies"} · my share ${money(pay[method].share)}</small></div>`).join("")
    || `<p class="muted">Cash, UPI and card totals will appear after your first expense.</p>`;

  const byCategory = {};
  state.expenses.forEach((item) => { byCategory[item.category] = (byCategory[item.category] || 0) + myShareOf(item); });
  const categories = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  els.breakdown.innerHTML = categories.length ? categories.map(([category, amount]) => `
    <div class="breakdown-row"><div class="breakdown-label"><span>${icons[category] || icons.Other} ${escapeHtml(category)}</span><span>${money(amount)} · ${t.trueSpend ? Math.round(amount / t.trueSpend * 100) : 0}%</span></div>
    <div class="bar"><span style="width:${t.trueSpend ? amount / t.trueSpend * 100 : 0}%"></span></div></div>`).join("")
    : `<p class="muted">Your category breakdown will appear after your first expense.</p>`;

  const query = els.search.value.trim().toLowerCase();
  const filter = els.filterCategory.value;
  const payFilter = els.filterPayment.value;
  const visible = sorted.filter((item) => filter === "All" || item.category === filter)
    .filter((item) => payFilter === "All" || item.payment === payFilter)
    .filter((item) => !query || `${item.title} ${item.category} ${item.payment} ${item.note} ${item.kind}`.toLowerCase().includes(query));
  els.empty.classList.toggle("hidden", visible.length > 0);
  els.list.innerHTML = visible.map((item) => expenseCard(item)).join("");

  const byPerson = {};
  state.expenses.filter((item) => item.kind === "group").forEach((item) => {
    (item.participants || []).forEach((person) => {
      byPerson[person.name] = byPerson[person.name] || { owed: 0, recovered: 0 };
      byPerson[person.name].owed += person.share;
      byPerson[person.name].recovered += person.recovered;
    });
  });
  const personRows = Object.entries(byPerson)
    .map(([name, value]) => ({ name, ...value, pending: round2(value.owed - value.recovered) }))
    .sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name));
  els.peopleEmpty.classList.toggle("hidden", personRows.length > 0);
  els.peopleList.innerHTML = personRows.map((person) => `
    <article class="person-row">
      <div class="avatar">${escapeHtml(person.name.slice(0, 1).toUpperCase())}</div>
      <div class="person-main"><strong>${escapeHtml(person.name)}</strong>
      <span>Owed ${money(person.owed)} · paid back ${money(person.recovered)}</span></div>
      <div class="person-pending ${person.pending ? "" : "done"}"><span>${person.pending ? "Still owes" : "Settled"}</span><strong>${money(person.pending)}</strong>
      ${person.pending ? `<div class="person-actions"><button type="button" class="all" data-person-all="${escapeHtml(person.name)}">✓ Paid all</button><button type="button" data-person-custom="${escapeHtml(person.name)}">Custom</button></div>` : ""}</div>
    </article>`).join("");

  const groups = sorted.filter((item) => item.kind === "group")
    .sort((a, b) => pendingOf(b) - pendingOf(a) || b.createdAt - a.createdAt);
  els.groupEmpty.classList.toggle("hidden", groups.length > 0);
  els.groupList.innerHTML = groups.map((item) => {
    const pending = pendingOf(item);
    const recoverable = Math.max(0, item.amount - item.myShare);
    const percent = recoverable ? Math.min(100, item.recovered / recoverable * 100) : 100;
    return `<article class="group-card">
      <div class="group-top">
        <div><h3>${escapeHtml(item.title)}</h3><p>${prettyDate(item.date)} · ${escapeHtml(item.payment)} · split ${item.people}</p></div>
        <div class="group-pending ${pending ? "" : "done"}"><span>${pending ? "Pending" : "Done"}</span><strong>${money(pending)}</strong></div>
      </div>
      <div class="recovery-bar"><span style="width:${percent}%"></span></div>
      <div class="group-meta">Paid <strong>${money(item.amount)}</strong> · Your share <strong>${money(item.myShare)}</strong><br>Recovered <strong>${money(item.recovered)}</strong> of ${money(recoverable)}</div>
      ${(item.participants || []).length ? `<div class="participant-chips">${item.participants.map((person) => {
        const left = round2(person.share - person.recovered);
        return `<button type="button" class="participant-chip ${left ? "" : "paid"}" data-toggle-person="${item.id}" data-name="${escapeHtml(person.name)}">${left ? `${escapeHtml(person.name)} · ${money(left)}` : `✓ ${escapeHtml(person.name)} paid`}</button>`;
      }).join("")}</div><p class="muted" style="margin:8px 0 0">Tap a name when they pay you back.</p>` : ""}
      ${pending ? `<div class="recovery-actions">
        <button type="button" class="all" data-recover-all="${item.id}">✓ All recovered</button>
        <button type="button" data-recover-add="${item.id}" data-amount="100">+100</button>
        <button type="button" data-recover-add="${item.id}" data-amount="500">+500</button>
        <button type="button" data-recover-custom="${item.id}">Custom</button>
      </div>` : ""}
    </article>`;
  }).join("");
}
function addRecovery(id, amount) {
  const item = state.expenses.find((expense) => expense.id === id);
  if (!item || !(amount > 0)) return;
  const pending = pendingOf(item);
  item.recovered = round2(item.recovered + Math.min(pending, amount));
  saveState(); render();
  toast(pendingOf(item) ? `Recovered ${money(Math.min(pending, amount))} · ${money(pendingOf(item))} pending` : "Fully recovered 🎉");
}

document.querySelectorAll("[data-nav]").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.nav)));
document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.go)));
$("quickGroup").addEventListener("click", () => { resetForm("group"); showPage("add"); els.amount.focus(); });
$("quickPersonal").addEventListener("click", () => { resetForm("personal"); showPage("add"); els.amount.focus(); });
els.kindGroup.addEventListener("click", () => setKind("group"));
els.kindPersonal.addEventListener("click", () => setKind("personal"));
$("peopleMinus").addEventListener("click", () => { people = Math.max(2, people - 1); syncPeople(); });
$("peoplePlus").addEventListener("click", () => { people = Math.min(30, people + 1); syncPeople(); });
els.amount.addEventListener("input", updateSplitPreview);
els.recoveredInput.addEventListener("input", updateSplitPreview);
$("presets").addEventListener("click", (event) => {
  const preset = event.target.dataset.preset;
  if (!preset) return;
  const [title, category] = preset.split("|");
  els.title.value = title; els.category.value = category; els.amount.focus();
});

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Number(els.amount.value);
  const title = els.title.value.trim();
  if (!title || !(amount > 0) || !els.date.value) return;
  const existing = state.expenses.find((item) => item.id === els.expenseId.value);
  const splitCount = currentKind === "group" ? effectivePeople() : 1;
  const share = currentKind === "group" ? round2(amount / splitCount) : amount;
  let alreadyRecovered = currentKind === "group" ? Math.max(0, Number(els.recoveredInput.value) || 0) : 0;
  const participants = currentKind === "group" ? [...selectedPeople].map((name) => {
    const previous = existing?.participants?.find((person) => person.name === name);
    let recovered = previous ? Math.min(share, previous.recovered) : 0;
    if (!existing && alreadyRecovered > 0) {
      recovered = Math.min(share, alreadyRecovered);
      alreadyRecovered = round2(alreadyRecovered - recovered);
    }
    return { name, share, recovered: round2(recovered) };
  }) : [];
  const expense = normalizeExpense({
    id: els.expenseId.value || crypto.randomUUID(), title, amount, date: els.date.value,
    category: els.category.value, payment: els.payment.value, note: els.note.value.trim(),
    createdAt: existing?.createdAt || Date.now(), kind: currentKind, people: splitCount, participants,
    myShare: share,
    recovered: currentKind === "group" ? Number(els.recoveredInput.value) || 0 : 0
  });
  const index = state.expenses.findIndex((item) => item.id === expense.id);
  if (index >= 0) state.expenses[index] = expense; else state.expenses.push(expense);
  saveState(); render(); resetForm(currentKind); showPage(currentKind === "group" ? "recover" : "home");
  toast(index >= 0 ? "Expense updated" : currentKind === "group" ? `Added · ${money(pendingOf(expense))} to recover` : "Expense added");
});
els.cancelEdit.addEventListener("click", () => resetForm(currentKind));
els.list.addEventListener("click", (event) => {
  const editId = event.target.dataset.edit;
  const deleteId = event.target.dataset.delete;
  if (editId) {
    const item = state.expenses.find((expense) => expense.id === editId);
    if (!item) return;
    people = item.people || people;
    selectedPeople = new Set((item.participants || []).map((person) => person.name));
    syncPeople(); renderPeopleChips();
    els.expenseId.value = item.id; els.title.value = item.title; els.amount.value = item.amount;
    els.date.value = item.date; els.category.value = item.category; els.payment.value = item.payment;
    els.note.value = item.note || ""; els.recoveredInput.value = item.recovered || "";
    els.formTitle.textContent = "Edit expense"; els.cancelEdit.classList.remove("hidden");
    setKind(item.kind); showPage("add");
  }
  if (deleteId && window.confirm("Delete this expense?")) {
    state.expenses = state.expenses.filter((item) => item.id !== deleteId);
    saveState(); render(); toast("Expense deleted");
  }
});
els.groupList.addEventListener("click", (event) => {
  const toggleId = event.target.dataset.togglePerson;
  if (toggleId) {
    const item = state.expenses.find((expense) => expense.id === toggleId);
    const person = item?.participants?.find((entry) => entry.name === event.target.dataset.name);
    if (item && person) {
      person.recovered = person.recovered >= person.share ? 0 : person.share;
      item.recovered = round2(item.participants.reduce((sum, entry) => sum + entry.recovered, 0));
      saveState(); render();
      toast(person.recovered ? `${person.name} marked paid ✓` : `${person.name} marked pending`);
    }
    return;
  }
  const allId = event.target.dataset.recoverAll;
  const addId = event.target.dataset.recoverAdd;
  const customId = event.target.dataset.recoverCustom;
  if (allId) {
    const item = state.expenses.find((expense) => expense.id === allId);
    if (item) addRecovery(allId, pendingOf(item));
  } else if (addId) {
    addRecovery(addId, Number(event.target.dataset.amount));
  } else if (customId) {
    const value = window.prompt("How much did you recover?");
    if (value !== null) addRecovery(customId, Number(value));
  }
});
els.peopleChips.addEventListener("click", (event) => {
  const name = event.target.dataset.person;
  if (!name) return;
  if (selectedPeople.has(name)) selectedPeople.delete(name); else selectedPeople.add(name);
  renderPeopleChips(); updateSplitPreview();
});
els.addPerson.addEventListener("click", addNamesFromInput);
els.newPerson.addEventListener("keydown", (event) => {
  if (event.key === "Enter") { event.preventDefault(); addNamesFromInput(); }
});
function recoverFromPerson(name, amount) {
  let remaining = amount;
  [...state.expenses].filter((item) => item.kind === "group")
    .sort((a, b) => a.createdAt - b.createdAt)
    .forEach((item) => {
      const person = (item.participants || []).find((entry) => entry.name === name);
      if (!person || remaining <= 0) return;
      const pending = round2(person.share - person.recovered);
      const paid = Math.min(pending, remaining);
      person.recovered = round2(person.recovered + paid);
      remaining = round2(remaining - paid);
      item.recovered = round2(item.participants.reduce((sum, entry) => sum + entry.recovered, 0));
    });
  saveState(); render();
  toast(`${name} updated`);
}
els.peopleList.addEventListener("click", (event) => {
  const allName = event.target.dataset.personAll;
  const customName = event.target.dataset.personCustom;
  if (allName) recoverFromPerson(allName, Number.MAX_SAFE_INTEGER);
  if (customName) {
    const value = window.prompt(`How much did ${customName} pay you back?`);
    if (value !== null && Number(value) > 0) recoverFromPerson(customName, Number(value));
  }
});
els.budgetForm.addEventListener("submit", (event) => {
  event.preventDefault();
  state.budget = Math.max(0, Number(els.budgetInput.value) || 0);
  saveState(); render(); toast(state.budget ? "Budget saved" : "Budget cleared");
});
els.currency.addEventListener("change", () => { state.currency = els.currency.value; saveState(); render(); });
els.search.addEventListener("input", render);
els.filterCategory.addEventListener("change", render);
els.filterPayment.addEventListener("change", render);
document.querySelectorAll("[data-payment-filter]").forEach((el) => el.addEventListener("click", () => {
  els.filterPayment.value = el.dataset.paymentFilter; render(); showPage("activity");
}));
els.exportCsv.addEventListener("click", () => {
  if (!state.expenses.length) { toast("Add an expense first"); return; }
  const rows = [["Date", "Title", "Type", "Category", "Payment", "Amount", "MyShare", "People", "Recovered", "Pending", "Currency", "Note"],
    ...[...state.expenses].sort((a, b) => a.date.localeCompare(b.date)).map((item) =>
      [item.date, item.title, item.kind, item.category, item.payment, item.amount, myShareOf(item), item.kind === "group" ? item.people : "", item.recovered || 0, pendingOf(item), state.currency, item.note || ""])];
  const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = "trip-expenses.csv"; link.click(); URL.revokeObjectURL(link.href);
  toast("CSV exported");
});
function parseCsv(text) {
  const rows = []; let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i], next = text[i + 1];
    if (quoted && char === '"' && next === '"') { cell += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (!quoted && char === ",") { row.push(cell); cell = ""; }
    else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && next === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else cell += char;
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}
els.importCsv.addEventListener("click", () => els.importFile.click());
els.importFile.addEventListener("change", async () => {
  const file = els.importFile.files[0]; els.importFile.value = "";
  if (!file) return;
  try {
    const rows = parseCsv(await file.text());
    const header = rows.shift()?.map((value) => value.trim().toLowerCase()) || [];
    const col = (name) => header.indexOf(name);
    const existing = new Set(state.expenses.map((item) => `${item.date}|${item.title}|${item.amount}`));
    let added = 0;
    rows.forEach((row) => {
      const kind = row[col("type")]?.trim() === "group" ? "group" : "personal";
      const expense = normalizeExpense({
        id: crypto.randomUUID(), date: row[col("date")]?.trim(), title: row[col("title")]?.trim(),
        kind, category: row[col("category")]?.trim() || "Other", payment: row[col("payment")]?.trim() || "Other",
        amount: Number(row[col("amount")]), myShare: Number(row[col("myshare")]) || undefined,
        people: Number(row[col("people")]) || 2, recovered: Number(row[col("recovered")]) || 0,
        note: row[col("note")]?.trim() || "", createdAt: Date.now() + added
      });
      const key = `${expense.date}|${expense.title}|${expense.amount}`;
      if (expense.date && expense.title && expense.amount > 0 && !existing.has(key)) {
        state.expenses.push(expense); existing.add(key); added++;
      }
    });
    saveState(); render();
    toast(added ? `Imported ${added} expense${added === 1 ? "" : "s"}` : "No new expenses found in that CSV");
  } catch (_) { toast("Could not read that CSV file"); }
});

resetForm("group");
syncPeople();
renderPeopleChips();
render();
loadFromIndexedDb();
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => {}));
}
