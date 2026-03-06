// ═══════════════════════════════════════════════════════════
//  Google Sheets CMS — Fetch & Parse Library
//  Reads public Google Sheets via the Visualization API
//
//  Sheet Tabs:
//    MENU_MASTER     → Category, Item Name, Slice, S (7"), M (10"), L (14")
//    UNLIMITED_MEALS → Meal Type, Price (₹), Includes
//    ADD_ONS         → Item, Slice, S (7"), M (10"), L (14")
//    SITE_CONTROLS   → key, value  (optional)
//    status          → key, value, note  (optional)
// ═══════════════════════════════════════════════════════════

const SHEET_ID = '1gXkFW7WNqJ3jghlhdLwFGLpUflWAAHk0eenQG0tE0cw';

const CACHE_MS = 5 * 60 * 1000;
const _cache = {};

// ─────────────────────────────────────────────
//  Core Fetcher
//  NOTE: Google Sheets may return headers as
//  col.label OR as the first data row, depending
//  on whether headers are frozen. We handle both.
// ─────────────────────────────────────────────
async function fetchSheet(sheetName) {
    if (_cache[sheetName] && Date.now() - _cache[sheetName].ts < CACHE_MS) {
        return _cache[sheetName].data;
    }

    const url =
        `https://docs.google.com/spreadsheets/d/${SHEET_ID}` +
        `/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}&headers=1`;

    try {
        const res = await fetch(url);
        const text = await res.text();
        const match = text.match(/google\.visualization\.Query\.setResponse\((.+)\);?\s*$/);
        if (!match) throw new Error('Parse error');

        const { table } = JSON.parse(match[1]);

        // Try to get headers from col labels first
        let headers = table.cols.map(c => (c.label || '').trim());
        let dataRows = table.rows || [];

        // If headers are all empty, use first data row as headers
        if (headers.every(h => h === '')) {
            if (dataRows.length > 0) {
                headers = dataRows[0].c.map(cell =>
                    cell && cell.v != null ? String(cell.v).trim() : ''
                );
                dataRows = dataRows.slice(1); // Remove header row from data
            }
        }

        const rows = dataRows.map(row => {
            const obj = {};
            (row.c || []).forEach((cell, i) => {
                if (headers[i]) {
                    obj[headers[i]] = cell && cell.v != null ? String(cell.v) : '';
                }
            });
            return obj;
        });

        _cache[sheetName] = { data: rows, ts: Date.now() };
        console.log(`[CMS] ✓ Loaded "${sheetName}" — ${rows.length} rows`);
        return rows;
    } catch (err) {
        console.warn(`[CMS] ✗ Failed to fetch "${sheetName}":`, err.message);
        return _cache[sheetName] ? _cache[sheetName].data : [];
    }
}

// ─────────────────────────────────────────────
//  MENU_MASTER
//  Columns: Category | Item Name | Slice | S (7") | M (10") | L (14") | Image URL
//  "Item Name" may have MULTIPLE comma-separated items
// ─────────────────────────────────────────────
const CAT_IMAGES = {
    margherita: 'https://images.unsplash.com/photo-1573821663912-569905455b1c?w=400&q=80',
    classic: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=400&q=80',
    premium: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=400&q=80',
    exclusive: 'https://images.unsplash.com/photo-1590947132387-155cc02f3212?w=400&q=80',
    'single topping': 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=400&q=80',
    'double topping': 'https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?w=400&q=80',
    default: 'https://images.unsplash.com/photo-1534308944599-22a84949be57?w=400&q=80'
};

async function fetchMenuMaster() {
    const rows = await fetchSheet('MENU_MASTER');
    const items = [];

    rows.forEach(r => {
        const category = (r['Category'] || '').trim();
        const nameField = (r['Item Name'] || '').trim();
        if (!nameField || !category) return;

        const catKey = category.toLowerCase();
        const fallbackImg = CAT_IMAGES[catKey] || CAT_IMAGES.default;
        const imageUrl = (r['Image URL'] || '').trim() || fallbackImg;

        const names = nameField.split(',').map(n => n.trim()).filter(Boolean);

        names.forEach(name => {
            items.push({
                name,
                category: catKey,
                description: '',
                image: imageUrl,
                prices: {
                    slice: parsePrice(r['Slice']),
                    solo: parsePrice(r['S (7")']),
                    duo: parsePrice(r['M (10")']),
                    feast: parsePrice(r['L (14")']),
                }
            });
        });
    });

    console.log(`[CMS] Menu items parsed: ${items.length}`);
    return items;
}

// ─────────────────────────────────────────────
//  UNLIMITED_MEALS
//  Columns: Meal Type | Price (₹) | Includes
// ─────────────────────────────────────────────
async function fetchUnlimitedMeals() {
    const rows = await fetchSheet('UNLIMITED_MEALS');
    const badges = ['⭐ Best Value', '🌟 Premium'];

    return rows.map((r, i) => ({
        tier: (r['Meal Type'] || '').trim(),
        badge: badges[i] || '',
        price: parsePrice(r['Price (₹)']) || 0,
        gst: '5%',
        includes: r['Includes']
            ? r['Includes'].split(',').map(s => s.trim()).filter(Boolean)
            : [],
    }));
}

// ─────────────────────────────────────────────
//  ADD_ONS
//  Columns: Item | Slice | S (7") | M (10") | L (14")
// ─────────────────────────────────────────────
async function fetchAddOns() {
    const rows = await fetchSheet('ADD_ONS');
    return rows.map(r => ({
        name: (r['Item'] || '').trim(),
        prices: {
            slice: parsePrice(r['Slice']),
            solo: parsePrice(r['S (7")']),
            duo: parsePrice(r['M (10")']),
            feast: parsePrice(r['L (14")']),
        },
    }));
}

// ─────────────────────────────────────────────
//  SITE_CONTROLS  (key → value)
// ─────────────────────────────────────────────
async function fetchSiteControls() {
    try {
        const rows = await fetchSheet('SITE_CONTROLS');
        if (rows.length === 0) return {};
        // Check if it has proper key/value structure
        const first = rows[0];
        if (!first.hasOwnProperty('key') && !first.hasOwnProperty('Key')) return {};
        const config = {};
        rows.forEach(r => {
            const k = (r['key'] || r['Key'] || '').trim();
            const v = (r['value'] || r['Value'] || '').trim();
            if (k) config[k] = v;
        });
        return config;
    } catch (e) {
        return {};
    }
}

// ─────────────────────────────────────────────
//  STATUS  (key → value)
// ─────────────────────────────────────────────
async function fetchStatus() {
    try {
        const rows = await fetchSheet('status');
        if (rows.length === 0) return null;
        const first = rows[0];
        if (!first.hasOwnProperty('key') && !first.hasOwnProperty('Key')) return null;
        const status = {};
        rows.forEach(r => {
            const k = (r['key'] || r['Key'] || '').trim();
            const v = (r['value'] || r['Value'] || '').trim();
            if (k) status[k] = v;
        });
        return status;
    } catch (e) {
        return null;
    }
}

// ─────────────────────────────────────────────
//  Helpers
// ─────────────────────────────────────────────
function parsePrice(val) {
    if (val == null || val === '' || val === '-') return null;
    const n = Number(String(val).replace(/[^\d.]/g, ''));
    return isNaN(n) || n === 0 ? null : n;
}

function clearSheetCache(sheetName) {
    if (sheetName) delete _cache[sheetName];
    else Object.keys(_cache).forEach(k => delete _cache[k]);
}
