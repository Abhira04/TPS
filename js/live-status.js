// ═══════════════════════════════════════════════════════════
//  The Pizza Slice — Live Status (Google Sheets Powered)
//  Reads from the 'SITE_CONTROL' tab via googleSheets.js
//  Refreshes every 5 minutes
// ═══════════════════════════════════════════════════════════

const STATUS_REFRESH_MS = 5 * 60 * 1000;

document.addEventListener('DOMContentLoaded', () => {
    updateLiveStatus();
    setInterval(updateLiveStatus, STATUS_REFRESH_MS);
});

async function updateLiveStatus() {
    let statusData = null;

    try {
        // Fetch SITE_CONTROL tab as CSV with headers=0
        // (prevents Google from merging data rows into headers)
        const csvUrl =
            `https://docs.google.com/spreadsheets/d/${SHEET_ID}` +
            `/gviz/tq?tqx=out:csv&sheet=SITE_CONTROL&headers=0`;

        const res = await fetch(csvUrl);
        const text = await res.text();

        // Parse CSV into key-value pairs
        statusData = parseCSVToKeyValue(text);
        console.log('[LiveStatus] Parsed:', statusData);
    } catch (e) {
        console.warn('[LiveStatus] Fetch failed:', e.message);
    }

    // Fallback demo data
    if (!statusData || Object.keys(statusData).length === 0) {
        statusData = {
            'outlet status': 'open',
            'current wait': '0 mins',
            'crowd level': 'relaxed',
        };
    }

    // Normalize keys (lowercase)
    const data = {};
    Object.keys(statusData).forEach(k => {
        data[k.toLowerCase().trim()] = statusData[k];
    });

    // Extract values
    const outletStatus = (data['outlet status'] || 'open').toLowerCase();
    const waitText = data['current wait'] || '0 mins';
    const crowdLevel = (data['crowd level'] || 'relaxed').toLowerCase();
    const waitMins = parseInt(waitText) || 0;

    // Map crowd level to status color
    let vibeStatus = 'green'; // default
    if (crowdLevel.includes('rush') || crowdLevel.includes('busy') || crowdLevel.includes('moderate')) {
        vibeStatus = 'yellow';
    } else if (crowdLevel.includes('full') || crowdLevel.includes('packed') || crowdLevel.includes('high')) {
        vibeStatus = 'red';
    }

    // If outlet is closed
    if (outletStatus === 'closed' || outletStatus === 'close') {
        vibeStatus = 'red';
    }

    // ── Header Banner ──
    updateHeaderBanner(vibeStatus, outletStatus, waitMins, crowdLevel);

    // ── Outlet Status Banner ──
    updateOutletBanner(vibeStatus, outletStatus, crowdLevel, waitMins);

    // ── Venue Status Section ──
    updateVenueSection(vibeStatus, outletStatus, crowdLevel, waitMins);

    // ── Timestamp ──
    const updatedEl = document.getElementById('venue-updated');
    if (updatedEl) {
        const lastUpdated = data['last updated'] || '';
        const timeStr = lastUpdated || new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        updatedEl.innerHTML = `<span class="dot"></span> Live data · Updated ${timeStr}`;
    }
}

function updateHeaderBanner(status, outletStatus, waitMins, crowdLevel) {
    const dotEl = document.getElementById('header-status-dot');
    const textEl = document.getElementById('header-status-text');
    const timeEl = document.getElementById('header-updated');

    if (!dotEl || !textEl) return;

    const dotColors = { green: '#22c55e', yellow: '#eab308', red: '#ef4444' };
    dotEl.style.background = dotColors[status] || dotColors.green;

    // Build banner text
    let label = outletStatus.charAt(0).toUpperCase() + outletStatus.slice(1);
    let bannerText = `Live at 10 Number Stop · ${label}`;
    if (waitMins > 0) bannerText += ` · Wait: ~${waitMins} min`;

    textEl.textContent = bannerText;

    if (timeEl) {
        timeEl.textContent = '✓ Updated just now';
    }
}

