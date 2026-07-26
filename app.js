const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const todayISO = () => new Date().toISOString().slice(0, 10);

let products = load('pharmacy_products', []);
let sales = load('pharmacy_sales', []);

const els = {
  productForm: document.getElementById('productForm'),
  saleForm: document.getElementById('saleForm'),
  inventoryTable: document.getElementById('inventoryTable'),
  salesTable: document.getElementById('salesTable'),
  skuList: document.getElementById('skuList'),
  importStatus: document.getElementById('importStatus'),
  inventorySearch: document.getElementById('inventorySearch'),
  inventoryCsv: document.getElementById('inventoryCsv'),
  salesCsv: document.getElementById('salesCsv'),
  inventoryImportMode: document.getElementById('inventoryImportMode'),
  reportDate: document.getElementById('reportDate'),
  saleDate: document.getElementById('saleDate'),
};

els.saleDate.value = todayISO();
els.reportDate.value = todayISO();

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; }
  catch { return fallback; }
}

function save() {
  localStorage.setItem('pharmacy_products', JSON.stringify(products));
  localStorage.setItem('pharmacy_sales', JSON.stringify(sales));
}

function normalizeSku(sku) { return String(sku || '').trim().toUpperCase(); }
function num(value) { return Number(String(value ?? '').replace(/,/g, '')) || 0; }
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function parseCsv(text) {
  const rows = [];
  let current = '', row = [], quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && quoted && next === '"') { current += '"'; i++; continue; }
    if (char === '"') { quoted = !quoted; continue; }
    if (char === ',' && !quoted) { row.push(current.trim()); current = ''; continue; }
    if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') i++;
      row.push(current.trim());
      if (row.some(cell => cell !== '')) rows.push(row);
      current = ''; row = [];
      continue;
    }
    current += char;
  }
  row.push(current.trim());
  if (row.some(cell => cell !== '')) rows.push(row);
  return rows;
}

function csvEscape(value) {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function makeCsv(headers, rows) {
  return [headers.join(','), ...rows.map(row => headers.map(h => csvEscape(row[h])).join(','))].join('\n');
}

function download(filename, content) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function productFromForm() {
  return {
    sku: normalizeSku(document.getElementById('sku').value),
    name: document.getElementById('name').value.trim(),
    category: document.getElementById('category').value.trim(),
    unit: document.getElementById('unit').value.trim(),
    cost: num(document.getElementById('cost').value),
    price: num(document.getElementById('price').value),
    stock: Math.max(0, Math.floor(num(document.getElementById('stock').value))),
    minStock: Math.max(0, Math.floor(num(document.getElementById('minStock').value))),
    expiry: document.getElementById('expiry').value,
    supplier: document.getElementById('supplier').value.trim(),
  };
}

function fillProductForm(product) {
  document.getElementById('sku').value = product.sku;
  document.getElementById('name').value = product.name;
  document.getElementById('category').value = product.category || '';
  document.getElementById('unit').value = product.unit || '';
  document.getElementById('cost').value = product.cost || 0;
  document.getElementById('price').value = product.price || 0;
  document.getElementById('stock').value = product.stock || 0;
  document.getElementById('minStock').value = product.minStock || 0;
  document.getElementById('expiry').value = product.expiry || '';
  document.getElementById('supplier').value = product.supplier || '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function upsertProduct(product) {
  const index = products.findIndex(p => p.sku === product.sku);
  if (index >= 0) products[index] = { ...products[index], ...product };
  else products.push(product);
}

els.productForm.addEventListener('submit', event => {
  event.preventDefault();
  const product = productFromForm();
  if (!product.sku || !product.name) return alert('SKU and product name are required.');
  upsertProduct(product);
  save();
  els.productForm.reset();
  render();
});

document.getElementById('resetProductFormBtn').addEventListener('click', () => els.productForm.reset());

els.saleForm.addEventListener('submit', event => {
  event.preventDefault();
  const sku = normalizeSku(document.getElementById('saleSku').value);
  const product = products.find(p => p.sku === sku);
  if (!product) return alert('Product SKU not found. Add it to inventory first.');
  const qty = Math.max(1, Math.floor(num(document.getElementById('saleQty').value)));
  if (qty > product.stock && !confirm(`Only ${product.stock} in stock. Continue and allow negative stock?`)) return;
  const unitPrice = document.getElementById('salePrice').value === '' ? product.price : num(document.getElementById('salePrice').value);
  addSale({ date: document.getElementById('saleDate').value, sku, qty, unitPrice, notes: 'Manual sale' });
  els.saleForm.reset();
  els.saleDate.value = todayISO();
  save();
  render();
});

function addSale({ date, sku, qty, unitPrice, notes }) {
  const product = products.find(p => p.sku === normalizeSku(sku));
  if (!product) throw new Error(`SKU not found: ${sku}`);
  const quantity = Math.max(1, Math.floor(num(qty)));
  const price = unitPrice === undefined || unitPrice === '' ? product.price : num(unitPrice);
  product.stock = Math.floor(num(product.stock) - quantity);
  sales.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    date: date || todayISO(),
    sku: product.sku,
    name: product.name,
    qty: quantity,
    unitPrice: price,
    saleTotal: price * quantity,
    unitCost: product.cost,
    costTotal: product.cost * quantity,
    profit: (price - product.cost) * quantity,
    notes: notes || '',
    createdAt: new Date().toISOString(),
  });
}

