const STORAGE_KEY = "trip-expense-tracker-v1";
const icons = { Food: "🍽️", Transport: "🚕", Stay: "🏨", Activities: "🎟️", Shopping: "🛍️", Health: "💊", Other: "🧾" };

const state = loadState();
const $ = (id) => document.getElementById(id);
const els = {
  currency: $("currency"), totalSpent: $("totalSpent"), todaySpent: $("todaySpent"), budgetLeft: $("budgetLeft"),
  budgetHint: $("budgetHint"), expenseCount: $("expenseCount"), budgetForm: $("budgetForm"), budgetInput: $("budgetInput"),
  budgetProgress: $("budgetProgress"), budgetProgressText: $("budgetProgressText"), form: $("expenseForm"),
  formTitle: $("formTitle"), expenseId: $("expenseId"), title: $("title"), amount: $("amount"), date: $("date"),
  category: $("category"), payment: $("payment"), note: $("note"), submitButton: $("submitButton"),
  cancelEdit: $("cancelEdit"), breakdown: $("categoryBreakdown"), list: $("expenseList"), empty: $("emptyState"),
  search: $("search"), filterCategory: $("filterCategory"), exportCsv: $("exportCsv"), toast: $("toast")
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.expenses)) return { currency: "INR", budget: 0, ...saved };
  } catch (_) {}
  return { currency: "INR", budget: 0, expenses: [] };
}
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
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

resetForm();
render();