function updateOutletBanner(vibeStatus, outletStatus, crowdLevel, waitMins) {
    const banner = document.getElementById('outlet-banner');
    const label = document.getElementById('outlet-label');
    const subtext = document.getElementById('outlet-subtext');
    if (!banner) return;

    // Determine banner state
    let state = 'open';
    let labelText = 'Open';
    let subText = 'Walk-ins welcome!';

    if (outletStatus === 'closed' || outletStatus === 'close') {
        state = 'closed';
        labelText = 'Closed';
        subText = 'See you tomorrow!';
    } else if (vibeStatus === 'yellow') {
        state = 'busy';
        labelText = 'Open — Getting Busy';
        subText = waitMins > 0 ? `~${waitMins} min wait` : 'Reserve to skip the queue';
    } else if (vibeStatus === 'red') {
        state = 'closed';
        labelText = 'Fully Packed';
        subText = waitMins > 0 ? `~${waitMins} min wait` : 'Try again soon';
    } else {
        subText = waitMins > 0 ? `~${waitMins} min wait` : 'Walk-ins welcome!';
    }

    banner.className = 'outlet-banner ' + state;
    if (label) label.textContent = labelText;
    if (subtext) subtext.textContent = subText;
}

function updateVenueSection(status, outletStatus, crowdLevel, waitMins) {
    // Wait time card — uses venue-wait-time and venue-wait-badge
    const waitTimeEl = document.getElementById('venue-wait-time');
    const waitBadgeEl = document.getElementById('venue-wait-badge');

    if (waitTimeEl) {
        waitTimeEl.innerHTML = waitMins > 0
            ? `~${waitMins} min <span>estimated</span>`
            : `No wait <span>walk right in!</span>`;
    }

    if (waitBadgeEl) {
        const badgeMap = {
            green: { text: '🟢 Short Wait', cls: 'low' },
            yellow: { text: '🟡 Moderate Wait', cls: 'medium' },
            red: { text: '🔴 Long Wait', cls: 'high' },
        };
        const b = badgeMap[status] || badgeMap.green;
        waitBadgeEl.textContent = waitMins === 0 ? '🟢 No Wait' : b.text;
        waitBadgeEl.className = 'wait-badge ' + (waitMins === 0 ? 'low' : b.cls);
    }

    // Crowd level card — uses venue-crowd-text, venue-crowd-bar, venue-crowd-slots
    const crowdTextEl = document.getElementById('venue-crowd-text');
    const crowdBarEl = document.getElementById('venue-crowd-bar');
    const crowdSlotsEl = document.getElementById('venue-crowd-slots');

    if (crowdTextEl) {
        const levels = {
            green: { text: 'Relaxed', class: 'low' },
            yellow: { text: 'Getting Busy', class: 'medium' },
            red: { text: 'Packed', class: 'high' },
        };
        const level = levels[status] || levels.green;
        crowdTextEl.textContent = level.text;
        crowdTextEl.className = 'crowd-level-text ' + level.class;
    }

    if (crowdBarEl) {
        crowdBarEl.className = 'crowd-bar ' + (status === 'red' ? 'high' : status === 'yellow' ? 'medium' : 'low');
    }

    if (crowdSlotsEl) {
        const msgs = {
            green: '<strong>Plenty of seats available</strong> — pre-order to skip the queue!',
            yellow: '<strong>A few seats left</strong> — reserve now!',
            red: '<strong>Very limited availability</strong> — try again soon.',
        };
        crowdSlotsEl.innerHTML = msgs[status] || msgs.green;
    }
}

// ─────────────────────────────────────────────
//  CSV Parser — handles the SITE_CONTROL format
//  First column = setting name, second = value
// ─────────────────────────────────────────────
function parseCSVToKeyValue(csvText) {
    const result = {};
    const lines = csvText.trim().split('\n');

    lines.forEach(line => {
        // Parse CSV respecting quotes
        const cells = parseCSVLine(line);
        if (cells.length >= 2) {
            const key = cells[0].trim();
            const val = cells[1].trim();
            if (key && !key.toLowerCase().startsWith('column')) {
                result[key] = val;
            }
        }
    });

    return result;
}

function parseCSVLine(line) {
    const cells = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === ',' && !inQuotes) {
            cells.push(current);
            current = '';
        } else {
            current += ch;
        }
    }
    cells.push(current);
    return cells;
}
