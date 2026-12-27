const TRANSACTIONS_STORAGE_KEY = "transaction";
const BUDGET_STORAGE_KEY = "monthlyBudget";
const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
});

function loadTransactions() {
    const savedTransactions = localStorage.getItem(TRANSACTIONS_STORAGE_KEY);

    if (!savedTransactions) {
        return [];
    }

    try {
        const parsedTransactions = JSON.parse(savedTransactions);
        if (Array.isArray(parsedTransactions)) {
            const validTransactions = parsedTransactions.filter(transaction =>
                transaction
                && typeof transaction.title === "string"
                && typeof transaction.category === "string"
                && (transaction.type === "Income" || transaction.type === "Expense")
                && Number.isFinite(Number(transaction.amount))
                && Number(transaction.amount) > 0
                && typeof transaction.date === "string"
                && /^\d{4}-\d{2}-\d{2}$/.test(transaction.date)
            );

            if (validTransactions.length !== parsedTransactions.length) {
                console.error("Some saved transactions were invalid and were not loaded.");
            }
            return validTransactions;
        }
        console.error("Saved transactions must be an array.");
    } catch (error) {
        console.error("Could not parse saved transactions.", error);
    }

    return [];
}

let transactions = loadTransactions();
const savedBudget = Number(localStorage.getItem(BUDGET_STORAGE_KEY));
let monthlyBudget = Number.isFinite(savedBudget) && savedBudget > 0 ? savedBudget : 0;

function formatCurrency(amount) {
    return currencyFormatter.format(amount);
}

function formatMonth(month) {
    const [year, monthNumber] = month.split("-").map(Number);
    return new Intl.DateTimeFormat("en-IN", {
        month: "long",
        year: "numeric"
    }).format(new Date(year, monthNumber - 1, 1));
}

function getCurrentMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function getSelectedMonthTransactions() {
    const selectedMonth = document.querySelector("#filterMonth").value;
    if (selectedMonth === "all") {
        return transactions;
    }

    return transactions.filter(transaction => transaction.date.startsWith(selectedMonth));
}

function getFilteredTransactions() {
    const type = document.querySelector("#filterType").value;
    const category = document.querySelector("#filterCategory").value;
    const month = document.querySelector("#filterMonth").value;
    const search = document.querySelector("#searchTransactions").value.trim().toLowerCase();
    const sort = document.querySelector("#sortTransactions").value;

    const filteredTransactions = transactions.filter(transaction => {
        const matchesType = type === "all" || transaction.type.toLowerCase() === type;
        const matchesCategory = category === "all" || transaction.category.toLowerCase() === category;
        const matchesMonth = month === "all" || transaction.date.startsWith(month);
        const matchesSearch = !search
            || transaction.title.toLowerCase().includes(search)
            || transaction.category.toLowerCase().includes(search);

        return matchesType && matchesCategory && matchesMonth && matchesSearch;
    });

    return filteredTransactions.sort((first, second) => {
        const dateOrder = first.date.localeCompare(second.date);
        if (dateOrder !== 0) {
            return sort === "oldest" ? dateOrder : -dateOrder;
        }
        const insertionOrder = transactions.indexOf(first) - transactions.indexOf(second);
        return sort === "oldest" ? insertionOrder : -insertionOrder;
    });
}

function updateMonthOptions() {
    const monthFilter = document.querySelector("#filterMonth");
    const selectedMonth = monthFilter.dataset.initialized ? monthFilter.value : getCurrentMonth();
    const months = new Set([getCurrentMonth()]);

    transactions.forEach(transaction => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(transaction.date)) {
            months.add(transaction.date.slice(0, 7));
        }
    });

    monthFilter.replaceChildren(new Option("All months", "all"));
    [...months].sort().reverse().forEach(month => {
        monthFilter.add(new Option(formatMonth(month), month));
    });

    monthFilter.value = selectedMonth === "all" || months.has(selectedMonth)
        ? selectedMonth
        : getCurrentMonth();
    monthFilter.dataset.initialized = "true";
    document.querySelector("#currentMonthLabel").textContent =
        monthFilter.value === "all" ? "All months" : formatMonth(monthFilter.value);
}

