-- ============================================================================
-- CS 341 Database Systems (Fall 2026) - Course Project
-- Project: OptiVault - Optical Shop OLTP Management System
-- Database Engine: PostgreSQL (15+ / 18)
-- Normalization: 3NF (8 Core Entities + 3 Views + 3 Triggers + 3 Stored Procedures)
-- ============================================================================

-- Clean slate for idempotent re-execution
DROP VIEW IF EXISTS v_customer_prescription_history CASCADE;
DROP VIEW IF EXISTS v_low_stock_inventory CASCADE;
DROP VIEW IF EXISTS v_order_summary CASCADE;

DROP PROCEDURE IF EXISTS sp_record_payment(INT, NUMERIC);
DROP PROCEDURE IF EXISTS sp_restock_product(INT, INT);
DROP PROCEDURE IF EXISTS sp_update_order_status(INT, VARCHAR);

DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS prescriptions CASCADE;
DROP TABLE IF EXISTS customers CASCADE;
DROP TABLE IF EXISTS employees CASCADE;
DROP TABLE IF EXISTS lens_types CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS suppliers CASCADE;

-- ============================================================================
-- 1. TABLE DEFINITIONS (8 ENTITIES - NORMALIZED TO 3NF)
-- ============================================================================

-- Entity 1: SUPPLIERS
CREATE TABLE suppliers (
    supplier_id     SERIAL PRIMARY KEY,
    company_name    VARCHAR(120) NOT NULL UNIQUE,
    contact_person  VARCHAR(100) NOT NULL,
    phone           VARCHAR(25)  NOT NULL,
    email           VARCHAR(120) UNIQUE,
    city            VARCHAR(60)  NOT NULL
);

-- Entity 2: PRODUCTS (Eyeglass Frames, Sunglasses, and Protective Cases)
CREATE TABLE products (
    product_id      SERIAL PRIMARY KEY,
    supplier_id     INT NOT NULL REFERENCES suppliers(supplier_id) ON DELETE RESTRICT,
    sku             VARCHAR(40)  NOT NULL UNIQUE,
    product_name    VARCHAR(120) NOT NULL,
    product_type    VARCHAR(20)  NOT NULL CHECK (product_type IN ('Frame', 'Sunglasses', 'Case')),
    brand           VARCHAR(80)  NOT NULL,
    material        VARCHAR(60)  NOT NULL,
    color           VARCHAR(40)  NOT NULL,
    unit_price      NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
    stock_quantity  INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    reorder_level   INT NOT NULL DEFAULT 5 CHECK (reorder_level >= 0),
    image_url       TEXT
);

-- Entity 3: LENS_TYPES (Catalog of Prescription & Zero-Power Lens Packages)
CREATE TABLE lens_types (
    lens_type_id     SERIAL PRIMARY KEY,
    supplier_id      INT NOT NULL REFERENCES suppliers(supplier_id) ON DELETE RESTRICT,
    lens_name        VARCHAR(120) NOT NULL UNIQUE,
    vision_type      VARCHAR(25)  NOT NULL CHECK (vision_type IN ('Single Vision', 'Bifocal', 'Progressive', 'Zero Power')),
    coating          VARCHAR(80)  NOT NULL,
    refractive_index NUMERIC(3, 2) NOT NULL CHECK (refractive_index IN (1.50, 1.56, 1.60, 1.67, 1.74)),
    lens_price       NUMERIC(10, 2) NOT NULL CHECK (lens_price >= 0),
    stock_quantity   INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0)
);

