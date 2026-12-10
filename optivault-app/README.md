# OptiVault — Optical Shop OLTP Management System

**Course:** CS 341 Database Systems (Fall 2026)  
**Stack:** PostgreSQL 18 + Node.js / Express (`pg`) + React.js (Vite)

## Quick Start (Windows)

### 1. Initialize PostgreSQL Database
Option A — Run the automated setup script in PowerShell:
```powershell
.\setup_db.ps1
```
Option B — Run manually in `psql` or pgAdmin 4:
1. Create a database named `optivault_db`.
2. Execute `database/optical_shop_database.sql` against `optivault_db`.
3. Update `DB_PASSWORD` in `.env` with your PostgreSQL `postgres` password.

### 2. Install & Run the Application
```powershell
npm install
cd client
npm install
npm run build
cd ..
npm start
```
Then open **http://localhost:3000** in your browser.

## Database Highlights
- **8 Entities (3NF):** `suppliers`, `products`, `lens_types`, `customers`, `prescriptions`, `employees`, `orders`, `order_items`
- **3 Triggers:**
  - `trg_validate_order_item`: Validates stock, blocks lenses on cases, enforces prescription ownership for Rx lenses, and snapshots prices.
  - `trg_sync_inventory_and_order_total`: Auto-deducts/restores stock and recalculates `orders.total_amount` & `payment_status`.
  - `trg_restore_stock_on_cancel`: Restores product & lens stock when an order is marked `Cancelled`.
- **3 Stored Procedures:** `sp_record_payment`, `sp_restock_product`, `sp_update_order_status`
- **3 Views:** `v_order_summary`, `v_low_stock_inventory`, `v_customer_prescription_history`
