// ===================================================================
// SiteLedger — offline-first material & site log
// Storage: localStorage today (works standalone, no backend needed).
// A `DataStore` abstraction is used everywhere so that swapping in
// Firebase Firestore later (for real multi-phone sync) only means
// replacing the functions in this one object — see README.md.
// ===================================================================

const SITE_LABELS = { road: "Road & Bridge", crusher: "Stone Crusher", rmc: "RMC Plant", hotmix: "Hot Mix Plant" };
const STORAGE_KEY = "siteledger_entries_v1";
const WORKER_KEY = "siteledger_worker_name";

// ---------------- Data layer ----------------
const DataStore = {
  getAll() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    } catch (e) { return []; }
  },
  save(entry) {
    const all = this.getAll();
    entry.id = "e_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
    entry.createdAt = Date.now();
    entry.synced = false; // flips true once a real backend is wired in
    all.unshift(entry);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    return entry;
  },
  clearAll() {
    localStorage.setItem(STORAGE_KEY, "[]");
  },
  sizeKB() {
    const raw = localStorage.getItem(STORAGE_KEY) || "";
    return (new Blob([raw]).size / 1024).toFixed(1);
  }
};

// ---------------- State ----------------
let currentSite = "all";       // dashboard filter
let currentRange = "week";     // week | month | all
let currentEntryType = "material";
let currentHistoryFilter = "all";
let toggleState = { transaction: "buy", payment: "paid" };

// ---------------- Utilities ----------------
function fmtMoney(n) {
  const v = Math.round(n || 0);
  return "₹" + v.toLocaleString("en-IN");
}
function todayStr() {
  return new Date().toISOString().slice(0, 10);
}
function startOfWeek(d) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(date.setDate(diff));
  monday.setHours(0,0,0,0);
  return monday;
}
function inRange(entryDateStr, range) {
  const entryDate = new Date(entryDateStr);
  const now = new Date();
  if (range === "all") return true;
  if (range === "week") {
    const wStart = startOfWeek(now);
    return entryDate >= wStart;
  }
  if (range === "month") {
    return entryDate.getMonth() === now.getMonth() && entryDate.getFullYear() === now.getFullYear();
  }
  return true;
}
function showToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2200);
}

// ---------------- Navigation ----------------
document.querySelectorAll("nav.tabbar button").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("nav.tabbar button").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
    document.getElementById("view-" + btn.dataset.view).classList.add("active");
    if (btn.dataset.view === "dashboard") renderDashboard();
    if (btn.dataset.view === "history") renderHistory();
    if (btn.dataset.view === "sync") renderSyncView();
    if (btn.dataset.view === "entry") {
      document.getElementById("f_date").value = todayStr();
    }
  });
});

// ---------------- Site strip (dashboard filter) ----------------
document.querySelectorAll(".site-chip").forEach(chip => {
  chip.addEventListener("click", () => {
    const already = chip.classList.contains("active");
    document.querySelectorAll(".site-chip").forEach(c => c.classList.remove("active"));
    if (!already) {
      chip.classList.add("active");
      currentSite = chip.dataset.site;
    } else {
      currentSite = "all";
    }
    renderDashboard();
  });
});

// ---------------- Range toggle ----------------
document.querySelectorAll(".range-toggle button").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".range-toggle button").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentRange = btn.dataset.range;
    renderDashboard();
  });
});

// ---------------- Entry type tabs ----------------
document.querySelectorAll(".type-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".type-tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    currentEntryType = tab.dataset.type;
    document.querySelectorAll(".type-fields").forEach(g => {
      g.style.display = g.dataset.group === currentEntryType ? "block" : "none";
    });
  });
});

// ---------------- Toggle buttons (buy/sell, paid/pending) ----------------
document.querySelectorAll(".toggle-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const group = btn.classList.contains("buy") || btn.classList.contains("sell") ? "transaction" : "payment";
    const parent = btn.parentElement;
    parent.querySelectorAll(".toggle-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    toggleState[group] = btn.dataset.val;
  });
});

// ---------------- Worker name persistence ----------------
const workerInput = document.getElementById("workerNameInput");
const savedWorker = localStorage.getItem(WORKER_KEY);
if (savedWorker) {
  workerInput.value = savedWorker;
  document.getElementById("workerLabel").textContent = savedWorker;
}
workerInput.addEventListener("change", () => {
  localStorage.setItem(WORKER_KEY, workerInput.value);
  document.getElementById("workerLabel").textContent = workerInput.value || "Not signed in";
});

