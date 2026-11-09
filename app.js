// =====================================================
//  SARI-SARI STORE APP  -  all the code is in this file
//  Data is saved in Supabase (online database), not in the phone.
// =====================================================

// ---------- 0. SUPABASE ----------
// Get these two values from Supabase: Project Settings > API
const SUPABASE_URL = "https://ywzbzrhnclqaekzlxqvo.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl3emJ6cmhuY2xxYWVremx4cXZvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIzODgwNjQsImV4cCI6MjEwNzk2NDA2NH0.zr4CY0D1OU1jswF8842ydtiyQcX5Jbdt6564vo7n63E";

// Supabase logins need an email, so "juan" becomes "juan@sarisari-store.com" behind the scenes.
const FAKE_EMAIL_DOMAIN = "@sarisari-store.com";

// If you did not paste your keys yet, "db" stays empty and the app tells you.
const keysAreSet = !SUPABASE_URL.startsWith("PASTE") && !SUPABASE_KEY.startsWith("PASTE");
const db = keysAreSet ? supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

// ---------- 1. DATA ----------
// Products and utang are loaded from Supabase and kept here while the app is open.
// The other pages (daily, fees, profit) ask Supabase every time you open them.
// Nothing is saved in the phone anymore.
let data = {
  products: [],   // { id, name, price, cost, stock }
  utang: []       // { id, name, amount, date, paid }
};

// Call this after every Supabase request.
// If Supabase sent an error it shows it and returns true, so the code can stop.
function failed(error) {
  if (!error) return false;
  alert("Something went wrong: " + error.message);
  return true;
}

// Gets all products from Supabase and puts them in data.products
async function loadProducts() {
  const result = await db.from("products").select("*");
  if (failed(result.error)) return;
  data.products = result.data;
}

// ---------- 2. SMALL HELPER FUNCTIONS ----------
// Short name for document.getElementById
function $(id) {
  return document.getElementById(id);
}

// Today's date as text like "2026-10-07"
function today() {
  return new Date().toLocaleDateString("en-CA");
}

// Turns 1250 into "₱1,250"
function money(number) {
  return "₱" + Number(number).toLocaleString("en-PH", { maximumFractionDigits: 2 });
}

