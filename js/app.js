// ═══════════════════════════════════════════════════════════
//  The Pizza Slice — Main Application
//  All data loaded from Google Sheets CMS
//  Requires: js/lib/googleSheets.js (loaded first)
// ═══════════════════════════════════════════════════════════

// ── App State ──
let currentCategory = 'all';
let currentSize = 'solo';
let cart = [];
let MENU_DATA = [];
let UNLIMITED_DEALS = [];
let UNLIMITED_RULES = [
    'Wastage is chargeable',
    'Parcel not allowed',
    'Sharing not allowed',
    'You will have to pay full amount if shared',
];
let ADD_ONS_DATA = [];
let CATEGORIES = [{ key: 'all', label: '🍕 All' }];
let WHATSAPP_NUMBER = '918770769691';
let GST_PERCENT = 5;

const SIZES = [
    { key: 'slice', label: 'Slice', icon: '🍕' },
    { key: 'solo', label: 'Solo 7″', icon: '🔵' },
    { key: 'duo', label: 'Duo 10″', icon: '🟢' },
    { key: 'feast', label: 'Feast 14″', icon: '🔴' },
];

// Category emoji map
const CAT_ICONS = {
    margherita: '🧀', classic: '🍕', premium: '⭐',
    exclusive: '👑', 'single topping': '🟢', 'double topping': '�',
};

// ── DOM Ready ──
document.addEventListener('DOMContentLoaded', async () => {
    showLoading(true);

    // Load site controls (WhatsApp number, GST)
    try {
        const controls = await fetchSiteControls();
        if (controls.whatsapp_number) WHATSAPP_NUMBER = controls.whatsapp_number;
        if (controls.gst_percent) GST_PERCENT = Number(controls.gst_percent) || 5;
    } catch (e) {
        console.warn('[App] Site controls fallback to defaults');
    }

    // Load menu, unlimited, add-ons in parallel
    try {
        const [menu, unlimited, addons] = await Promise.all([
            fetchMenuMaster(),
            fetchUnlimitedMeals(),
            fetchAddOns(),
        ]);

        MENU_DATA = menu;
        UNLIMITED_DEALS = unlimited;
        ADD_ONS_DATA = addons;

        // Build dynamic categories from menu data
        const seen = new Set();
        CATEGORIES = [{ key: 'all', label: '🍕 All' }];
        menu.forEach(item => {
            const cat = item.category;
            if (cat && !seen.has(cat)) {
                seen.add(cat);
                const icon = CAT_ICONS[cat] || '🍽️';
                CATEGORIES.push({
                    key: cat,
                    label: `${icon} ${cat.charAt(0).toUpperCase() + cat.slice(1)}`,
                });
            }
        });
    } catch (e) {
        console.warn('[App] Menu data load error:', e.message);
    }

    // Render everything
    renderCategories();
    renderSizes();
    renderMenu();
    renderUnlimitedDeals();
    setupScrollEffects();
    showLoading(false);
});