function setBudget() {
    const budget = Number(document.querySelector("#budget").value);

    if (!Number.isFinite(budget) || budget <= 0) {
        alert("Please enter a budget greater than zero.");
        return;
    }

    monthlyBudget = budget;
    localStorage.setItem(BUDGET_STORAGE_KEY, String(monthlyBudget));
    updateBudgetDisplay();
}

function updateBudgetDisplay() {
    const selectedMonth = document.querySelector("#filterMonth").value;
    const budgetMonth = selectedMonth === "all" ? getCurrentMonth() : selectedMonth;
    const expenses = transactions
        .filter(transaction => transaction.date.startsWith(budgetMonth))
        .filter(transaction => transaction.type === "Expense")
        .reduce((total, transaction) => total + Number(transaction.amount), 0);
    const percentage = monthlyBudget > 0 ? (expenses / monthlyBudget) * 100 : 0;
    const progress = document.querySelector(".Bprogress progress");

    document.querySelector("#budget").value = monthlyBudget || "";
    document.querySelector(".calculation p:first-child").textContent =
        `${formatCurrency(expenses)} of ${formatCurrency(monthlyBudget)} spent`;
    document.querySelector(".calculation p:last-child").textContent =
        `${percentage.toFixed(1)}% used`;
    progress.value = Math.min(percentage, 100);
    progress.setAttribute("aria-label", `Monthly budget: ${percentage.toFixed(1)}% used`);
    document.querySelector(".budgetText").textContent = monthlyBudget <= 0
        ? "Set a budget to track spending"
        : monthlyBudget >= expenses
            ? `${formatCurrency(monthlyBudget - expenses)} left to spend`
            : `${formatCurrency(expenses - monthlyBudget)} over budget`;
}

function addTransaction() {
    const titleInput = document.querySelector("#title");
    const amountInput = document.querySelector("#amount");
    const title = titleInput.value.trim();
    const amount = Number(amountInput.value);
    const type = document.querySelector("#type").value;
    const category = document.querySelector("#category").value;
    const date = document.querySelector("#date").value;

    if (!title || !Number.isFinite(amount) || amount <= 0 || !date) {
        alert("Enter a title, an amount greater than zero, and a date.");
        return;
    }

    transactions.push({ title, amount, type, category, date });
    localStorage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(transactions));

    updateMonthOptions();
    document.querySelector("#filterMonth").value = date.slice(0, 7);
    document.querySelector("#currentMonthLabel").textContent = formatMonth(date.slice(0, 7));
    refreshDashboard();
    titleInput.value = "";
    amountInput.value = "";
    document.querySelector("#type").value = "Expense";
    document.querySelector("#category").value = "FOOD";
    document.querySelector("#date").value = "";
}

function displayTransaction() {
    const tbody = document.querySelector("#transactionBody");
    const filteredTransactions = getFilteredTransactions();
    tbody.replaceChildren();

    filteredTransactions.forEach(transaction => {
        const row = document.createElement("tr");
        const titleCell = document.createElement("th");
        titleCell.scope = "row";
        titleCell.textContent = transaction.title;

        const categoryCell = document.createElement("td");
        categoryCell.textContent = transaction.category;

        const dateCell = document.createElement("td");
        const date = document.createElement("time");
        date.dateTime = transaction.date;
        date.textContent = transaction.date;
        dateCell.append(date);

        const typeCell = document.createElement("td");
        const typeTag = document.createElement("span");
        typeTag.className = transaction.type === "Income" ? "incomeTag" : "expenseTag";
        typeTag.textContent = transaction.type;
        typeCell.append(typeTag);

        const amountCell = document.createElement("td");
        amountCell.textContent =
            `${transaction.type === "Income" ? "+" : "−"}${formatCurrency(Number(transaction.amount))}`;

        row.append(titleCell, categoryCell, dateCell, typeCell, amountCell);
        tbody.append(row);
    });

    const count = filteredTransactions.length;
    document.querySelector("#transactionCount").textContent =
        `${count} transaction${count === 1 ? "" : "s"}`;
}