// Makes text safe to show on the page (a name like "<b>" will not break the layout)
function esc(text) {
  return String(text).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

// Products sorted A to Z (slice() makes a copy so data.products is not changed)
function sortedProducts() {
  return data.products.slice().sort(function (a, b) {
    return a.name.localeCompare(b.name);
  });
}

// Shows a small message like "Saved!" for 2 seconds
function showMessage(text) {
  $("message").textContent = text;
  $("message").classList.remove("hidden");
  setTimeout(function () {
    $("message").classList.add("hidden");
  }, 2000);
}

function closeDialog(id) {
  $(id).close();
}

// ---------- 3. SWITCHING PAGES ----------
const titles = {
  products: "Products",
  daily: "Daily Record",
  fee: "Fee / Services",
  profit: "Profit",
  utang: "Utang"
};

function showPage(name) {
  // hide every page
  for (const page of document.querySelectorAll(".page")) {
    page.classList.add("hidden");
  }
  // show only the chosen page
  $("page-" + name).classList.remove("hidden");

  // highlight the chosen button in the bottom menu
  for (const button of document.querySelectorAll("nav button")) {
    button.classList.toggle("active", button.dataset.page === name);
  }

  $("page-title").textContent = titles[name];

  // draw the page's content
  if (name === "products") renderProducts();
  if (name === "daily") renderDaily();
  if (name === "fee") renderFees();
  if (name === "profit") renderProfit();
  if (name === "utang") renderUtang();
}

// =====================================================
//  PRODUCTS PAGE
// =====================================================
let editingProductId = null;   // null means we are adding a NEW product

function renderProducts() {
  const search = $("search").value.toLowerCase();
  let html = "";

  for (const p of sortedProducts()) {
    // skip products that don't match the search
    if (!p.name.toLowerCase().includes(search)) continue;

    const lowStock = p.stock <= 5;   // 5 or less = "Low"
    html += `
      <div class="card" onclick="openProduct(${p.id})">
        <div class="row">
          <b>${esc(p.name)}</b>
          <b>${money(p.price)}</b>
        </div>
        <div class="row">
          <span class="muted small-text">Cost ${money(p.cost)} · Profit ${money(p.price - p.cost)}</span>
          <span class="small-text ${lowStock ? "low" : "muted"}">${p.stock} pcs${lowStock ? " · Low" : ""}</span>
        </div>
      </div>`;
  }

  if (html === "") {
    html = `<p class="empty">No products yet.<br>Tap "+ Add product".</p>`;
  }
  $("product-list").innerHTML = html;
}

// Opens the pop-up. With an id = edit. Without an id = add new.
function openProduct(id) {
  editingProductId = id || null;

  if (id) {
    const p = data.products.find(function (item) { return item.id === id; });
    $("product-dialog-title").textContent = "Edit product";
    $("product-name").value = p.name;
    $("product-price").value = p.price;
    $("product-cost").value = p.cost;
    $("product-stock").value = p.stock;
    $("product-delete").classList.remove("hidden");
  } else {
    $("product-dialog-title").textContent = "Add product";
    $("product-name").value = "";
    $("product-price").value = "";
    $("product-cost").value = "";
    $("product-stock").value = "";
    $("product-delete").classList.add("hidden");
  }
  $("product-dialog").showModal();
}

async function saveProduct() {
  const name = $("product-name").value.trim();
  const price = Number($("product-price").value);
  const cost = Number($("product-cost").value);
  const stock = Number($("product-stock").value);

  if (name === "" || price <= 0) {
    alert("Please type the product name and selling price.");
    return;
  }
  if (!Number.isInteger(stock) || stock < 0) {
    alert("Stock must be a whole number (0 or more).");
    return;
  }

  const row = { name: name, price: price, cost: cost, stock: stock };

  let result;
  if (editingProductId) {
    // EDIT: change the product that has this id
    result = await db.from("products").update(row).eq("id", editingProductId);
  } else {
    // ADD: make a new product (Supabase gives it an id and your user_id)
    result = await db.from("products").insert(row);
  }
  if (failed(result.error)) return;

  await loadProducts();
  closeDialog("product-dialog");
  renderProducts();
  showMessage("Product saved");
}

async function deleteProduct() {
  if (!confirm("Delete this product? Its daily records will be deleted too.")) return;

  const result = await db.from("products").delete().eq("id", editingProductId);
  if (failed(result.error)) return;

  await loadProducts();
  closeDialog("product-dialog");
  renderProducts();
  showMessage("Product deleted");
}

// =====================================================
//  DAILY RECORD PAGE
// =====================================================
async function renderDaily() {
  const date = $("daily-date").value;
  if (date === "") return;

  // ask Supabase for the records already saved on this date
  const result = await db.from("daily_records").select("product_id, opening, closing").eq("date", date);
  if (failed(result.error)) return;

  // put them in an object so we can find a product's record quickly: saved[productId]
  const saved = {};
  for (const r of result.data) {
    saved[r.product_id] = r;
  }

  let html = "";

  for (const p of sortedProducts()) {
    let opening = p.stock;      // by default, opening = current stock
    let closing = p.stock;
    if (saved[p.id]) {
      opening = saved[p.id].opening;
      closing = saved[p.id].closing;
    }
    html += `
      <tr>
        <td class="name-cell"><b>${esc(p.name)}</b></td>
        <td>
          <div class="field-row">
            <input id="open-${p.id}" type="number" inputmode="numeric" value="${opening}">
            <button class="step-btn stock" onclick="addStock(${p.id})">+</button>
          </div>
        </td>
        <td>
          <div class="field-row">
            <input id="close-${p.id}" type="number" inputmode="numeric" value="${closing}">
            <button class="step-btn" onclick="changeClosing(${p.id}, -1)">−</button>
            <button class="step-btn" onclick="changeClosing(${p.id}, 1)">+</button>
          </div>
        </td>
      </tr>`;
  }

  if (html === "") {
    html = `<p class="empty">Add products first (Products page).</p>`;
  } else {
    // one table: the Product / Opening / Closing labels are the header row
    html = `
      <table class="daily-table">
        <thead>
          <tr><th>Product</th><th>Opening</th><th>Closing</th></tr>
        </thead>
        <tbody>${html}</tbody>
      </table>`;
  }
  $("daily-list").innerHTML = html;
}

// The "Use last closing as opening" button below the date.
// For each product it finds the most recent closing BEFORE the chosen date
// and puts that number in the Opening box. Nothing is saved until "Save daily record".
async function useLastClosing() {
  const date = $("daily-date").value;
  if (date === "") {
    alert("Please choose a date.");
    return;
  }

  // newest records first, so the first one we meet for a product is its last closing
  const result = await db.from("daily_records").select("product_id, closing").lt("date", date).order("date", { ascending: false });
  if (failed(result.error)) return;

  const last = {};
  for (const r of result.data) {
    if (last[r.product_id] === undefined) last[r.product_id] = r.closing;
  }

  let count = 0;
  for (const p of data.products) {
    const input = $("open-" + p.id);
    if (input && last[p.id] !== undefined) {
      input.value = last[p.id];
      count++;
    }
  }

  if (count === 0) {
    showMessage("No earlier record found");
  } else {
    showMessage("Opening filled from last closing");
  }
}

// The − and + buttons beside the Closing input. amount is -1 or +1.
function changeClosing(id, amount) {
  const input = $("close-" + id);
  let value = Number(input.value) + amount;
  if (value < 0) value = 0;          // never go below zero
  input.value = value;
}

// The green "+" button beside the Opening input: add new stock that arrived.
// Opening AND closing both go up by the same amount, so the pieces sold stay correct.
async function addStock(id) {
  const p = data.products.find(function (item) { return item.id === id; });
  const answer = prompt("How many pieces of " + p.name + " to add?");

  // Cancel (null) or empty = do nothing
  if (answer === null || answer.trim() === "") return;

  // Only whole numbers 1 or higher are allowed. /^\d+$/ means "digits only":
  // letters, symbols, spaces, decimals and minus signs all fail this test.
  if (!/^\d+$/.test(answer.trim()) || Number(answer) <= 0) {
    alert("Please type numbers only (example: 12).");
    return;
  }

  const amount = Number(answer);
  const date = $("daily-date").value || today();

  // 1. Supabase does the saving. The add_stock function (see schema.sql) raises the
  //    product's stock, and raises that day's opening and closing if a record exists.
  const result = await db.rpc("add_stock", { p_product: id, p_date: date, p_amount: amount });
  if (failed(result.error)) return;

  // 2. update what is on the screen
  $("open-" + id).value = Number($("open-" + id).value) + amount;
  $("close-" + id).value = Number($("close-" + id).value) + amount;

  // 3. update the product in memory too
  p.stock += amount;

  showMessage("Added " + amount + " pcs to " + p.name);
}

async function saveDaily() {
  const date = $("daily-date").value;
  if (date === "") {
    alert("Please choose a date.");
    return;
  }

  // make a list with one entry per product: [ { product_id, opening, closing }, ... ]
  const items = [];
  for (const p of data.products) {
    const opening = Number($("open-" + p.id).value);
    const closing = Number($("close-" + p.id).value);

    if (!Number.isInteger(opening) || !Number.isInteger(closing) || opening < 0 || closing < 0) {
      alert("Opening and closing must be whole numbers (0 or more). Check: " + p.name);
      return;
    }
    items.push({ product_id: p.id, opening: opening, closing: closing });
  }

  // The save_daily function (see schema.sql) saves every row and sets each product's stock = closing
  const result = await db.rpc("save_daily", { p_date: date, p_items: items });
  if (failed(result.error)) return;

  await loadProducts();       // stock changed, so get the new numbers
  showMessage("Daily record saved");
}

// =====================================================
//  FEE / SERVICES PAGE
// =====================================================
async function addFee() {
  const amount = Number($("fee-amount").value);
  const fee = Number($("fee-fee").value);

  if (amount <= 0) {
    alert("Please type the amount.");
    return;
  }

  const result = await db.from("fees").insert({
    date: today(),
    type: $("fee-type").value,
    amount: amount,
    fee: fee
  });
  if (failed(result.error)) return;

  $("fee-amount").value = "";
  $("fee-fee").value = "";
  renderFees();
  showMessage("Record saved");
}

async function deleteFee(id) {
  if (!confirm("Delete this record?")) return;

  const result = await db.from("fees").delete().eq("id", id);
  if (failed(result.error)) return;

  renderFees();
}

async function renderFees() {
  // only today's records
  const result = await db.from("fees").select("*").eq("date", today()).order("id");
  if (failed(result.error)) return;

  let total = 0;
  let html = "";

  for (const f of result.data) {
    total += f.fee;
    html += `
      <div class="card row">
        <div><b>${esc(f.type)}</b><br><span class="muted">${money(f.amount)}</span></div>
        <div>
          <b>+${money(f.fee)}</b>
          <button class="btn danger small" onclick="deleteFee(${f.id})">Delete</button>
        </div>
      </div>`;
  }

  if (html === "") html = `<p class="empty">No records yet today.</p>`;
  $("fee-total").textContent = money(total);
  $("fee-list").innerHTML = html;
}

// =====================================================
//  PROFIT PAGE
// =====================================================
// Quick buttons: Today / 7 days / This month
function setRange(kind) {
  const now = new Date();
  let from = today();

  if (kind === "week") {
    now.setDate(now.getDate() - 6);
    from = now.toLocaleDateString("en-CA");
  }
  if (kind === "month") {
    from = today().slice(0, 8) + "01";   // first day of this month
  }

  $("profit-from").value = from;
  $("profit-to").value = today();
  renderProfit();
}

async function renderProfit() {
  const from = $("profit-from").value;
  const to = $("profit-to").value;
  if (from === "" || to === "") return;

  // The profit_summary function (see schema.sql) adds everything up inside Supabase
  const result = await db.rpc("profit_summary", { from_date: from, to_date: to });
  if (failed(result.error)) return;

  const row = result.data[0];
  const sales = Number(row.total_sales);
  const cost = Number(row.total_cost);
  const fees = Number(row.total_fees);
  const profit = sales - cost + fees;

  $("profit-sales").textContent = money(sales);
  $("profit-cost").textContent = money(cost);
  $("profit-fees").textContent = money(fees);
  $("profit-total").textContent = money(profit);
}

// =====================================================
//  UTANG PAGE
// =====================================================
let editingUtangId = null;

async function renderUtang() {
  // newest first
  const result = await db.from("utang").select("*").order("date", { ascending: false });
  if (failed(result.error)) return;
  data.utang = result.data;

  let totalUnpaid = 0;
  let html = "";

  // show unpaid records first, paid ones at the bottom
  const sorted = data.utang.slice().sort(function (a, b) {
    return a.paid - b.paid;
  });

  for (const u of sorted) {
    if (!u.paid) totalUnpaid += u.amount;

    html += `
      <div class="card ${u.paid ? "paid" : ""}">
        <div class="row">
          <div><b>${esc(u.name)}</b><br><span class="muted">${u.date}</span></div>
          <div>
            <b class="${u.paid ? "" : "red"}">${money(u.amount)}</b><br>
            <span class="muted">${u.paid ? "Paid" : "Unpaid"}</span>
          </div>
        </div>
        <div class="btn-row">
          ${u.paid ? "" : `<button class="btn green" onclick="markPaid(${u.id})">Mark paid</button>`}
          <button class="btn light" onclick="openUtang(${u.id})">Edit</button>
        </div>
      </div>`;
  }

  if (html === "") html = `<p class="empty">No utang yet.<br>Tap "+ Add utang".</p>`;
  $("utang-total").textContent = money(totalUnpaid);
  $("utang-list").innerHTML = html;
}

function openUtang(id) {
  editingUtangId = id || null;

  if (id) {
    const u = data.utang.find(function (item) { return item.id === id; });
    $("utang-dialog-title").textContent = "Edit utang";
    $("utang-name").value = u.name;
    $("utang-amount").value = u.amount;
    $("utang-date").value = u.date;
    $("utang-delete").classList.remove("hidden");
    // only show "Mark as paid" if it is not paid yet
    $("utang-paid").classList.toggle("hidden", u.paid);
  } else {
    $("utang-dialog-title").textContent = "Add utang";
    $("utang-name").value = "";
    $("utang-amount").value = "";
    $("utang-date").value = today();
    $("utang-delete").classList.add("hidden");
    $("utang-paid").classList.add("hidden");
  }
  $("utang-dialog").showModal();
}

async function saveUtang() {
  const name = $("utang-name").value.trim();
  const amount = Number($("utang-amount").value);
  const date = $("utang-date").value || today();

  if (name === "" || amount <= 0) {
    alert("Please type the customer name and amount.");
    return;
  }

  const row = { name: name, amount: amount, date: date };

  let result;
  if (editingUtangId) {
    result = await db.from("utang").update(row).eq("id", editingUtangId);
  } else {
    result = await db.from("utang").insert(row);   // "paid" starts as false in the database
  }
  if (failed(result.error)) return;

  closeDialog("utang-dialog");
  renderUtang();
  showMessage("Utang saved");
}

async function markPaid(id) {
  const result = await db.from("utang").update({ paid: true }).eq("id", id);
  if (failed(result.error)) return;

  renderUtang();
  showMessage("Marked as paid");
}

async function markPaidFromDialog() {
  await markPaid(editingUtangId);
  closeDialog("utang-dialog");
}

async function deleteUtang() {
  if (!confirm("Delete this record?")) return;

  const result = await db.from("utang").delete().eq("id", editingUtangId);
  if (failed(result.error)) return;

  closeDialog("utang-dialog");
  renderUtang();
  showMessage("Record deleted");
}

// =====================================================
//  LOG IN / SIGN UP
// =====================================================
let authMode = "login";     // "login" or "signup"

// Show or hide the log in screen
function showAuth(show) {
  $("auth-screen").classList.toggle("hidden", !show);
}

// Show a red error message under the password box
function setAuthError(text) {
  $("auth-error").textContent = text;
}

// Switch the same screen between "Log in" and "Sign up"
function switchAuthMode() {
  authMode = authMode === "login" ? "signup" : "login";
  const isLogin = authMode === "login";

  $("auth-title").textContent = isLogin ? "Log in" : "Sign up";
  $("auth-subtitle").textContent = isLogin ? "Welcome back to your store." : "Create your store account.";
  $("auth-submit").textContent = isLogin ? "Log in" : "Sign up";
  $("auth-switch").textContent = isLogin ? "No account yet? Sign up" : "Already have an account? Log in";
  setAuthError("");
}

// The big button: logs in or signs up, depending on the mode
async function submitAuth() {
  const username = $("auth-username").value.trim().toLowerCase();
  const password = $("auth-password").value;

  if (!db) {
    setAuthError("Paste your Supabase URL and key at the top of app.js first.");
    return;
  }
  if (username === "" || password === "") {
    setAuthError("Please type your username and password.");
    return;
  }
  // letters, numbers and _ only, at least 3 characters (/^[a-z0-9_]{3,}$/ is that rule)
  if (!/^[a-z0-9_]{3,}$/.test(username)) {
    setAuthError("Username: at least 3 letters, numbers or _ (no spaces).");
    return;
  }

  // Supabase needs an email, so we quietly turn the username into one.
  // The user never sees it and it does not need to be a real inbox.
  const email = username + FAKE_EMAIL_DOMAIN;
  if (password.length < 6) {
    setAuthError("Password must be at least 6 characters.");
    return;
  }

  setAuthError("");
  $("auth-submit").disabled = true;      // stop double taps while waiting

  let result;
  if (authMode === "login") {
    result = await db.auth.signInWithPassword({ email: email, password: password });
  } else {
    result = await db.auth.signUp({ email: email, password: password });
  }

  $("auth-submit").disabled = false;

  if (result.error) {
    setAuthError(result.error.message);
    return;
  }

  // No session means Supabase is still asking for email confirmation (see the note about turning it OFF)
  if (!result.data.session) {
    setAuthError("Sign up worked, but Supabase still needs 'Confirm email' turned OFF. Then try logging in.");
    return;
  }

  $("auth-password").value = "";
  await enterApp();
  showMessage(authMode === "login" ? "Logged in" : "Account created");
}

async function logout() {
  if (db) await db.auth.signOut();

  // forget this account's data so the next person does not see it
  data = { products: [], utang: [] };
  $("product-list").innerHTML = "";
  $("daily-list").innerHTML = "";
  $("fee-list").innerHTML = "";
  $("utang-list").innerHTML = "";

  showAuth(true);
}

// =====================================================
//  START THE APP
// =====================================================
// Runs when someone is logged in: loads their data and opens the Products page
async function enterApp() {
  showAuth(false);
  await loadProducts();
  setRange("today");          // fills the profit dates with today
  showPage("products");       // open the Products page first
}

async function startApp() {
  $("daily-date").value = today();

  if (!db) {
    showAuth(true);
    return;
  }

  // Is someone already logged in? (Supabase remembers the login in the browser)
  const result = await db.auth.getSession();
  if (result.data.session) {
    await enterApp();
  } else {
    showAuth(true);
  }
}

startApp();