// ---------------- Form submit ----------------
document.getElementById("entryForm").addEventListener("submit", (e) => {
  e.preventDefault();

  const base = {
    type: currentEntryType,
    site: document.getElementById("f_site").value,
    date: document.getElementById("f_date").value || todayStr(),
    worker: workerInput.value || "Unnamed",
    remarks: document.getElementById("f_remarks").value
  };

  let entry;
  if (currentEntryType === "material") {
    const qty = parseFloat(document.getElementById("f_qty").value) || 0;
    const rate = parseFloat(document.getElementById("f_rate").value) || 0;
    entry = {
      ...base,
      transactionType: toggleState.transaction,
      material: document.getElementById("f_material").value,
      qty, unit: document.getElementById("f_unit").value, rate,
      amount: qty * rate,
      party: document.getElementById("f_party").value,
      vehicle: document.getElementById("f_vehicle").value,
      paymentStatus: toggleState.payment
    };
  } else if (currentEntryType === "fuel") {
    entry = {
      ...base,
      vehicle: document.getElementById("f_fuelVehicle").value,
      litres: parseFloat(document.getElementById("f_litres").value) || 0,
      amount: parseFloat(document.getElementById("f_fuelCost").value) || 0
    };
  } else if (currentEntryType === "labor") {
    const count = parseFloat(document.getElementById("f_workerCount").value) || 0;
    const wage = parseFloat(document.getElementById("f_wage").value) || 0;
    entry = { ...base, workerCount: count, wage, amount: count * wage };
  } else if (currentEntryType === "downtime") {
    entry = {
      ...base,
      machine: document.getElementById("f_machine").value,
      downtimeHours: parseFloat(document.getElementById("f_downtimeHours").value) || 0,
      reason: document.getElementById("f_downtimeReason").value
    };
  }

  DataStore.save(entry);
  showToast("Entry saved — will sync when backend is connected");
  e.target.reset();
  document.getElementById("f_date").value = todayStr();
  document.getElementById("f_site").selectedIndex = document.getElementById("f_site").selectedIndex; // keep site
  updateSyncPill();
});

// ---------------- Dashboard rendering ----------------
function renderDashboard() {
  const all = DataStore.getAll().filter(e => inRange(e.date, currentRange))
    .filter(e => currentSite === "all" || e.site === currentSite);

  document.getElementById("dashSiteLabel").textContent =
    (currentSite === "all" ? "All Sites" : SITE_LABELS[currentSite]) + " — Net Material Value";

  const materials = all.filter(e => e.type === "material");
  const bought = materials.filter(e => e.transactionType === "buy").reduce((s, e) => s + e.amount, 0);
  const sold = materials.filter(e => e.transactionType === "sell").reduce((s, e) => s + e.amount, 0);
  const pending = materials.filter(e => e.paymentStatus === "pending").reduce((s, e) => s + e.amount, 0);
  const fuel = all.filter(e => e.type === "fuel").reduce((s, e) => s + e.amount, 0);
  const laborDays = all.filter(e => e.type === "labor").reduce((s, e) => s + (e.workerCount || 0), 0);
  const downtimeHrs = all.filter(e => e.type === "downtime").reduce((s, e) => s + (e.downtimeHours || 0), 0);

  const net = sold - bought;
  document.getElementById("dashNet").textContent = (net < 0 ? "-" : "") + fmtMoney(Math.abs(net));
  document.getElementById("statBought").textContent = fmtMoney(bought);
  document.getElementById("statSold").textContent = fmtMoney(sold);
  document.getElementById("statPending").textContent = fmtMoney(pending);
  document.getElementById("statFuel").textContent = fmtMoney(fuel);
  document.getElementById("statLabor").textContent = laborDays;
  document.getElementById("statDowntime").textContent = downtimeHrs.toFixed(1) + "h";

  // By-site bars (always across all sites, regardless of chip filter, for comparison)
  const allInRange = DataStore.getAll().filter(e => inRange(e.date, currentRange));
  const bySite = {};
  Object.keys(SITE_LABELS).forEach(s => bySite[s] = 0);
  allInRange.filter(e => e.type === "material").forEach(e => {
    bySite[e.site] += (e.transactionType === "sell" ? e.amount : -e.amount);
  });
  const maxAbs = Math.max(1, ...Object.values(bySite).map(v => Math.abs(v)));
  const siteColors = { road: "var(--ochre)", crusher: "var(--concrete)", rmc: "#5C7A8A", hotmix: "var(--safety)" };
  const barsHtml = Object.keys(SITE_LABELS).map(s => {
    const val = bySite[s];
    const pct = Math.min(100, (Math.abs(val) / maxAbs) * 100);
    return `<div class="bar-row">
      <div class="bar-label">${SITE_LABELS[s]}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%; background:${siteColors[s]};"></div></div>
      <div class="bar-val">${val < 0 ? "-" : ""}${fmtMoney(Math.abs(val))}</div>
    </div>`;
  }).join("");
  document.getElementById("siteBars").innerHTML = barsHtml || `<div class="empty-state"><p>No entries yet in this range.</p></div>`;

  // Recent entries
  const recent = all.slice(0, 5);
  document.getElementById("dashRecent").innerHTML = recent.length
    ? recent.map(renderEntryCard).join("")
    : `<div class="empty-state"><div class="glyph">▦</div><p>No entries logged yet.<br/>Tap "New Entry" to add the first one.</p></div>`;
}