function showLoading(on) {
    const grid = document.getElementById('menu-grid');
    if (on && grid) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:60px 0;color:#888;">
      <div style="font-size:2rem;margin-bottom:12px;">🍕</div>
      Loading menu from kitchen...
    </div>`;
    }
}

// ════════════════════════════════════════════════
// CATEGORY TOGGLES
// ════════════════════════════════════════════════
function renderCategories() {
    const wrap = document.getElementById('category-toggles');
    if (!wrap) return;
    wrap.innerHTML = CATEGORIES.map(cat =>
        `<button class="cat-btn ${cat.key === currentCategory ? 'active' : ''}"
             data-cat="${cat.key}" id="cat-${cat.key}">${cat.label}</button>`
    ).join('');

    wrap.addEventListener('click', e => {
        const btn = e.target.closest('.cat-btn');
        if (!btn) return;
        currentCategory = btn.dataset.cat;
        wrap.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderMenu();
    });
}

// ════════════════════════════════════════════════
// SIZE TOGGLES
// ════════════════════════════════════════════════
function renderSizes() {
    const wrap = document.getElementById('size-toggles');
    if (!wrap) return;
    wrap.innerHTML = SIZES.map(s =>
        `<button class="size-btn ${s.key === currentSize ? 'active' : ''}"
             data-size="${s.key}" id="size-${s.key}">
      ${s.icon} ${s.label}
    </button>`
    ).join('');

    wrap.addEventListener('click', e => {
        const btn = e.target.closest('.size-btn');
        if (!btn) return;
        currentSize = btn.dataset.size;
        wrap.querySelectorAll('.size-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderMenu();
    });
}

// ════════════════════════════════════════════════
// MENU RENDERING
// ════════════════════════════════════════════════
function renderMenu() {
    const grid = document.getElementById('menu-grid');
    if (!grid) return;
    let items = MENU_DATA;

    if (currentCategory !== 'all') {
        items = items.filter(it => it.category === currentCategory);
    }

    if (items.length === 0) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:40px 0;color:#888;font-size:0.9rem;">
      No items in this category.
    </div>`;
        return;
    }

    let html = '';
    let lastCat = '';

    items.forEach(item => {
        if (currentCategory === 'all' && item.category !== lastCat) {
            lastCat = item.category;
            const catLabel = CATEGORIES.find(c => c.key === lastCat);
            html += `<div class="category-label">${catLabel ? catLabel.label : lastCat}</div>`;
        }

        const price = item.prices[currentSize];
        const cartItem = cart.find(c => c.id === item.name + '-' + currentSize);
        const qty = cartItem ? cartItem.qty : 0;

        html += `
      <div class="menu-card ${qty > 0 ? 'in-cart' : ''}" id="card-${slugify(item.name)}">
        <div class="menu-card-img-wrap">
          <img src="${item.image}" alt="${item.name}" class="menu-card-img" loading="lazy">
        </div>
        <div class="menu-card-info">
          <div class="menu-card-header">
            <span class="veg-badge"></span>
            <span class="menu-card-name">${item.name}</span>
          </div>
          <div class="menu-card-desc">${item.description}</div>
          <div class="menu-card-bottom">
            ${price != null
                ? `<div class="menu-card-price">₹${price} <span class="gst">+ ${GST_PERCENT}% GST</span></div>`
                : `<div class="menu-card-price na">Not available in this size</div>`
            }
            ${price != null ? (
                qty === 0
                    ? `<button class="add-btn" onclick="addToCart('${escStr(item.name)}', '${currentSize}', ${price})">
                    + Add
                   </button>`
                    : `<div class="qty-controls">
                    <button class="qty-btn" onclick="changeQty('${escStr(item.name)}', '${currentSize}', -1)">−</button>
                    <span class="qty-count">${qty}</span>
                    <button class="qty-btn" onclick="changeQty('${escStr(item.name)}', '${currentSize}', 1)">+</button>
                   </div>`
            ) : ''}
          </div>
        </div>
      </div>
    `;
    });

    grid.innerHTML = html;
}

// ════════════════════════════════════════════════
// CART
// ════════════════════════════════════════════════
function addToCart(name, size, price) {
    const id = name + '-' + size;
    const sizeObj = SIZES.find(s => s.key === size);
    cart.push({ id, name, size, sizeLabel: sizeObj ? sizeObj.label : size, price, qty: 1 });
    renderMenu();
    updateOrderBar();
}

function changeQty(name, size, delta) {
    const id = name + '-' + size;
    const idx = cart.findIndex(c => c.id === id);
    if (idx === -1) return;
    cart[idx].qty += delta;
    if (cart[idx].qty <= 0) cart.splice(idx, 1);
    renderMenu();
    updateOrderBar();
}

function updateOrderBar() {
    const bar = document.getElementById('order-bar');
    const countEl = document.getElementById('order-count');
    const totalEl = document.getElementById('order-total');

    const totalItems = cart.reduce((s, c) => s + c.qty, 0);
    const subtotal = cart.reduce((s, c) => s + c.price * c.qty, 0);
    const gst = Math.round(subtotal * GST_PERCENT / 100);
    const grandTotal = subtotal + gst;

    if (totalItems > 0) {
        bar.classList.add('visible');
        countEl.textContent = `${totalItems} item${totalItems > 1 ? 's' : ''} · incl. GST`;
        totalEl.textContent = `₹${grandTotal}`;
    } else {
        bar.classList.remove('visible');
    }
}

// ════════════════════════════════════════════════
// WHATSAPP CONFIRM
// ════════════════════════════════════════════════
function openConfirmModal() {
    if (cart.length === 0) return;
    const modal = document.getElementById('confirm-modal');
    const summary = document.getElementById('modal-summary');

    const subtotal = cart.reduce((s, c) => s + c.price * c.qty, 0);
    const gst = Math.round(subtotal * GST_PERCENT / 100);
    const grandTotal = subtotal + gst;

    let html = '';
    cart.forEach(c => {
        html += `<div class="modal-summary-item">
      <span>${c.qty}× ${c.name} (${c.sizeLabel})</span>
      <span>₹${c.price * c.qty}</span>
    </div>`;
    });
    html += `<div class="modal-summary-item" style="opacity:0.6;">
    <span>Subtotal</span>
    <span>₹${subtotal}</span>
  </div>`;
    html += `<div class="modal-summary-item" style="opacity:0.6;">
    <span>GST (${GST_PERCENT}%)</span>
    <span>₹${gst}</span>
  </div>`;
    html += `<div class="modal-summary-item total">
    <span>Total (incl. GST)</span>
    <span>₹${grandTotal}</span>
  </div>`;

    summary.innerHTML = html;
    modal.classList.add('visible');
    setTimeout(() => document.getElementById('customer-name').focus(), 400);
}

