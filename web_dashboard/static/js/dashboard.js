document.addEventListener('DOMContentLoaded', () => {
    loadFilterOptions();
    refreshDashboard();

    ['cityFilter', 'marketFilter', 'categoryFilter', 'dateFilter'].forEach(id => {
        document.getElementById(id).addEventListener('change', refreshDashboard);
    });
    document.getElementById('itemSearch').addEventListener('input', renderItems);
});

let items = [];
let priceTrendChart;

function getFilters() {
    const params = new URLSearchParams();
    const filters = {
        city: document.getElementById('cityFilter').value,
        market: document.getElementById('marketFilter').value,
        category: document.getElementById('categoryFilter').value,
        date: document.getElementById('dateFilter').value
    };

    Object.entries(filters).forEach(([key, value]) => {
        if (value) params.set(key, value);
    });
    return params.toString() ? `?${params.toString()}` : '';
}

async function fetchJson(endpoint) {
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    return response.json();
}

async function loadFilterOptions() {
    try {
        const data = await fetchJson('/api/filters');
        fillSelect('cityFilter', data.cities, 'All Cities');
        fillSelect('marketFilter', data.markets, 'All Markets');
        fillSelect('categoryFilter', data.categories, 'All Categories');
        fillSelect('dateFilter', data.dates, 'All Dates');
    } catch (error) {
        showError(error.message);
    }
}

function fillSelect(id, values, firstLabel) {
    const select = document.getElementById(id);
    const selectedValue = select.value;
    select.innerHTML = `<option value="">${firstLabel}</option>`;
    values.forEach(value => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        select.appendChild(option);
    });
    select.value = values.includes(selectedValue) ? selectedValue : '';
}

async function refreshDashboard() {
    const query = getFilters();
    try {
        const [summary, trend, markets, priceData] = await Promise.all([
            fetchJson(`/api/summary${query}`),
            fetchJson(`/api/price-trend${query}`),
            fetchJson(`/api/market-averages${query}`),
            fetchJson(`/api/prices${query}`)
        ]);
        updateSummary(summary);
        updateTrend(trend);
        updateMarketAverages(markets);
        items = priceData;
        renderItems();
    } catch (error) {
        showError(error.message);
    }
}

function updateSummary(summary) {
    document.getElementById('kpiOverallAverage').textContent = formatCurrency(summary.overall_average_price);
    document.getElementById('kpiOverallAverageLabel').textContent = summary.currency || 'PHP';
    document.getElementById('kpiTotalMarkets').textContent = summary.total_markets;
    document.getElementById('kpiTotalItems').textContent = summary.total_items;
    document.getElementById('kpiTotalRecords').textContent = summary.total_price_records;
}

function updateTrend(trend) {
    const canvas = document.getElementById('priceTrendChart');
    if (priceTrendChart) priceTrendChart.destroy();
    priceTrendChart = new Chart(canvas, {
        type: 'line',
        data: {
            labels: trend.labels,
            datasets: [{
                label: 'Average Price (PHP)',
                data: trend.prices,
                borderColor: '#4a7c59',
                backgroundColor: 'rgba(74, 124, 89, 0.12)',
                fill: true,
                tension: 0.3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: { title: { display: true, text: 'Scraped Date' } },
                y: { title: { display: true, text: 'Average Price (PHP)' }, beginAtZero: true }
            }
        }
    });
}

function updateMarketAverages(markets) {
    const body = document.getElementById('marketAveragesBody');
    body.innerHTML = markets.length ? markets.map(market => `
        <tr><td>${escapeHtml(market.market_name)}</td>
        <td>${formatCurrency(market.average_price)}</td>
        <td>${market.price_count}</td></tr>`).join('')
        : '<tr><td colspan="3" class="loading">No data available</td></tr>';
}

function renderItems() {
    const search = document.getElementById('itemSearch').value.toLowerCase();
    const visibleItems = items.filter(item => item.item_name.toLowerCase().includes(search));
    const body = document.getElementById('itemsBody');
    body.innerHTML = visibleItems.length ? visibleItems.map(item => `
        <tr><td>${escapeHtml(item.item_name)}</td>
        <td>${escapeHtml(item.specification || 'N/A')}</td>
        <td>${escapeHtml(item.category_name)}</td>
        <td>${escapeHtml(item.city_name)}</td>
        <td>${escapeHtml(item.market_name)}</td>
        <td>${item.price_date}</td>
        <td>${formatCurrency(item.price_average)}</td>
        <td>${escapeHtml(item.currency || 'PHP')}</td></tr>`).join('')
        : '<tr><td colspan="8" class="loading">No records found</td></tr>';
}

function formatCurrency(value) {
    return value === null || value === undefined
        ? 'N/A'
        : `₱${Number(value).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function escapeHtml(value) {
    return String(value).replace(/[&<>'"]/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[character]));
}

function showError(message) {
    console.error(message);
}