// Replace with your projectId from studio/sanity.config.ts
const SANITY_PROJECT_ID = 'kx2ns97o';
const SANITY_DATASET = 'production';
const SANITY_API_VERSION = '2024-01-01';

let allPurses = [];
let activeFilter = 'all';
let cart = JSON.parse(localStorage.getItem('linenbag_cart') || '[]');

const grid = document.getElementById('product-grid');
const cartDrawer = document.getElementById('cart-drawer');
const modal = document.getElementById('product-modal');

document.getElementById('year').textContent = new Date().getFullYear();

async function fetchPurses() {
  const query = encodeURIComponent(`
    *[_type == "purse"] | order(sold asc, _createdAt desc) {
      _id,
      title,
      "slug": slug.current,
      price,
      listingType,
      sold,
      description,
      dimensions,
      "images": images[].asset->url
    }
  `);

  const url = `https://${SANITY_PROJECT_ID}.apicdn.sanity.io/v${SANITY_API_VERSION}/data/query/${SANITY_DATASET}?query=${query}`;

  try {
    const res = await fetch(url);
    const data = await res.json();
    allPurses = data.result || [];
    renderGrid();
  } catch (err) {
    console.error(err);
    grid.innerHTML = '<p class="status-msg">Could not load purses. Check your Sanity Project ID.</p>';
  }
}

function formatPrice(amount) {
  return `$${Number(amount).toFixed(2)}`;
}

function renderGrid() {
  const filtered = allPurses.filter(
    (p) => activeFilter === 'all' || p.listingType === activeFilter
  );

  if (!filtered.length) {
    grid.innerHTML = '<p class="status-msg">No purses in this category yet.</p>';
    return;
  }

  grid.innerHTML = filtered.map((p) => {
    const img = p.images?.[0] ? `${p.images[0]}?w=700&auto=format` : '';
    const typeLabel = p.listingType === 'one-of-a-kind' ? 'One-of-a-Kind' : 'Made to Order';

    return `
      <article class="card">
        <div class="card-img-wrap" data-open-id="${p._id}">
          ${img ? `<img src="${img}" alt="${p.title}" loading="lazy" />` : ''}
          <span class="badge ${p.sold ? 'sold' : ''}">${p.sold ? 'Sold' : typeLabel}</span>
        </div>
        <div class="card-body">
          <h3 class="card-title" data-open-id="${p._id}">${p.title}</h3>
          <p class="card-price">${formatPrice(p.price)}</p>
          <button
            class="primary-btn"
            data-add-id="${p._id}"
            ${p.sold ? 'disabled' : ''}
          >
            ${p.sold ? 'Sold Out' : 'Add to Bag'}
          </button>
        </div>
      </article>
    `;
  }).join('');
}

function openModal(id) {
  const p = allPurses.find((item) => item._id === id);
  if (!p) return;

  const images = p.images || [];
  const mainImg = images[0] ? `${images[0]}?w=900&auto=format` : '';
  const typeLabel = p.listingType === 'one-of-a-kind' ? 'One-of-a-Kind (1 available)' : 'Made to Order';

  document.getElementById('modal-content').innerHTML = `
    <div>
      ${mainImg ? `<img id="modal-main-img" class="modal-main-img" src="${mainImg}" alt="${p.title}" />` : ''}
      ${images.length > 1 ? `
        <div class="thumbs">
          ${images.map((src, i) => `
            <img src="${src}?w=200&auto=format" data-full="${src}?w=900&auto=format" class="${i === 0 ? 'active' : ''}" alt="" />
          `).join('')}
        </div>
      ` : ''}
    </div>
    <div style="display:flex; flex-direction:column; gap:12px;">
      <h2>${p.title}</h2>
      <p class="card-price" style="font-size:1.15rem;">${formatPrice(p.price)}</p>
      <p style="font-size:0.85rem; color:var(--muted);">${typeLabel}</p>
      ${p.description ? `<p>${p.description}</p>` : ''}
      ${p.dimensions ? `<p style="font-size:0.9rem; color:var(--muted);"><strong>Dimensions:</strong> ${p.dimensions}</p>` : ''}
      <button class="primary-btn" data-add-id="${p._id}" ${p.sold ? 'disabled' : ''}>
        ${p.sold ? 'Sold Out' : 'Add to Bag'}
      </button>
    </div>
  `;

  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
}

function closeModal() {
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
}