function undoSale(id) {
  const sale = sales.find(s => s.id === id);
  if (!sale) return;
  const product = products.find(p => p.sku === sale.sku);
  if (product) product.stock += sale.qty;
  sales = sales.filter(s => s.id !== id);
  save();
  render();
}

function deleteProduct(sku) {
  if (!confirm('Delete this product from inventory? Sales history will remain.')) return;
  products = products.filter(p => p.sku !== sku);
  save();
  render();
}

function statusFor(product) {
  if (product.expiry && product.expiry < todayISO()) return '<span class="badge expired">Expired</span>';
  if (num(product.stock) <= num(product.minStock)) return '<span class="badge low">Low stock</span>';
  return '<span class="badge ok">OK</span>';
}

function render() {
  const q = els.inventorySearch.value.trim().toLowerCase();
  const filtered = products.filter(p => [p.sku, p.name, p.category, p.supplier].join(' ').toLowerCase().includes(q));
  els.inventoryTable.innerHTML = filtered.map(p => `
    <tr>
      <td><strong>${escapeHtml(p.sku)}</strong><br>${statusFor(p)}</td>
      <td>${escapeHtml(p.name)}<br><small>${escapeHtml(p.unit || '')}</small></td>
      <td>${escapeHtml(p.category || '')}</td>
      <td>${num(p.stock)}</td>
      <td>${peso.format(num(p.cost))}</td>
      <td>${peso.format(num(p.price))}</td>
      <td>${peso.format(num(p.stock) * num(p.cost))}</td>
      <td>${escapeHtml(p.expiry || '')}</td>
      <td class="row-actions">
        <button class="small-btn" onclick='fillProductForm(${JSON.stringify(p).replace(/'/g, '&#39;')})'>Edit</button>
        <button class="small-btn danger" onclick="deleteProduct('${escapeHtml(p.sku)}')">Delete</button>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="9">No products yet. Add a product or upload an inventory CSV.</td></tr>';

  els.salesTable.innerHTML = sales.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100).map(s => `
    <tr>
      <td>${escapeHtml(s.date)}</td>
      <td>${escapeHtml(s.sku)}</td>
      <td>${escapeHtml(s.name)}</td>
      <td>${num(s.qty)}</td>
      <td>${peso.format(num(s.saleTotal))}</td>
      <td>${peso.format(num(s.costTotal))}</td>
      <td>${peso.format(num(s.profit))}</td>
      <td><button class="small-btn danger" onclick="undoSale('${s.id}')">Undo</button></td>
    </tr>
  `).join('') || '<tr><td colspan="8">No sales recorded yet.</td></tr>';

  els.skuList.innerHTML = products.map(p => `<option value="${escapeHtml(p.sku)}">${escapeHtml(p.name)}</option>`).join('');
  updateSummaries();
}

function updateSummaries() {
  const inventoryCost = products.reduce((sum, p) => sum + num(p.stock) * num(p.cost), 0);
  const inventorySelling = products.reduce((sum, p) => sum + num(p.stock) * num(p.price), 0);
  const lowStock = products.filter(p => num(p.stock) <= num(p.minStock)).length;
  const today = todayISO();
  const todaySales = sales.filter(s => s.date === today).reduce((sum, s) => sum + num(s.saleTotal), 0);
  const todayProfit = sales.filter(s => s.date === today).reduce((sum, s) => sum + num(s.profit), 0);

  document.getElementById('inventoryCostValue').textContent = peso.format(inventoryCost);
  document.getElementById('inventorySellingValue').textContent = peso.format(inventorySelling);
  document.getElementById('todaySalesValue').textContent = peso.format(todaySales);
  document.getElementById('todayProfitValue').textContent = `Profit: ${peso.format(todayProfit)}`;
  document.getElementById('lowStockCount').textContent = lowStock;

  const reportDate = els.reportDate.value || today;
  const reportRows = sales.filter(s => s.date === reportDate);
  const reportSales = reportRows.reduce((sum, s) => sum + num(s.saleTotal), 0);
  const reportCost = reportRows.reduce((sum, s) => sum + num(s.costTotal), 0);
  const reportProfit = reportRows.reduce((sum, s) => sum + num(s.profit), 0);
  document.getElementById('reportSales').textContent = peso.format(reportSales);
  document.getElementById('reportCost').textContent = peso.format(reportCost);
  document.getElementById('reportProfit').textContent = peso.format(reportProfit);
}

function importInventoryCsv(text, mode) {
  const rows = parseCsv(text);
  const headers = rows.shift().map(h => h.trim().toLowerCase());
  const get = (row, names) => {
    const index = headers.findIndex(h => names.includes(h));
    return index >= 0 ? row[index] : '';
  };
  const imported = rows.map(row => ({
    sku: normalizeSku(get(row, ['sku', 'code', 'product code'])),
    name: get(row, ['name', 'product name', 'description']).trim(),
    category: get(row, ['category']).trim(),
    unit: get(row, ['unit']).trim(),
    cost: num(get(row, ['cost', 'purchase cost', 'unit cost'])),
    price: num(get(row, ['price', 'selling price', 'srp'])),
    stock: Math.floor(num(get(row, ['stock', 'qty', 'quantity', 'current stock']))),
    minStock: Math.floor(num(get(row, ['minstock', 'min stock', 'minimum stock', 'reorder level']))),
    expiry: get(row, ['expiry', 'expiry date', 'expiration']).trim(),
    supplier: get(row, ['supplier']).trim(),
  })).filter(p => p.sku && p.name);

  if (mode === 'replace') {
    products = imported;
  } else if (mode === 'addStock') {
    imported.forEach(item => {
      const existing = products.find(p => p.sku === item.sku);
      if (existing) {
        existing.stock = Math.floor(num(existing.stock) + num(item.stock));
        Object.assign(existing, { ...item, stock: existing.stock });
      } else products.push(item);
    });
  } else {
    imported.forEach(upsertProduct);
  }
  save();
  render();
  return imported.length;
}

function importSalesCsv(text) {
  const rows = parseCsv(text);
  const headers = rows.shift().map(h => h.trim().toLowerCase());
  const get = (row, names) => {
    const index = headers.findIndex(h => names.includes(h));
    return index >= 0 ? row[index] : '';
  };
  let success = 0;
  const failed = [];
  rows.forEach((row, i) => {
    try {
      const sku = normalizeSku(get(row, ['sku', 'code', 'product code']));
      const qty = Math.max(1, Math.floor(num(get(row, ['quantity', 'qty']))));
      const unitPriceRaw = get(row, ['unitprice', 'unit price', 'price', 'selling price']);
      addSale({
        date: get(row, ['date', 'sale date']) || todayISO(),
        sku,
        qty,
        unitPrice: unitPriceRaw === '' ? undefined : num(unitPriceRaw),
        notes: get(row, ['notes', 'note']),
      });
      success++;
    } catch (error) {
      failed.push(`Row ${i + 2}: ${error.message}`);
    }
  });
  save();
  render();
  return { success, failed };
}

els.inventoryCsv.addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  const count = importInventoryCsv(await file.text(), els.inventoryImportMode.value);
  els.importStatus.textContent = `Imported ${count} inventory rows.`;
  event.target.value = '';
});

els.salesCsv.addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  const result = importSalesCsv(await file.text());
  els.importStatus.textContent = `Imported ${result.success} sales rows.${result.failed.length ? ' Some failed: ' + result.failed.join('; ') : ''}`;
  event.target.value = '';
});

els.inventorySearch.addEventListener('input', render);
els.reportDate.addEventListener('change', updateSummaries);

document.getElementById('exportInventoryBtn').addEventListener('click', () => {
  const headers = ['SKU', 'Name', 'Category', 'Unit', 'Cost', 'Price', 'Stock', 'MinStock', 'Expiry', 'Supplier'];
  download(`inventory-${todayISO()}.csv`, makeCsv(headers, products.map(p => ({
    SKU: p.sku, Name: p.name, Category: p.category, Unit: p.unit, Cost: p.cost, Price: p.price, Stock: p.stock, MinStock: p.minStock, Expiry: p.expiry, Supplier: p.supplier
  }))));
});

document.getElementById('exportSalesBtn').addEventListener('click', () => {
  const headers = ['Date', 'SKU', 'Product', 'Quantity', 'UnitPrice', 'SaleTotal', 'UnitCost', 'CostTotal', 'Profit', 'Notes'];
  download(`sales-${todayISO()}.csv`, makeCsv(headers, sales.map(s => ({
    Date: s.date, SKU: s.sku, Product: s.name, Quantity: s.qty, UnitPrice: s.unitPrice, SaleTotal: s.saleTotal, UnitCost: s.unitCost, CostTotal: s.costTotal, Profit: s.profit, Notes: s.notes
  }))));
});

document.getElementById('exportDailyReportBtn').addEventListener('click', () => {
  const date = els.reportDate.value || todayISO();
  const rows = sales.filter(s => s.date === date);
  const headers = ['Date', 'SKU', 'Product', 'Quantity', 'UnitPrice', 'SaleTotal', 'UnitCost', 'CostTotal', 'Profit', 'Notes'];
  download(`daily-sales-${date}.csv`, makeCsv(headers, rows.map(s => ({
    Date: s.date, SKU: s.sku, Product: s.name, Quantity: s.qty, UnitPrice: s.unitPrice, SaleTotal: s.saleTotal, UnitCost: s.unitCost, CostTotal: s.costTotal, Profit: s.profit, Notes: s.notes
  }))));
});

document.getElementById('downloadInventoryTemplateBtn').addEventListener('click', () => {
  download('inventory-template.csv', `SKU,Name,Category,Unit,Cost,Price,Stock,MinStock,Expiry,Supplier\nPARA500,Paracetamol 500 mg,Analgesic,tab,0.80,2.00,100,20,2027-12-31,Sample Supplier\nCET10,Cetirizine 10 mg,Antihistamine,tab,1.20,3.00,80,15,2027-10-31,Sample Supplier`);
});

document.getElementById('downloadSalesTemplateBtn').addEventListener('click', () => {
  download('sales-template.csv', `Date,SKU,Quantity,UnitPrice,Notes\n${todayISO()},PARA500,2,2.00,Walk-in sale\n${todayISO()},CET10,1,,Price from product master`);
});

document.getElementById('clearDataBtn').addEventListener('click', () => {
  if (!confirm('This will delete all local inventory and sales data in this browser. Export backups first. Continue?')) return;
  products = [];
  sales = [];
  save();
  render();
});

// Seed sample data for first-time users.
if (!localStorage.getItem('pharmacy_products') && products.length === 0) {
  products = [
    { sku: 'PARA500', name: 'Paracetamol 500 mg', category: 'Analgesic', unit: 'tab', cost: 0.8, price: 2, stock: 100, minStock: 20, expiry: '2027-12-31', supplier: 'Sample Supplier' },
    { sku: 'CET10', name: 'Cetirizine 10 mg', category: 'Antihistamine', unit: 'tab', cost: 1.2, price: 3, stock: 80, minStock: 15, expiry: '2027-10-31', supplier: 'Sample Supplier' },
    { sku: 'AMOX500', name: 'Amoxicillin 500 mg', category: 'Antibiotic', unit: 'cap', cost: 4, price: 6, stock: 50, minStock: 10, expiry: '2027-08-31', supplier: 'Sample Supplier' },
  ];
  save();
}

render();
