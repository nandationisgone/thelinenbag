// === 1. CONFIGURE THIS TO MATCH YOUR SANITY PROJECT ===
const SANITY = {
  projectId: "YOUR_SANITY_PROJECT_ID", // <-- paste your Sanity projectId here
  dataset: "production",
  apiVersion: "v2025-02-19",
};

// Adjust field names below if your Sanity schema uses different ones
const GROQ_QUERY = `*[_type == "product"] | order(_createdAt desc) {
  _id,
  title,
  price,
  description,
  "type": coalesce(type, kind, "one-of-a-kind"),
  "sold": coalesce(sold, false),
  "imageUrl": coalesce(image.asset->url, images[0].asset->url)
}`;

const FREE_SHIPPING_THRESHOLD = 150;

// === STATE ===
let products = [];
let activeFilter = "all";
let hideSold = false;
let cart = JSON.parse(localStorage.getItem("linenbag_cart") || "[]");
let activeModalProduct = null;

// === DOM ===
const grid = document.getElementById("productGrid");
const bagCount = document.getElementById("bagCount");
const bagItemsEl = document.getElementById("bagItems");
const bagSubtotalEl = document.getElementById("bagSubtotal");
const shippingText = document.getElementById("shippingText");
const shippingFill = document.getElementById("shippingFill");
const bagDrawer = document.getElementById("bagDrawer");
const bagBackdrop = document.getElementById("bagBackdrop");
const checkoutBtn = document.getElementById("checkoutBtn");
const checkoutError = document.getElementById("checkoutError");
const productModal = document.getElementById("productModal");
const toastEl = document.getElementById("toast");

// === HELPERS ===
const formatPrice = (n) => `$${Number(n || 0).toFixed(2)}`;

function normalizeType(raw) {
  const s = String(raw || "").toLowerCase();
  if (s.includes("made") || s.includes("order")) return "made-to-order";
  return "one-of-a-kind";
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.remove("show"), 2200);
}

function saveCart() {
  localStorage.setItem("linenbag_cart", JSON.stringify(cart));
}

// === FETCH FROM SANITY ===
async function loadProducts() {
  if (SANITY.projectId === "YOUR_SANITY_PROJECT_ID") {
    grid.innerHTML = `<p class="grid-status">Add your Sanity <code>projectId</code> in <code>site/app.js</code> to load your purses.</p>`;
    return;
  }

  const url = new URL(
    `https://${SANITY.projectId}.apicdn.sanity.io/${SANITY.apiVersion}/data/query/${SANITY.dataset}`
  );
  url.searchParams.set("query", GROQ_QUERY);

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Sanity HTTP ${res.status}`);
    const data = await res.json();

    products = (data.result || []).map((p) => ({
      id: p._id,
      title: p.title || "Untitled Purse",
      price: Number(p.price || 0),
      description: p.description || "Handmade natural linen purse crafted in small batches.",
      type: normalizeType(p.type),
      sold: Boolean(p.sold),
      image: p.imageUrl
        ? `${p.imageUrl}?w=900&auto=format`
        : "https://placehold.co/800x1000/ede7dc/6e655c?text=The+Linen+Bag",
    }));

    renderGrid();
  } catch (err) {
    console.error("Failed to load Sanity products:", err);
    grid.innerHTML = `<p class="grid-status">Couldn't load the collection. Check your Sanity projectId and CORS settings.</p>`;
  }
}