function saveCart() {
  localStorage.setItem('linenbag_cart', JSON.stringify(cart));
  renderCart();
}

function addToCart(id) {
  const p = allPurses.find((item) => item._id === id);
  if (!p || p.sold) return;

  const existing = cart.find((item) => item._id === id);
  if (existing) {
    // Cap one-of-a-kind items at quantity 1
    if (p.listingType === 'one-of-a-kind') {
      openCart();
      return;
    }
    existing.qty += 1;
  } else {
    cart.push({
      _id: p._id,
      title: p.title,
      price: p.price,
      listingType: p.listingType,
      image: p.images?.[0] ? `${p.images[0]}?w=200&auto=format` : '',
      qty: 1,
    });
  }
  saveCart();
  closeModal();
  openCart();
}

function updateQty(id, delta) {
  const item = cart.find((i) => i._id === id);
  if (!item) return;

  if (delta > 0 && item.listingType === 'one-of-a-kind') return;
  item.qty += delta;
  if (item.qty <= 0) {
    cart = cart.filter((i) => i._id !== id);
  }
  saveCart();
}

function renderCart() {
  const count = cart.reduce((sum, i) => sum + i.qty, 0);
  const subtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);

  document.getElementById('cart-count').textContent = count;
  document.getElementById('cart-subtotal').textContent = formatPrice(subtotal);
  document.getElementById('checkout-btn').disabled = cart.length === 0;

  const container = document.getElementById('cart-items');
  if (!cart.length) {
    container.innerHTML = '<p style="color:var(--muted);">Your bag is empty.</p>';
    return;
  }

  container.innerHTML = cart.map((item) => `
    <div class="cart-item">
      <img src="${item.image}" alt="${item.title}" />
      <div>
        <strong>${item.title}</strong>
        <p class="card-price">${formatPrice(item.price)}</p>
        <div class="qty-controls">
          <button data-qty-id="${item._id}" data-delta="-1">-</button>
          <span>${item.qty}</span>
          <button data-qty-id="${item._id}" data-delta="1" ${item.listingType === 'one-of-a-kind' ? 'disabled' : ''}>+</button>
        </div>
      </div>
    </div>
  `).join('');
}

function openCart() {
  cartDrawer.classList.remove('hidden');
  cartDrawer.setAttribute('aria-hidden', 'false');
}

function closeCart() {
  cartDrawer.classList.add('hidden');
  cartDrawer.setAttribute('aria-hidden', 'true');
}

// Event Listeners
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-open-id]')) {
    openModal(e.target.closest('[data-open-id]').dataset.openId);
  }
  if (e.target.closest('[data-add-id]')) {
    addToCart(e.target.closest('[data-add-id]').dataset.addId);
  }
  if (e.target.matches('[data-close-modal]')) closeModal();
  if (e.target.matches('[data-close-cart]')) closeCart();

  if (e.target.matches('.thumbs img')) {
    document.getElementById('modal-main-img').src = e.target.dataset.full;
    document.querySelectorAll('.thumbs img').forEach((img) => img.classList.remove('active'));
    e.target.classList.add('active');
  }

  if (e.target.matches('.filter-btn')) {
    activeFilter = e.target.dataset.filter;
    document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
    e.target.classList.add('active');
    renderGrid();
  }

  if (e.target.matches('[data-qty-id]')) {
    updateQty(e.target.dataset.qtyId, Number(e.target.dataset.delta));
  }
});

document.getElementById('cart-toggle').addEventListener('click', openCart);
document.getElementById('cart-toggle').addEventListener('click', openCart);

const checkoutBtn = document.getElementById('checkout-btn');
checkoutBtn.addEventListener('click', async () => {
  checkoutBtn.disabled = true;
  checkoutBtn.textContent = 'Redirecting to checkout...';

  try {
    const res = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: cart.map((i) => ({ id: i._id, qty: i.qty })),
      }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not start checkout');

    window.location.href = data.url;
  } catch (err) {
    alert(err.message);
    checkoutBtn.disabled = false;
    checkoutBtn.textContent = 'Proceed to Checkout';
  }
});

// Clear cart and thank customer after successful Stripe payment
const params = new URLSearchParams(window.location.search);
if (params.get('checkout') === 'success') {
  cart = [];
  saveCart();
  alert('Thank you for your order! You will receive a confirmation email shortly.');
  window.history.replaceState({}, '', window.location.pathname);
}

renderCart();
fetchPurses();