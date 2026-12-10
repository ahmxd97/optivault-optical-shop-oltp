# OptiVault — Optical Shop OLTP Management System

**Course:** CS 341 Database Systems (Fall 2026)  
**Tech Stack:** PostgreSQL 18 · Node.js / Express (`pg`) · React.js (Vite)

OptiVault is a full-stack Online Transaction Processing (OLTP) system built for an optical retail shop selling prescription eyeglasses, custom optical lenses, sunglasses, and protective cases.

## Features
- **8 Normalized (3NF) Entities:** `suppliers`, `products`, `lens_types`, `customers`, `prescriptions`, `employees`, `orders`, `order_items`
- **3 PL/pgSQL Triggers:**
  - `trg_validate_order_item` — Enforces stock checks, blocks lenses on cases, validates prescription ownership & expiry, enforces Reading `ADD > 0` for Bifocal/Progressive lenses, and snapshots prices.
  - `trg_sync_inventory_and_order_total` — Auto-deducts/restores product & lens inventory and recalculates order totals & payment status.
  - `trg_restore_stock_on_cancel` — Automatically restores product & lens stock when an order is cancelled.
- **3 Stored Procedures:** `sp_record_payment`, `sp_restock_product`, `sp_update_order_status`
- **3 Reporting Views:** `v_order_summary`, `v_low_stock_inventory`, `v_customer_prescription_history`
- **Role-Based Staff Login:** 2 accounts per role (`Manager`, `Optometrist`, `Salesperson`) with SHA-256 hashed credentials stored in PostgreSQL (`admin` / `123`).
- **Clinical Prescription & Lab Ticket Workflow:** Full OD/OS `SPH`, `CYL`, `Axis`, `ADD`, Distance/Near `PD`, Lens Tint, Lab Fitting Notes, and SKU product photography.

## One-Click Launch (Windows)
Double-click **`Launch_OptiVault.bat`** in the repository root:
1. First run prompts once for your PostgreSQL `postgres` password, creates `optivault_db`, loads `optical_shop_database.sql`, and saves `.env`.
2. Subsequent runs connect automatically, start the Express + React server, and open **http://localhost:3000**.

## Repository Structure
- `optical_shop_database.sql` — Standalone PostgreSQL DDL, triggers, stored procedures, views, and seed data.
- `optivault-app/` — Full-stack Node.js/Express backend + React.js (Vite) frontend.
- `OptiVault_Project_Report.pdf` — Complete 8-section CS 341 project report with ERD, 3NF schema, wireframes, and SQL queries.
- `Launch_OptiVault.bat` — One-click Windows launcher.