// === RENDER CATALOG ===
function renderGrid() {
  const filtered = products.filter((p) => {
    if (activeFilter !== "all" && p.type !== activeFilter) return false;
    if (hideSold && p.sold) return false;
    return true;
  });

  if (!filtered.length) {
    grid.innerHTML = `<p class="grid-status">No pieces match this filter right now.</p>`;
    return;
  }

  grid.innerHTML = filtered
    .map((p) => {
      const badgeLabel = p.sold
        ? "Sold"
        : p.type === "one-of-a-kind"
        ? "One-of-a-Kind"
        : "Made to Order";

      return `
        <article class="product-card ${p.sold ? "is-sold" : ""}">
          <div class="card-media" data-open="${p.id}">
            <img src="${p.image}" alt="${p.title}" loading="lazy" />
            <span class="badge ${p.sold ? "sold" : ""}">${badgeLabel}</span>
          </div>
          <div class="card-info">
            <h3 class="card-title" data-open="${p.id}">${p.title}</h3>
            <span class="card-price">${formatPrice(p.price)}</span>
          </div>
          <div class="card-actions">
            <button class="btn btn-outline" data-open="${p.id}" type="button">Details</button>
            <button class="btn btn-primary" style="flex:1" data-add="${p.id}" type="button" ${p.sold ? "disabled" : ""}>
              ${p.sold ? "Sold Out" : "Add to Bag"}
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

// === PRODUCT MODAL ===
function openModal(productId) {
  const p = products.find((item) => item.id === productId);
  if (!p) return;
  activeModalProduct = p;

  document.getElementById("modalImg").src = p.image;
  document.getElementById("modalImg").alt = p.title;
  document.getElementById("modalTitle").textContent = p.title;
  document.getElementById("modalPrice").textContent = formatPrice(p.price);
  document.getElementById("modalDesc").textContent = p.description;

  const badge = document.getElementById("modalBadge");
  badge.textContent = p.sold
    ? "Sold"
    : p.type === "one-of-a-kind"
    ? "One-of-a-Kind"
    : "Made to Order";
  badge.className = `badge ${p.sold ? "sold" : ""}`;

  document.getElementById("modalMeta").textContent =
    p.type === "one-of-a-kind"
      ? "Only 1 available — ready to ship within 2 business days."
      : "Sewn to order — ships within 7–10 business days.";

  const addBtn = document.getElementById("modalAddBtn");
  addBtn.disabled = p.sold;
  addBtn.textContent = p.sold ? "Sold Out" : "Add to Bag";

  productModal.classList.add("open");
  productModal.setAttribute("aria-hidden", "false");
}

function closeModal() {
  productModal.classList.remove("open");
  productModal.setAttribute("aria-hidden", "true");
}

// === SHOPPING BAG ===
function addToCart(productId) {
  const p = products.find((item) => item.id === productId);
  if (!p || p.sold) return;

  const existing = cart.find((item) => item.id === p.id);
  if (existing) {
    if (p.type === "one-of-a-kind") {
      showToast("Only 1 available for one-of-a-kind pieces.");
      openBag();
      return;
    }
    existing.quantity += 1;
  } else {
    cart.push({
      id: p.id,
      title: p.title,
      price: p.price,
      type: p.type,
      image: p.image,
      quantity: 1,
    });
  }

  saveCart();
  renderBag();
  showToast(`Added "${p.title}" to your bag`);
}

function updateQty(productId, delta) {
  const item = cart.find((i) => i.id === productId);
  if (!item) return;

  if (delta > 0 && item.type === "one-of-a-kind") {
    showToast("One-of-a-kind pieces are limited to 1.");
    return;
  }

  item.quantity += delta;
  if (item.quantity <= 0) {
    cart = cart.filter((i) => i.id !== productId);
  }
  saveCart();
  renderBag();
}

function removeFromCart(productId) {
  cart = cart.filter((i) => i.id !== productId);
  saveCart();
  renderBag();
}

function renderBag() {
  const totalQty = cart.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);

  bagCount.textContent = totalQty;
  bagSubtotalEl.textContent = formatPrice(subtotal);
  checkoutBtn.disabled = cart.length === 0;
  checkoutError.textContent = "";

  const pct = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100);
  shippingFill.style.width = `${pct}%`;
  shippingText.textContent =
    subtotal >= FREE_SHIPPING_THRESHOLD
      ? "You unlocked complimentary US shipping."
      : `Add ${formatPrice(FREE_SHIPPING_THRESHOLD - subtotal)} more for complimentary US shipping`;

  if (!cart.length) {
    bagItemsEl.innerHTML = `<p class="bag-empty">Your bag is currently empty.</p>`;
    return;
  }

  bagItemsEl.innerHTML = cart
    .map(
      (item) => `
      <div class="bag-item">
        <img src="${item.image}" alt="${item.title}" />
        <div>
          <p class="bag-item-title">${item.title}</p>
          <p class="bag-item-meta">${formatPrice(item.price)} · ${
            item.type === "one-of-a-kind" ? "One-of-a-Kind" : "Made to Order"
          }</p>
          <div class="bag-qty-row">
            <div class="qty-stepper">
              <button type="button" data-qty="${item.id}" data-delta="-1" aria-label="Decrease quantity">−</button>
              <span>${item.quantity}</span>
              <button type="button" data-qty="${item.id}" data-delta="1" aria-label="Increase quantity">+</button>
            </div>
            <button type="button" class="remove-link" data-remove="${item.id}">Remove</button>
          </div>
        </div>
      </div>
    `
    )
    .join("");
}

function openBag() {
  bagDrawer.classList.add("open");
  bagBackdrop.classList.add("open");
  bagDrawer.setAttribute("aria-hidden", "false");
}

function closeBag() {
  bagDrawer.classList.remove("open");
  bagBackdrop.classList.remove("open");
  bagDrawer.setAttribute("aria-hidden", "true");
}

// === STRIPE CHECKOUT VIA CLOUDFLARE FUNCTION ===
async function handleCheckout() {
  if (!cart.length) return;
  checkoutError.textContent = "";
  checkoutBtn.disabled = true;
  checkoutBtn.textContent = "Redirecting to Stripe...";

  try {
    // Check that this payload shape matches what functions/api/checkout.js reads
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: cart.map((i) => ({
          id: i.id,
          title: i.title,
          price: i.price,
          quantity: i.quantity,
        })),
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) {
      throw new Error(data.error || `Checkout failed (HTTP ${res.status})`);
    }

    window.location.href = data.url;
  } catch (err) {
    console.error("Checkout error:", err);
    checkoutError.textContent = err.message || "Could not start Stripe Checkout.";
    checkoutBtn.disabled = false;
    checkoutBtn.textContent = "Checkout with Stripe";
  }
}

// === EVENTS ===
document.querySelectorAll(".filter-pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-pill").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeFilter = btn.dataset.filter;
    renderGrid();
  });
});

document.getElementById("hideSoldToggle").addEventListener("change", (e) => {
  hideSold = e.target.checked;
  renderGrid();
});

grid.addEventListener("click", (e) => {
  const openBtn = e.target.closest("[data-open]");
  if (openBtn) return openModal(openBtn.dataset.open);

  const addBtn = e.target.closest("[data-add]");
  if (addBtn) return addToCart(addBtn.dataset.add);
});

bagItemsEl.addEventListener("click", (e) => {
  const qtyBtn = e.target.closest("[data-qty]");
  if (qtyBtn) return updateQty(qtyBtn.dataset.qty, Number(qtyBtn.dataset.delta));

  const remBtn = e.target.closest("[data-remove]");
  if (remBtn) return removeFromCart(remBtn.dataset.remove);
});

document.getElementById("modalAddBtn").addEventListener("click", () => {
  if (activeModalProduct) {
    addToCart(activeModalProduct.id);
    closeModal();
    openBag();
  }
});

document.getElementById("closeModalBtn").addEventListener("click", closeModal);
productModal.addEventListener("click", (e) => {
  if (e.target === productModal) closeModal();
});

document.getElementById("openBagBtn").addEventListener("click", openBag);
document.getElementById("closeBagBtn").addEventListener("click", closeBag);
bagBackdrop.addEventListener("click", closeBag);
checkoutBtn.addEventListener("click", handleCheckout);

// === INIT ===
renderBag();
loadProducts();