-- Entity 4: CUSTOMERS
CREATE TABLE customers (
    customer_id     SERIAL PRIMARY KEY,
    full_name       VARCHAR(120) NOT NULL,
    phone           VARCHAR(25)  NOT NULL UNIQUE,
    email           VARCHAR(120) UNIQUE,
    address         TEXT,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Entity 5: PRESCRIPTIONS (Complete Clinical Eye Examination Readings per Customer)
CREATE TABLE prescriptions (
    prescription_id SERIAL PRIMARY KEY,
    customer_id     INT NOT NULL REFERENCES customers(customer_id) ON DELETE CASCADE,
    doctor_name     VARCHAR(120) NOT NULL,
    od_sph          NUMERIC(4, 2) NOT NULL CHECK (od_sph BETWEEN -20.00 AND 20.00),
    od_cyl          NUMERIC(4, 2) DEFAULT 0.00 CHECK (od_cyl BETWEEN -10.00 AND 10.00),
    od_axis         INT DEFAULT 0 CHECK (od_axis BETWEEN 0 AND 180),
    od_add          NUMERIC(3, 2) DEFAULT 0.00 CHECK (od_add BETWEEN 0.00 AND 4.00),
    os_sph          NUMERIC(4, 2) NOT NULL CHECK (os_sph BETWEEN -20.00 AND 20.00),
    os_cyl          NUMERIC(4, 2) DEFAULT 0.00 CHECK (os_cyl BETWEEN -10.00 AND 10.00),
    os_axis         INT DEFAULT 0 CHECK (os_axis BETWEEN 0 AND 180),
    os_add          NUMERIC(3, 2) DEFAULT 0.00 CHECK (os_add BETWEEN 0.00 AND 4.00),
    pd_mm           NUMERIC(4, 1) NOT NULL CHECK (pd_mm BETWEEN 45.0 AND 80.0),
    near_pd_mm      NUMERIC(4, 1) CHECK (near_pd_mm IS NULL OR near_pd_mm BETWEEN 42.0 AND 78.0),
    clinical_notes  TEXT,
    exam_date       DATE NOT NULL DEFAULT CURRENT_DATE,
    expiry_date     DATE NOT NULL,
    CONSTRAINT chk_rx_dates CHECK (expiry_date > exam_date)
);

-- Entity 6: EMPLOYEES (Store Staff with Role-Based Login Credentials)
CREATE TABLE employees (
    employee_id     SERIAL PRIMARY KEY,
    full_name       VARCHAR(120) NOT NULL,
    role            VARCHAR(25)  NOT NULL CHECK (role IN ('Manager', 'Salesperson', 'Optometrist')),
    username        VARCHAR(50)  NOT NULL UNIQUE,
    password_hash   VARCHAR(128) NOT NULL,
    phone           VARCHAR(25)  NOT NULL UNIQUE,
    email           VARCHAR(120) NOT NULL UNIQUE,
    hire_date       DATE NOT NULL DEFAULT CURRENT_DATE
);

-- Entity 7: ORDERS (Sales & Custom Lab Fitting Orders)
CREATE TABLE orders (
    order_id             SERIAL PRIMARY KEY,
    customer_id          INT NOT NULL REFERENCES customers(customer_id) ON DELETE RESTRICT,
    employee_id          INT NOT NULL REFERENCES employees(employee_id) ON DELETE RESTRICT,
    order_date           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expected_pickup_date DATE,
    order_status         VARCHAR(25) NOT NULL DEFAULT 'Pending'
                         CHECK (order_status IN ('Pending', 'In Lab', 'Ready for Pickup', 'Delivered', 'Cancelled')),
    total_amount         NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (total_amount >= 0),
    advance_paid         NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (advance_paid >= 0),
    payment_status       VARCHAR(15) NOT NULL DEFAULT 'Unpaid'
                         CHECK (payment_status IN ('Unpaid', 'Partial', 'Paid')),
    CONSTRAINT chk_advance_le_total CHECK (advance_paid <= total_amount OR total_amount = 0)
);

-- Entity 8: ORDER_ITEMS (Line Items linking Products, optional Lenses, Tint/Lab Notes & Prescriptions)
CREATE TABLE order_items (
    order_item_id        SERIAL PRIMARY KEY,
    order_id             INT NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    product_id           INT NOT NULL REFERENCES products(product_id) ON DELETE RESTRICT,
    lens_type_id         INT REFERENCES lens_types(lens_type_id) ON DELETE RESTRICT,
    prescription_id      INT REFERENCES prescriptions(prescription_id) ON DELETE RESTRICT,
    lens_tint            VARCHAR(50) DEFAULT 'Clear',
    lab_notes            TEXT,
    quantity             INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price_snapshot  NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (unit_price_snapshot >= 0),
    lens_price_snapshot  NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (lens_price_snapshot >= 0),
    line_subtotal        NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (line_subtotal >= 0)
);

-- Performance Indexes
CREATE INDEX idx_products_type ON products(product_type);
CREATE INDEX idx_products_supplier ON products(supplier_id);
CREATE INDEX idx_prescriptions_customer ON prescriptions(customer_id);
CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE INDEX idx_orders_status ON orders(order_status);
CREATE INDEX idx_order_items_order ON order_items(order_id);

-- ============================================================================
-- 2. TRIGGER FUNCTIONS & TRIGGERS
-- ============================================================================

-- Trigger 1: Validate business rules (stock, prescription match, cases cannot have lenses)
--            and compute price snapshots & line_subtotal BEFORE INSERT/UPDATE on order_items
CREATE OR REPLACE FUNCTION fn_validate_order_item()
RETURNS TRIGGER AS $$
DECLARE
    v_product_type    VARCHAR(20);
    v_product_price   NUMERIC(10, 2);
    v_product_stock   INT;
    v_lens_price      NUMERIC(10, 2) := 0.00;
    v_lens_vision     VARCHAR(25);
    v_lens_stock      INT;
    v_order_customer  INT;
    v_rx_customer     INT;
    v_rx_expiry       DATE;
    v_rx_od_add       NUMERIC(3, 2);
    v_rx_os_add       NUMERIC(3, 2);
    v_qty_delta       INT;
BEGIN
    -- Fetch product info
    SELECT product_type, unit_price, stock_quantity
    INTO v_product_type, v_product_price, v_product_stock
    FROM products
    WHERE product_id = NEW.product_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Product ID % does not exist.', NEW.product_id;
    END IF;

    -- Cases cannot have optical lenses fitted
    IF v_product_type = 'Case' AND NEW.lens_type_id IS NOT NULL THEN
        RAISE EXCEPTION 'Optical lenses cannot be fitted onto an eyeglass Case (Product ID %).', NEW.product_id;
    END IF;

    -- Check product stock delta
    v_qty_delta := NEW.quantity;
    IF TG_OP = 'UPDATE' AND OLD.product_id = NEW.product_id THEN
        v_qty_delta := NEW.quantity - OLD.quantity;
    END IF;

    IF v_qty_delta > 0 AND v_product_stock < v_qty_delta THEN
        RAISE EXCEPTION 'Insufficient stock for product ID %. Available: %, Requested additional: %.',
            NEW.product_id, v_product_stock, v_qty_delta;
    END IF;

    -- Validate lens and prescription rules if a lens is selected
    IF NEW.lens_type_id IS NOT NULL THEN
        SELECT vision_type, lens_price, stock_quantity
        INTO v_lens_vision, v_lens_price, v_lens_stock
        FROM lens_types
        WHERE lens_type_id = NEW.lens_type_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Lens Type ID % does not exist.', NEW.lens_type_id;
        END IF;

        IF v_qty_delta > 0 AND v_lens_stock < v_qty_delta THEN
            RAISE EXCEPTION 'Insufficient lens stock for Lens Type ID %. Available: %, Requested: %.',
                NEW.lens_type_id, v_lens_stock, v_qty_delta;
        END IF;

        -- Prescription lenses (anything other than Zero Power) require a valid customer prescription
        IF v_lens_vision <> 'Zero Power' THEN
            IF NEW.prescription_id IS NULL THEN
                RAISE EXCEPTION 'A valid prescription is required for % lenses.', v_lens_vision;
            END IF;

            SELECT customer_id INTO v_order_customer FROM orders WHERE order_id = NEW.order_id;
            SELECT customer_id, expiry_date, COALESCE(od_add, 0), COALESCE(os_add, 0)
            INTO v_rx_customer, v_rx_expiry, v_rx_od_add, v_rx_os_add
            FROM prescriptions WHERE prescription_id = NEW.prescription_id;

            IF v_rx_customer IS NULL OR v_rx_customer <> v_order_customer THEN
                RAISE EXCEPTION 'Prescription ID % does not belong to the customer on Order ID %.',
                    NEW.prescription_id, NEW.order_id;
            END IF;

            IF v_rx_expiry < CURRENT_DATE THEN
                RAISE EXCEPTION 'Prescription ID % expired on %. A current eye test is required.',
                    NEW.prescription_id, v_rx_expiry;
            END IF;

            IF v_lens_vision IN ('Bifocal', 'Progressive') AND v_rx_od_add <= 0 AND v_rx_os_add <= 0 THEN
                RAISE EXCEPTION '% lenses require a positive Reading Addition (ADD > 0.00) on Prescription ID %.',
                    v_lens_vision, NEW.prescription_id;
            END IF;
        END IF;
    ELSE
        v_lens_price := 0.00;
        NEW.prescription_id := NULL;
    END IF;

    -- Capture price snapshots and compute line subtotal
    NEW.unit_price_snapshot := v_product_price;
    NEW.lens_price_snapshot := v_lens_price;
    NEW.line_subtotal       := (v_product_price + v_lens_price) * NEW.quantity;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validate_order_item
BEFORE INSERT OR UPDATE ON order_items
FOR EACH ROW
EXECUTE FUNCTION fn_validate_order_item();


-- Trigger 2: Automatically sync inventory stock & recalculate order total/payment status
CREATE OR REPLACE FUNCTION fn_sync_inventory_and_order_total()
RETURNS TRIGGER AS $$
DECLARE
    v_target_order_id INT;
    v_new_total       NUMERIC(10, 2);
    v_advance         NUMERIC(10, 2);
    v_new_pay_status  VARCHAR(15);
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE products SET stock_quantity = stock_quantity - NEW.quantity
        WHERE product_id = NEW.product_id;

        IF NEW.lens_type_id IS NOT NULL THEN
            UPDATE lens_types SET stock_quantity = stock_quantity - NEW.quantity
            WHERE lens_type_id = NEW.lens_type_id;
        END IF;
        v_target_order_id := NEW.order_id;

    ELSIF TG_OP = 'DELETE' THEN
        UPDATE products SET stock_quantity = stock_quantity + OLD.quantity
        WHERE product_id = OLD.product_id;

        IF OLD.lens_type_id IS NOT NULL THEN
            UPDATE lens_types SET stock_quantity = stock_quantity + OLD.quantity
            WHERE lens_type_id = OLD.lens_type_id;
        END IF;
        v_target_order_id := OLD.order_id;

    ELSIF TG_OP = 'UPDATE' THEN
        -- Restore old quantities
        UPDATE products SET stock_quantity = stock_quantity + OLD.quantity
        WHERE product_id = OLD.product_id;
        IF OLD.lens_type_id IS NOT NULL THEN
            UPDATE lens_types SET stock_quantity = stock_quantity + OLD.quantity
            WHERE lens_type_id = OLD.lens_type_id;
        END IF;
        -- Deduct new quantities
        UPDATE products SET stock_quantity = stock_quantity - NEW.quantity
        WHERE product_id = NEW.product_id;
        IF NEW.lens_type_id IS NOT NULL THEN
            UPDATE lens_types SET stock_quantity = stock_quantity - NEW.quantity
            WHERE lens_type_id = NEW.lens_type_id;
        END IF;
        v_target_order_id := NEW.order_id;
    END IF;

    -- Recalculate order total and payment_status
    SELECT COALESCE(SUM(line_subtotal), 0.00)
    INTO v_new_total
    FROM order_items
    WHERE order_id = v_target_order_id;

    SELECT advance_paid INTO v_advance FROM orders WHERE order_id = v_target_order_id;

    IF v_advance > v_new_total AND v_new_total > 0 THEN
        v_advance := v_new_total;
    END IF;

    IF v_new_total = 0 OR v_advance = 0 THEN
        v_new_pay_status := 'Unpaid';
    ELSIF v_advance >= v_new_total THEN
        v_new_pay_status := 'Paid';
    ELSE
        v_new_pay_status := 'Partial';
    END IF;

    UPDATE orders
    SET total_amount = v_new_total,
        advance_paid = v_advance,
        payment_status = v_new_pay_status
    WHERE order_id = v_target_order_id;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_sync_inventory_and_order_total
AFTER INSERT OR UPDATE OR DELETE ON order_items
FOR EACH ROW
EXECUTE FUNCTION fn_sync_inventory_and_order_total();


-- Trigger 3: Restore product & lens stock when an order is Cancelled
CREATE OR REPLACE FUNCTION fn_restore_stock_on_cancel()
RETURNS TRIGGER AS $$
DECLARE
    rec RECORD;
BEGIN
    IF OLD.order_status <> 'Cancelled' AND NEW.order_status = 'Cancelled' THEN
        FOR rec IN
            SELECT product_id, lens_type_id, quantity
            FROM order_items
            WHERE order_id = NEW.order_id
        LOOP
            UPDATE products
            SET stock_quantity = stock_quantity + rec.quantity
            WHERE product_id = rec.product_id;

            IF rec.lens_type_id IS NOT NULL THEN
                UPDATE lens_types
                SET stock_quantity = stock_quantity + rec.quantity
                WHERE lens_type_id = rec.lens_type_id;
            END IF;
        END LOOP;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_restore_stock_on_cancel
AFTER UPDATE OF order_status ON orders
FOR EACH ROW
EXECUTE FUNCTION fn_restore_stock_on_cancel();

-- ============================================================================
-- 3. STORED PROCEDURES
-- ============================================================================

-- Stored Procedure 1: Record an advance or balance payment on an order
CREATE OR REPLACE PROCEDURE sp_record_payment(
    p_order_id INT,
    p_payment_amount NUMERIC(10, 2)
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_total      NUMERIC(10, 2);
    v_paid       NUMERIC(10, 2);
    v_status     VARCHAR(25);
    v_new_paid   NUMERIC(10, 2);
    v_pay_status VARCHAR(15);
BEGIN
    IF p_payment_amount <= 0 THEN
        RAISE EXCEPTION 'Payment amount must be greater than zero.';
    END IF;

    SELECT total_amount, advance_paid, order_status
    INTO v_total, v_paid, v_status
    FROM orders
    WHERE order_id = p_order_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order ID % not found.', p_order_id;
    END IF;

    IF v_status = 'Cancelled' THEN
        RAISE EXCEPTION 'Cannot record payment for a Cancelled order.';
    END IF;

    v_new_paid := v_paid + p_payment_amount;
    IF v_new_paid > v_total THEN
        RAISE EXCEPTION 'Payment exceeds remaining balance. Remaining balance: %.', (v_total - v_paid);
    END IF;

    IF v_new_paid >= v_total THEN
        v_pay_status := 'Paid';
    ELSE
        v_pay_status := 'Partial';
    END IF;

    UPDATE orders
    SET advance_paid = v_new_paid,
        payment_status = v_pay_status
    WHERE order_id = p_order_id;
END;
$$;

-- Stored Procedure 2: Restock a product safely
CREATE OR REPLACE PROCEDURE sp_restock_product(
    p_product_id INT,
    p_quantity INT
)
LANGUAGE plpgsql
AS $$
BEGIN
    IF p_quantity <= 0 THEN
        RAISE EXCEPTION 'Restock quantity must be a positive integer.';
    END IF;

    UPDATE products
    SET stock_quantity = stock_quantity + p_quantity
    WHERE product_id = p_product_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Product ID % not found.', p_product_id;
    END IF;
END;
$$;

-- Stored Procedure 3: Controlled Order Status Transition
CREATE OR REPLACE PROCEDURE sp_update_order_status(
    p_order_id INT,
    p_new_status VARCHAR(25)
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_current_status VARCHAR(25);
BEGIN
    SELECT order_status INTO v_current_status
    FROM orders
    WHERE order_id = p_order_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order ID % not found.', p_order_id;
    END IF;

    IF v_current_status = 'Cancelled' THEN
        RAISE EXCEPTION 'Cancelled orders cannot be reopened.';
    END IF;

    IF v_current_status = 'Delivered' AND p_new_status <> 'Delivered' THEN
        RAISE EXCEPTION 'Delivered orders cannot be moved back to %.', p_new_status;
    END IF;

    UPDATE orders
    SET order_status = p_new_status
    WHERE order_id = p_order_id;
END;
$$;

-- ============================================================================
-- 4. VIEWS
-- ============================================================================

-- View 1: Comprehensive Order Summary with Remaining Balance
CREATE OR REPLACE VIEW v_order_summary AS
SELECT
    o.order_id,
    o.order_date,
    o.expected_pickup_date,
    o.order_status,
    o.payment_status,
    o.total_amount,
    o.advance_paid,
    (o.total_amount - o.advance_paid) AS remaining_balance,
    c.customer_id,
    c.full_name AS customer_name,
    c.phone AS customer_phone,
    e.employee_id,
    e.full_name AS handled_by,
    COUNT(oi.order_item_id) AS item_count
FROM orders o
JOIN customers c ON o.customer_id = c.customer_id
JOIN employees e ON o.employee_id = e.employee_id
LEFT JOIN order_items oi ON o.order_id = oi.order_id
GROUP BY o.order_id, c.customer_id, e.employee_id;

-- View 2: Low-Stock Products Alert View
CREATE OR REPLACE VIEW v_low_stock_inventory AS
SELECT
    p.product_id,
    p.sku,
    p.product_name,
    p.product_type,
    p.brand,
    p.stock_quantity,
    p.reorder_level,
    s.company_name AS supplier_name,
    s.phone AS supplier_phone
FROM products p
JOIN suppliers s ON p.supplier_id = s.supplier_id
WHERE p.stock_quantity <= p.reorder_level
ORDER BY p.stock_quantity ASC;

-- View 3: Customer Prescription History with Active/Expired Status & Reading ADD
CREATE OR REPLACE VIEW v_customer_prescription_history AS
SELECT
    pr.prescription_id,
    c.customer_id,
    c.full_name AS customer_name,
    c.phone AS customer_phone,
    pr.doctor_name,
    pr.od_sph, pr.od_cyl, pr.od_axis, pr.od_add,
    pr.os_sph, pr.os_cyl, pr.os_axis, pr.os_add,
    pr.pd_mm,
    pr.near_pd_mm,
    pr.clinical_notes,
    pr.exam_date,
    pr.expiry_date,
    CASE WHEN pr.expiry_date >= CURRENT_DATE THEN 'Active' ELSE 'Expired' END AS rx_status
FROM prescriptions pr
JOIN customers c ON pr.customer_id = c.customer_id;

-- ============================================================================
-- 5. SAMPLE SEED DATA (REALISTIC OPTICAL SHOP DATASET)
-- ============================================================================

-- Suppliers
INSERT INTO suppliers (company_name, contact_person, phone, email, city) VALUES
('LuxOptics Distributors',  'Kamran Siddiqui',  '0300-2114501', 'orders@luxoptics.pk',      'Karachi'),
('ClearVision Lens Lab',    'Sana Tariq',       '0321-8890123', 'lab@clearvision.pk',       'Lahore'),
('Apex Eyewear Imports',    'Bilal Qureshi',    '0333-4567812', 'sales@apexeyewear.pk',     'Karachi'),
('ShieldCase Packaging Co', 'Usman Farooq',     '0345-9012345', 'supply@shieldcase.pk',     'Islamabad');

-- Products (Frames, Sunglasses, Cases)
INSERT INTO products (supplier_id, sku, product_name, product_type, brand, material, color, unit_price, stock_quantity, reorder_level) VALUES
(1, 'FRM-RB-001', 'Classic Wayfarer Optical',     'Frame',      'Ray-Ban',    'Acetate',       'Matte Black',     8500.00, 14, 5),
(1, 'FRM-TK-002', 'FeatherLite Rimless Titanium', 'Frame',      'TitanFlex',  'Titanium',      'Gunmetal',       11200.00,  4, 5),
(3, 'FRM-VG-003', 'Vintage Round Wireframe',      'Frame',      'Vogue',      'Stainless Steel','Gold',            6800.00, 10, 4),
(3, 'FRM-CR-004', 'Urban Square TR90 Frame',      'Frame',      'Carrera',    'TR90 Polymer',  'Tortoiseshell',   5400.00, 18, 5),
(1, 'SUN-RB-101', 'Aviator Polarized Classic',    'Sunglasses', 'Ray-Ban',    'Metal Alloy',   'Gold / Green',   14500.00,  8, 3),
(3, 'SUN-OK-102', 'SportWrap UV400 Shield',       'Sunglasses', 'Oakley',     'Polycarbonate', 'Matte Grey',     12800.00,  3, 4),
(3, 'SUN-PL-103', 'Retro Clubmaster Sun',         'Sunglasses', 'Polaroid',   'Acetate/Metal', 'Black / Silver',  7900.00, 12, 4),
(4, 'CAS-SH-201', 'Hard-Shell Leatherette Case',  'Case',       'ShieldCase', 'PU Leather',    'Navy Blue',        950.00, 35, 10),
(4, 'CAS-SH-202', 'Foldable Magnetic Hard Case',  'Case',       'ShieldCase', 'Hard Felt/PU',  'Charcoal',        1450.00, 22, 8),
(4, 'CAS-SH-203', 'Standard Microfiber Zip Case', 'Case',       'ShieldCase', 'EVA Nylon',     'Black',            450.00,  4, 10);

-- Lens Types
INSERT INTO lens_types (supplier_id, lens_name, vision_type, coating, refractive_index, lens_price, stock_quantity) VALUES
(2, 'Standard CR-39 Single Vision',     'Single Vision', 'Anti-Scratch',                 1.50, 2200.00, 40),
(2, 'BlueCut Digital Single Vision',    'Single Vision', 'Blue-Light Filter + Anti-Glare',1.56, 3800.00, 30),
(2, 'UltraThin High-Index Single',      'Single Vision', 'Hydrophobic Anti-Glare',       1.67, 6500.00, 15),
(2, 'Photochromic Transition Single',   'Single Vision', 'UV400 Photochromic + AR',      1.56, 7200.00, 18),
(2, 'Executive Bifocal AR',             'Bifocal',       'Anti-Glare + UV400',           1.56, 5500.00, 12),
(2, 'FreeForm HD Progressive',          'Progressive',   'Blue-Cut + Super AR',          1.60,11500.00, 10),
(2, 'Zero-Power BlueBlock Screen Lens', 'Zero Power',    'Blue-Light Filter',            1.50, 1800.00, 25);

-- Employees (2 accounts per role; SHA-256 hashed passwords; default password is '123')
INSERT INTO employees (full_name, role, username, password_hash, phone, email, hire_date) VALUES
('Tariq Mahmood',    'Manager',     'admin',  encode(sha256('123'::bytea), 'hex'), '0300-5551001', 'tariq@optivault.pk',  '2022-03-15'),
('Nadia Kamal',      'Manager',     'admin2', encode(sha256('123'::bytea), 'hex'), '0300-5551005', 'nadia@optivault.pk',  '2023-05-12'),
('Ayesha Siddiqa',   'Optometrist', 'optom1', encode(sha256('123'::bytea), 'hex'), '0321-5551002', 'ayesha@optivault.pk', '2023-01-10'),
('Dr. Farhan Malik', 'Optometrist', 'optom2', encode(sha256('123'::bytea), 'hex'), '0321-5551006', 'farhan@optivault.pk', '2024-02-18'),
('Hamza Raza',       'Salesperson', 'sales1', encode(sha256('123'::bytea), 'hex'), '0333-5551003', 'hamza@optivault.pk',  '2024-06-01'),
('Zainab Ali',       'Salesperson', 'sales2', encode(sha256('123'::bytea), 'hex'), '0345-5551004', 'zainab@optivault.pk', '2025-02-20');

-- Customers
INSERT INTO customers (full_name, phone, email, address) VALUES
('Ahmed Hassan',    '0301-7788991', 'ahmed.hassan@gmail.com',   'Block 4, Clifton, Karachi'),
('Fatima Noor',     '0322-6655442', 'fatima.noor@outlook.com',  'DHA Phase 6, Karachi'),
('Saad Mansoor',    '0331-4433223', 'saad.mansoor@gmail.com',   'PECHS Block 2, Karachi'),
('Hira Jawed',      '0344-9988774', 'hira.jawed@yahoo.com',     'Gulshan-e-Iqbal Block 7, Karachi'),
('Omar Farooqui',   '0300-1122335', 'omar.farooqui@gmail.com',  'North Nazimabad Block H, Karachi');

-- Prescriptions (including Reading ADD for Progressive/Bifocal and Clinical Notes)
INSERT INTO prescriptions (customer_id, doctor_name, od_sph, od_cyl, od_axis, od_add, os_sph, os_cyl, os_axis, os_add, pd_mm, near_pd_mm, clinical_notes, exam_date, expiry_date) VALUES
(1, 'Dr. Ayesha Siddiqa (In-Store)', -2.25, -0.50,  90, 0.00, -2.50, -0.75,  85, 0.00, 63.0, NULL, 'Heavy screen user — Blue-Cut AR recommended', '2026-10-15', '2028-10-15'),
(2, 'Dr. Salman Eye Clinic',         -1.00,  0.00,   0, 0.00, -1.25, -0.25, 180, 0.00, 60.5, NULL, 'Light-sensitive outdoors — Photochromic ideal', '2026-11-02', '2028-11-02'),
(3, 'Dr. Ayesha Siddiqa (In-Store)',  1.50, -0.50,  45, 2.00,  1.75, -0.50, 135, 2.00, 65.0, 62.0, 'Presbyopia — FreeForm Progressive with +2.00 ADD', '2026-11-20', '2028-11-20'),
(4, 'Aga Khan Eye Hospital',         -4.50, -1.25, 175, 0.00, -4.25, -1.00, 170, 0.00, 61.0, NULL, 'High myopia — High-Index 1.67 UltraThin lens advised', '2026-12-01', '2028-12-01');

-- Orders (initial totals start at 0; triggers compute exact totals on order_items insert!)
INSERT INTO orders (customer_id, employee_id, order_date, expected_pickup_date, order_status, advance_paid) VALUES
(1, 3, '2026-12-02 11:30:00', '2026-12-05', 'Delivered',        0.00),
(2, 4, '2026-12-06 15:15:00', '2026-12-10', 'Ready for Pickup', 0.00),
(3, 3, '2026-12-08 13:00:00', '2026-12-12', 'In Lab',           0.00),
(4, 1, '2026-12-09 17:45:00', '2026-12-13', 'Pending',          0.00),
(5, 4, '2026-12-10 10:20:00', '2026-12-10', 'Delivered',        0.00);

-- Order Items (triggers validate stock & prescriptions, deduct stock, and calculate order totals!)
-- Order 1: Ahmed buys Ray-Ban Frame + BlueCut Single Vision Lens (with Rx 1) + Hard-Shell Case
INSERT INTO order_items (order_id, product_id, lens_type_id, prescription_id, quantity) VALUES
(1, 1, 2, 1, 1),
(1, 8, NULL, NULL, 1);

-- Order 2: Fatima buys Vintage Round Frame + Photochromic Single Vision Lens (with Rx 2) + Foldable Case
INSERT INTO order_items (order_id, product_id, lens_type_id, prescription_id, quantity) VALUES
(2, 3, 4, 2, 1),
(2, 9, NULL, NULL, 1);

-- Order 3: Saad buys TitanFlex Frame + FreeForm HD Progressive Lens (with Rx 3)
INSERT INTO order_items (order_id, product_id, lens_type_id, prescription_id, quantity) VALUES
(3, 2, 6, 3, 1);

-- Order 4: Hira buys Urban Square Frame + UltraThin High-Index Single Lens (with Rx 4) + Zip Case
INSERT INTO order_items (order_id, product_id, lens_type_id, prescription_id, quantity) VALUES
(4, 4, 3, 4, 1),
(4, 10, NULL, NULL, 1);

-- Order 5: Omar buys Aviator Polarized Sunglasses (no Rx needed) + Zero-Power BlueBlock Frame
INSERT INTO order_items (order_id, product_id, lens_type_id, prescription_id, quantity) VALUES
(5, 5, NULL, NULL, 1),
(5, 4, 7, NULL, 1);

-- Record realistic payments via Stored Procedure sp_record_payment
CALL sp_record_payment(1, 13250.00); -- Paid in full
CALL sp_record_payment(2, 8000.00);  -- Partial advance deposit
CALL sp_record_payment(3, 10000.00); -- Partial advance deposit
CALL sp_record_payment(4, 5000.00);  -- Partial advance deposit
CALL sp_record_payment(5, 21700.00); -- Paid in full

-- ============================================================================
-- END OF SCRIPT
-- ============================================================================