function calculateIncome() {
    const totalIncome = transactions
        .filter(transaction => transaction.type === "Income")
        .reduce((total, transaction) => total + Number(transaction.amount), 0);

    document.querySelector("#totalIncome").textContent = formatCurrency(totalIncome);
}

function calculateExpense() {
    const totalExpense = transactions
        .filter(transaction => transaction.type === "Expense")
        .reduce((total, transaction) => total + Number(transaction.amount), 0);

    document.querySelector("#totalExpense").textContent = formatCurrency(totalExpense);
    return totalExpense;
}

function totalBalance() {
    const balance = transactions.reduce((total, transaction) => {
        const amount = Number(transaction.amount);
        return total + (transaction.type === "Income" ? amount : -amount);
    }, 0);

    document.querySelector("#balance").textContent = formatCurrency(balance);
}

function categoryBreakdown() {
    const expenses = getSelectedMonthTransactions()
        .filter(transaction => transaction.type === "Expense");
    const totalExpense = expenses.reduce((total, transaction) => total + Number(transaction.amount), 0);
    const totalsByCategory = new Map();

    expenses.forEach(transaction => {
        totalsByCategory.set(
            transaction.category,
            (totalsByCategory.get(transaction.category) || 0) + Number(transaction.amount)
        );
    });

    const categoryList = document.querySelector(".categoryList");
    categoryList.replaceChildren();

    totalsByCategory.forEach((amount, category) => {
        const percentage = totalExpense > 0 ? (amount / totalExpense) * 100 : 0;
        const item = document.createElement("div");
        item.className = "categoryItem";
        const summary = document.createElement("div");
        summary.className = "categorySummary";
        const label = document.createElement("span");
        label.textContent = category;
        const total = document.createElement("span");
        total.textContent = `${formatCurrency(amount)} · ${percentage.toFixed(1)}%`;
        const progress = document.createElement("progress");
        progress.value = percentage;
        progress.max = 100;
        progress.setAttribute("aria-label", `${category}: ${percentage.toFixed(1)}% of expenses`);
        summary.append(label, total);
        item.append(summary, progress);
        categoryList.append(item);
    });
}

function refreshDashboard() {
    displayTransaction();
    calculateIncome();
    calculateExpense();
    totalBalance();
    categoryBreakdown();
    updateBudgetDisplay();
}

function clearTransactions() {
    if (!confirm("Delete all saved transactions? This cannot be undone.")) {
        return;
    }

    transactions = [];
    localStorage.removeItem(TRANSACTIONS_STORAGE_KEY);
    updateMonthOptions();
    refreshDashboard();
}

function exportTransactions() {
    const csvValue = value => {
        const text = String(value);
        const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
        return `"${safeText.replace(/"/g, '""')}"`;
    };
    const rows = [
        ["Title", "Amount", "Type", "Category", "Date"],
        ...getFilteredTransactions().map(transaction => [
            transaction.title,
            transaction.amount,
            transaction.type,
            transaction.category,
            transaction.date
        ])
    ];
    const csv = rows.map(row => row.map(csvValue).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = "transactions.csv";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

window.addEventListener("DOMContentLoaded", () => {
    updateMonthOptions();
    refreshDashboard();
});

["#filterType", "#filterCategory", "#filterMonth", "#sortTransactions"].forEach(selector => {
    document.querySelector(selector).addEventListener("change", () => {
        displayTransaction();
        if (selector === "#filterMonth") {
            document.querySelector("#currentMonthLabel").textContent =
                document.querySelector("#filterMonth").value === "all"
                    ? "All months"
                    : formatMonth(document.querySelector("#filterMonth").value);
            categoryBreakdown();
            updateBudgetDisplay();
        }
    });
});

document.querySelector("#searchTransactions").addEventListener("input", displayTransaction);