function closeModal() {
    document.getElementById('confirm-modal').classList.remove('visible');
}

function sendToWhatsApp() {
    const name = document.getElementById('customer-name').value.trim();
    if (!name) {
        document.getElementById('customer-name').style.borderColor = '#e74c3c';
        document.getElementById('customer-name').placeholder = 'Please enter your name';
        return;
    }

    const subtotal = cart.reduce((s, c) => s + c.price * c.qty, 0);
    const gst = Math.round(subtotal * GST_PERCENT / 100);
    const grandTotal = subtotal + gst;
    const itemLines = cart.map(c =>
        `${c.qty}× ${c.name} (${c.sizeLabel}) — ₹${c.price * c.qty}`
    ).join('\n');

    const message = encodeURIComponent(
        `Hi! I'm *${name}*.\n\n` +
        `I'd like to order from The Pizza Slice 🍕\n` +
        `${itemLines}\n\n` +
        `Subtotal: ₹${subtotal}\nGST (${GST_PERCENT}%): ₹${gst}\n*Grand Total: ₹${grandTotal}*\n\n` +
        `I'm ready to pre-pay. Please send the QR code! 🙏`
    );

    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${message}`, '_blank');

    cart = [];
    updateOrderBar();
    renderMenu();
    closeModal();
}

// ════════════════════════════════════════════════
// UNLIMITED DEALS RENDERING
// ════════════════════════════════════════════════
function renderUnlimitedDeals() {
    const wrap = document.getElementById('unlimited-deals');
    if (!wrap) return;

    if (UNLIMITED_DEALS.length === 0) {
        wrap.innerHTML = '';
        return;
    }

    const cardsHtml = UNLIMITED_DEALS.map((deal, i) => `
    <div class="unlimited-card animate-in" style="animation-delay: ${i * 0.15}s">
      <span class="unlimited-badge">${deal.badge}</span>
      <div class="unlimited-content">
        <div class="unlimited-left">
          <div class="unlimited-tier">${deal.tier}</div>
          <div class="unlimited-title">Unlimited<br>Pizza Meal</div>
        </div>
        <div class="unlimited-right">
          <div class="unlimited-price">₹${deal.price}</div>
          <div class="unlimited-price-label">per person + ${deal.gst} GST</div>
        </div>
      </div>
      <ul class="unlimited-includes">
        ${deal.includes.map(inc => `<li>${inc}</li>`).join('')}
      </ul>
      <div class="unlimited-cta-wrap">
        <button class="unlimited-cta" onclick="reserveUnlimited('${escStr(deal.tier)}', ${deal.price})">
          Reserve Slot via WhatsApp →
        </button>
      </div>
    </div>
  `).join('');

    const rulesHtml = UNLIMITED_RULES.length > 0 ? `
    <div class="unlimited-rules-section">
      <p class="unlimited-rules-title">⚠️ Unlimited Meal Rules</p>
      <ul class="unlimited-rules-list">
        ${UNLIMITED_RULES.map(rule => `<li>${rule}</li>`).join('')}
      </ul>
    </div>
  ` : '';

    wrap.innerHTML = cardsHtml + rulesHtml;
}

function reserveUnlimited(tier, price) {
    const message = encodeURIComponent(
        `Hi! I'd like to reserve a spot for the *${tier}* (₹${price}/person + GST) 🍕\n\n` +
        `Please share timing availability and payment details! 🙏`
    );
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${message}`, '_blank');
}

// ════════════════════════════════════════════════
// SCROLL & ANIMATIONS
// ════════════════════════════════════════════════
function setupScrollEffects() {
    const scrollTopBtn = document.getElementById('scroll-top');

    window.addEventListener('scroll', () => {
        if (window.scrollY > 600) {
            scrollTopBtn.classList.add('visible');
        } else {
            scrollTopBtn.classList.remove('visible');
        }
    }, { passive: true });

    scrollTopBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('animate-in');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1 });

    document.querySelectorAll('.menu-card, .how-step').forEach(el => {
        observer.observe(el);
    });
}

// ════════════════════════════════════════════════
// HELPERS
// ════════════════════════════════════════════════
function slugify(str) {
    return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function escStr(str) {
    return str.replace(/'/g, "\\'");
}
