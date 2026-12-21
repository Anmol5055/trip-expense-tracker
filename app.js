const STORAGE_KEY = "trip-expense-tracker-v1";
const icons = { Food: "🍽️", Transport: "🚕", Stay: "🏨", Activities: "🎟️", Shopping: "🛍️", Health: "💊", Other: "🧾" };

let state = loadState();
const $ = (id) => document.getElementById(id);
const els = {
  currency: $("currency"), totalSpent: $("totalSpent"), todaySpent: $("todaySpent"), budgetLeft: $("budgetLeft"),
  budgetHint: $("budgetHint"), expenseCount: $("expenseCount"), budgetForm: $("budgetForm"), budgetInput: $("budgetInput"),
  budgetProgress: $("budgetProgress"), budgetProgressText: $("budgetProgressText"), form: $("expenseForm"),
  formTitle: $("formTitle"), expenseId: $("expenseId"), title: $("title"), amount: $("amount"), date: $("date"),
  category: $("category"), payment: $("payment"), note: $("note"), submitButton: $("submitButton"),
  cancelEdit: $("cancelEdit"), breakdown: $("categoryBreakdown"), list: $("expenseList"), empty: $("emptyState"),
  search: $("search"), filterCategory: $("filterCategory"), exportCsv: $("exportCsv"),
  importCsv: $("importCsv"), importFile: $("importFile"), toast: $("toast")
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.expenses)) return { currency: "INR", budget: 0, ...saved };
  } catch (_) {}
  return { currency: "INR", budget: 0, expenses: [] };
}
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
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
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
      state = { currency: "INR", budget: 0, ...saved };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      render();
    } else if (state.expenses.length || state.budget) {
      saveToIndexedDb();
    }
    applyRestoreExpenses();
    render();
  } catch (_) {}
}
function saveState() {
  state.updatedAt = Date.now();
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
      state.expenses.push({
        id: crypto.randomUUID(), title: item.title, amount: item.amount,
        date: "2026-12-21", category: item.category, payment: "Other",
        note: "Restored from screenshot", createdAt: Date.now() + index
      });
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
  els.toast.textContent = message;
  els.toast.classList.add("show");
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => els.toast.classList.remove("show"), 2200);
}
function resetForm() {
  els.form.reset();
  els.expenseId.value = "";
  els.date.value = todayKey();
  els.formTitle.textContent = "Add expense";
  els.submitButton.textContent = "＋ Add expense";
  els.cancelEdit.classList.add("hidden");
  els.title.focus({ preventScroll: true });
}
function render() {
  const total = state.expenses.reduce((sum, item) => sum + item.amount, 0);
  const today = state.expenses.filter((item) => item.date === todayKey()).reduce((sum, item) => sum + item.amount, 0);
  els.currency.value = state.currency;
  els.totalSpent.textContent = money(total);
  els.todaySpent.textContent = money(today);
  els.expenseCount.textContent = state.expenses.length ? `${state.expenses.length} expense${state.expenses.length === 1 ? "" : "s"} recorded` : "No expenses yet";
  els.budgetInput.value = state.budget || "";

  if (state.budget > 0) {
    const left = state.budget - total;
    const percent = Math.min(100, (total / state.budget) * 100);
    els.budgetLeft.textContent = money(left);
    els.budgetHint.textContent = left >= 0 ? "Still available" : "Over budget";
    els.budgetProgress.style.width = `${percent}%`;
    els.budgetProgressText.textContent = `${money(total)} of ${money(state.budget)} used (${percent.toFixed(0)}%).`;
  } else {
    els.budgetLeft.textContent = "Set a budget";
    els.budgetHint.textContent = "Optional, but useful";
    els.budgetProgress.style.width = "0%";
    els.budgetProgressText.textContent = "Add a budget to track what is left.";
  }

  const byCategory = {};
  state.expenses.forEach((item) => { byCategory[item.category] = (byCategory[item.category] || 0) + item.amount; });
  const categories = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  els.breakdown.innerHTML = categories.length ? categories.map(([category, amount]) => `
    <div class="breakdown-row">
      <div class="breakdown-label"><span>${icons[category] || icons.Other} ${escapeHtml(category)}</span><span>${money(amount)} · ${total ? Math.round(amount / total * 100) : 0}%</span></div>
      <div class="bar"><span style="width:${total ? amount / total * 100 : 0}%"></span></div>
    </div>`).join("") : `<p class="subtitle">Your category breakdown will appear after your first expense.</p>`;

  const query = els.search.value.trim().toLowerCase();
  const filter = els.filterCategory.value;
  const visible = [...state.expenses]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .filter((item) => filter === "All" || item.category === filter)
    .filter((item) => !query || `${item.title} ${item.category} ${item.payment} ${item.note}`.toLowerCase().includes(query));

  els.empty.classList.toggle("hidden", visible.length > 0);
  els.list.innerHTML = visible.map((item) => `
    <article class="expense">
      <div class="expense-icon" aria-hidden="true">${icons[item.category] || icons.Other}</div>
      <div class="expense-main">
        <strong>${escapeHtml(item.title)}</strong>
        <span>${escapeHtml(item.category)} · ${prettyDate(item.date)} · ${escapeHtml(item.payment)}${item.note ? ` · ${escapeHtml(item.note)}` : ""}</span>
      </div>
      <div class="expense-side">
        <span class="expense-amount">${money(item.amount)}</span>
        <div class="expense-actions">
          <button class="secondary small" type="button" data-edit="${item.id}">Edit</button>
          <button class="danger" type="button" data-delete="${item.id}">Delete</button>
        </div>
      </div>
    </article>`).join("");
}

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const expense = {
    id: els.expenseId.value || crypto.randomUUID(),
    title: els.title.value.trim(),
    amount: Number(els.amount.value),
    date: els.date.value,
    category: els.category.value,
    payment: els.payment.value,
    note: els.note.value.trim(),
    createdAt: Date.now()
  };
  if (!expense.title || !(expense.amount > 0) || !expense.date) return;
  const index = state.expenses.findIndex((item) => item.id === expense.id);
  if (index >= 0) {
    expense.createdAt = state.expenses[index].createdAt;
    state.expenses[index] = expense;
    toast("Expense updated");
  } else {
    state.expenses.push(expense);
    toast("Expense added");
  }
  saveState();
  render();
  resetForm();
});
els.cancelEdit.addEventListener("click", resetForm);
els.list.addEventListener("click", (event) => {
  const editId = event.target.dataset.edit;
  const deleteId = event.target.dataset.delete;
  if (editId) {
    const item = state.expenses.find((expense) => expense.id === editId);
    if (!item) return;
    els.expenseId.value = item.id;
    els.title.value = item.title;
    els.amount.value = item.amount;
    els.date.value = item.date;
    els.category.value = item.category;
    els.payment.value = item.payment;
    els.note.value = item.note || "";
    els.formTitle.textContent = "Edit expense";
    els.submitButton.textContent = "Save changes";
    els.cancelEdit.classList.remove("hidden");
    els.title.focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (deleteId && window.confirm("Delete this expense?")) {
    state.expenses = state.expenses.filter((item) => item.id !== deleteId);
    saveState();
    render();
    toast("Expense deleted");
  }
});
els.budgetForm.addEventListener("submit", (event) => {
  event.preventDefault();
  state.budget = Math.max(0, Number(els.budgetInput.value) || 0);
  saveState();
  render();
  toast(state.budget ? "Budget saved" : "Budget cleared");
});
els.currency.addEventListener("change", () => { state.currency = els.currency.value; saveState(); render(); });
els.search.addEventListener("input", render);
els.filterCategory.addEventListener("change", render);
els.exportCsv.addEventListener("click", () => {
  if (!state.expenses.length) { toast("Add an expense first"); return; }
  const rows = [["Date", "Title", "Category", "Payment", "Amount", "Currency", "Note"],
    ...[...state.expenses].sort((a, b) => a.date.localeCompare(b.date)).map((item) =>
      [item.date, item.title, item.category, item.payment, item.amount, state.currency, item.note || ""])];
  const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = "trip-expenses.csv";
  link.click();
  URL.revokeObjectURL(link.href);
  toast("CSV exported");
});

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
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
  const file = els.importFile.files[0];
  els.importFile.value = "";
  if (!file) return;
  try {
    const rows = parseCsv(await file.text());
    const header = rows.shift()?.map((value) => value.trim().toLowerCase()) || [];
    const col = (name) => header.indexOf(name);
    const existing = new Set(state.expenses.map((item) => `${item.date}|${item.title}|${item.amount}`));
    let added = 0;
    rows.forEach((row) => {
      const expense = {
        id: crypto.randomUUID(),
        date: row[col("date")]?.trim(),
        title: row[col("title")]?.trim(),
        category: row[col("category")]?.trim() || "Other",
        payment: row[col("payment")]?.trim() || "Other",
        amount: Number(row[col("amount")]),
        note: row[col("note")]?.trim() || "",
        createdAt: Date.now() + added
      };
      const key = `${expense.date}|${expense.title}|${expense.amount}`;
      if (expense.date && expense.title && expense.amount > 0 && !existing.has(key)) {
        if (!icons[expense.category]) expense.category = "Other";
        state.expenses.push(expense);
        existing.add(key);
        added++;
      }
    });
    saveState();
    render();
    toast(added ? `Imported ${added} expense${added === 1 ? "" : "s"}` : "No new expenses found in that CSV");
  } catch (_) {
    toast("Could not read that CSV file");
  }
});

resetForm();
render();
loadFromIndexedDb();

if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}