// ---------------- History rendering ----------------
document.querySelectorAll(".filter-chip").forEach(chip => {
  chip.addEventListener("click", () => {
    document.querySelectorAll(".filter-chip").forEach(c => c.classList.remove("active"));
    chip.classList.add("active");
    currentHistoryFilter = chip.dataset.filter;
    renderHistory();
  });
});

function renderHistory() {
  let all = DataStore.getAll();
  if (currentHistoryFilter !== "all") all = all.filter(e => e.type === currentHistoryFilter);
  document.getElementById("historyList").innerHTML = all.length
    ? all.map(renderEntryCard).join("")
    : `<div class="empty-state"><div class="glyph">▦</div><p>Nothing logged in this category yet.</p></div>`;
}

function renderEntryCard(e) {
  const siteTag = `<span class="tag site-${e.site}">${SITE_LABELS[e.site]}</span>`;
  let mainLine = "", subLine = "", amountHtml = "";

  if (e.type === "material") {
    mainLine = `${e.material || "Material"} — ${e.qty} ${e.unit}`;
    subLine = `${e.party || "—"}${e.vehicle ? " · " + e.vehicle : ""}`;
    amountHtml = `<div class="amount ${e.transactionType}">
      <span class="status-dot ${e.paymentStatus}"></span>${e.transactionType === "buy" ? "Bought" : "Sold"} ${fmtMoney(e.amount)}
    </div>`;
  } else if (e.type === "fuel") {
    mainLine = `Fuel — ${e.vehicle || "Vehicle"}`;
    subLine = `${e.litres} L`;
    amountHtml = `<div class="amount buy">${fmtMoney(e.amount)}</div>`;
  } else if (e.type === "labor") {
    mainLine = `Labor Attendance`;
    subLine = `${e.workerCount} workers @ ₹${e.wage}/head`;
    amountHtml = `<div class="amount buy">${fmtMoney(e.amount)}</div>`;
  } else if (e.type === "downtime") {
    mainLine = `${e.machine || "Machine"} — Downtime`;
    subLine = e.reason || "—";
    amountHtml = `<div class="amount sell">${e.downtimeHours}h down</div>`;
  }

  return `<div class="log-entry">
    <div class="top">${siteTag}<span class="date">${e.date} · ${e.worker || ""}</span></div>
    <div class="main-line">${mainLine}</div>
    <div class="sub-line">${subLine}</div>
    ${amountHtml}
    ${e.remarks ? `<div class="sub-line" style="margin-top:6px; font-style:italic;">"${e.remarks}"</div>` : ""}
  </div>`;
}

// ---------------- Sync / settings view ----------------
function renderSyncView() {
  const all = DataStore.getAll();
  document.getElementById("settingsCount").textContent = all.length;
  document.getElementById("settingsSize").textContent = DataStore.sizeKB() + " KB";
  document.getElementById("syncInfoBox").innerHTML =
    `Running in <strong>local-only mode</strong>. All ${all.length} entries are stored in this browser's
     local storage on this device. Nothing has been sent anywhere else yet — no backend is connected.`;
}

function updateSyncPill() {
  const pill = document.getElementById("syncPill");
  const text = document.getElementById("syncText");
  pill.classList.add("pending");
  text.textContent = "Local only";
}

document.getElementById("exportBtn").addEventListener("click", () => {
  const data = JSON.stringify(DataStore.getAll(), null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `siteledger_export_${todayStr()}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("clearBtn").addEventListener("click", () => {
  if (confirm("This deletes all locally stored entries on this device. This cannot be undone. Continue?")) {
    DataStore.clearAll();
    renderDashboard();
    renderHistory();
    renderSyncView();
    showToast("All local data cleared");
  }
});

// ---------------- Init ----------------
document.getElementById("f_date").value = todayStr();
updateSyncPill();
renderDashboard();

// Register service worker for offline "installed app" behavior (best-effort)
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
