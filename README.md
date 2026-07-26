# Pharmacy Inventory & Sales Tracker

A lightweight browser-based app for a small community pharmacy. It tracks product inventory, daily sales, low-stock items, total inventory value, and profit based on purchase cost vs selling price.

## Features

- Add and edit products
- Record daily sales
- Automatically deduct stock when a sale is recorded
- Import inventory by CSV
- Import sales by CSV
- Export inventory CSV
- Export sales CSV
- Export daily sales report CSV
- See total inventory cost value and total selling value
- See today's sales and estimated gross profit
- Low-stock warnings
- Expiry warning for expired items
- Stores data locally in the browser using localStorage

## Important limitation

This first version is designed for GitHub Pages and does not use a server or database. Data is saved only in the browser/device you use. Export backups regularly.

For a real multi-user pharmacy system later, upgrade to a backend database such as Supabase, Firebase, or PostgreSQL.

## How to put this on GitHub Pages

1. Create a new GitHub repository, for example `pharmacy-inventory-tracker`.
2. Upload these files:
   - `index.html`
   - `styles.css`
   - `app.js`
   - `README.md`
   - `inventory-template.csv`
   - `sales-template.csv`
3. Go to repository **Settings**.
4. Open **Pages**.
5. Under **Build and deployment**, choose **Deploy from a branch**.
6. Select branch `main` and folder `/root`.
7. Save. GitHub will give you a public app link.

## Inventory CSV format

Use this header:

```csv
SKU,Name,Category,Unit,Cost,Price,Stock,MinStock,Expiry,Supplier
```

Example:

```csv
PARA500,Paracetamol 500 mg,Analgesic,tab,0.80,2.00,100,20,2027-12-31,Sample Supplier
```

Inventory import modes:

- **Update/Add by SKU**: if SKU exists, product details and stock are updated. If SKU does not exist, it is added.
- **Add stock by SKU**: stock in the CSV is added to current stock.
- **Replace all inventory**: current inventory is erased and replaced with the CSV.

## Sales CSV format

Use this header:

```csv
Date,SKU,Quantity,UnitPrice,Notes
```

Example:

```csv
2026-07-25,PARA500,2,2.00,Walk-in sale
```

When a sales CSV is uploaded, stock is deducted automatically. If `UnitPrice` is blank, the app uses the product's selling price.

## Suggested next upgrades

- Login and cloud database
- Barcode scanner support
- Supplier purchase order tracking
- Expiry report by month
- BIR-friendly inventory export
- Employee account with limited access
- Multi-branch support
