const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const db = require('./db');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

function saveSkuImage(sku, imageData) {
  if (!imageData || !String(imageData).startsWith('data:image/')) return null;
  const match = String(imageData).match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) return null;
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const safeSku = String(sku || 'item').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `sku-${safeSku}-${Date.now()}.${ext}`;
  const buffer = Buffer.from(match[2], 'base64');

  const distImgDir = path.join(__dirname, 'client', 'dist', 'images');
  const pubImgDir = path.join(__dirname, 'client', 'public', 'images');
  fs.mkdirSync(distImgDir, { recursive: true });
  fs.mkdirSync(pubImgDir, { recursive: true });
  fs.writeFileSync(path.join(distImgDir, filename), buffer);
  fs.writeFileSync(path.join(pubImgDir, filename), buffer);
  return `/images/${filename}`;
}

// In-memory session store (token -> user payload)
const sessions = new Map();

function hashPassword(plain) {
  return crypto.createHash('sha256').update(String(plain)).digest('hex');
}

// Auto-migrate existing databases so auth, SKU images, and clinical optical fields work immediately
async function ensureAuthColumns() {
  try {
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url TEXT`);
    await db.query(`ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS od_add NUMERIC(3, 2) DEFAULT 0.00`);
    await db.query(`ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS os_add NUMERIC(3, 2) DEFAULT 0.00`);
    await db.query(`ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS near_pd_mm NUMERIC(4, 1)`);
    await db.query(`ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS clinical_notes TEXT`);
    await db.query(`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS lens_tint VARCHAR(50) DEFAULT 'Clear'`);
    await db.query(`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS lab_notes TEXT`);
    await db.query(`UPDATE prescriptions SET od_add = 2.00, os_add = 2.00, near_pd_mm = 62.0, clinical_notes = 'Presbyopia — FreeForm Progressive with +2.00 ADD' WHERE prescription_id = 3 AND COALESCE(od_add, 0) = 0`);
    await db.query(`DROP VIEW IF EXISTS v_customer_prescription_history`);
    await db.query(`
      CREATE VIEW v_customer_prescription_history AS
      SELECT
        pr.prescription_id, c.customer_id, c.full_name AS customer_name, c.phone AS customer_phone,
        pr.doctor_name, pr.od_sph, pr.od_cyl, pr.od_axis, pr.od_add,
        pr.os_sph, pr.os_cyl, pr.os_axis, pr.os_add,
        pr.pd_mm, pr.near_pd_mm, pr.clinical_notes, pr.exam_date, pr.expiry_date,
        CASE WHEN pr.expiry_date >= CURRENT_DATE THEN 'Active' ELSE 'Expired' END AS rx_status
      FROM prescriptions pr
      JOIN customers c ON pr.customer_id = c.customer_id
    `);
    await db.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS username VARCHAR(50) UNIQUE`);
    await db.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS password_hash VARCHAR(128)`);
    const defaultHash = hashPassword('123');
    await db.query(`UPDATE employees SET username = 'admin',  password_hash = $1 WHERE email = 'tariq@optivault.pk'`, [defaultHash]);
    await db.query(`UPDATE employees SET username = 'optom1', password_hash = $1 WHERE email = 'ayesha@optivault.pk'`, [defaultHash]);
    await db.query(`UPDATE employees SET username = 'sales1', password_hash = $1 WHERE email = 'hamza@optivault.pk'`, [defaultHash]);
    await db.query(`UPDATE employees SET username = 'sales2', password_hash = $1 WHERE email = 'zainab@optivault.pk'`, [defaultHash]);
    await db.query(
      `INSERT INTO employees (full_name, role, username, password_hash, phone, email, hire_date)
       VALUES
         ('Nadia Kamal',      'Manager',     'admin2', $1, '0300-5551005', 'nadia@optivault.pk',  '2023-05-12'),
         ('Dr. Farhan Malik', 'Optometrist', 'optom2', $1, '0321-5551006', 'farhan@optivault.pk', '2024-02-18')
       ON CONFLICT DO NOTHING`,
      [defaultHash]
    );
    await db.query(`UPDATE employees SET username = LOWER(SPLIT_PART(email, '@', 1)), password_hash = $1 WHERE username IS NULL OR password_hash IS NULL`, [defaultHash]);
  } catch (err) {
    console.warn('Auth column auto-migration note:', err.message);
  }
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token || !sessions.has(token)) {
    return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }
  req.user = sessions.get(token);
  req.token = token;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Access denied. Required role: ${roles.join(' or ')}.` });
    }
    next();
  };
}

// ============================================================================
// 0. AUTHENTICATION ENDPOINTS (Role-Based Login)
// ============================================================================
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }
    const result = await db.query(
      `SELECT employee_id, full_name, role, username, password_hash, email
       FROM employees
       WHERE LOWER(username) = LOWER($1)`,
      [username.trim()]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }
    const emp = result.rows[0];
    if (emp.password_hash !== hashPassword(password)) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }
    const token = crypto.randomBytes(24).toString('hex');
    const user = {
      employee_id: emp.employee_id,
      full_name: emp.full_name,
      role: emp.role,
      username: emp.username,
      email: emp.email,
    };
    sessions.set(token, user);
    res.json({ token, user });
  } catch (err) {
    handleDbError(res, err);
  }
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  sessions.delete(req.token);
  res.json({ ok: true });
});

// Protect all other /api routes behind authentication
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/auth/')) return next();
  return requireAuth(req, res, next);
});

// Helper to surface PostgreSQL trigger/constraint errors clearly to the UI
function handleDbError(res, err) {
  console.error('Database Error:', err.message);
  const status = err.code === '23505' || err.code === '23503' || err.code === '23514' || err.code === 'P0001' ? 400 : 500;
  return res.status(status).json({ error: err.message, code: err.code });
}

// ============================================================================
// 1. DASHBOARD & ANALYTICS (Uses Views + Aggregations)
// ============================================================================
app.get('/api/dashboard', async (req, res) => {
  try {
    const [statsRes, lowStockRes, recentOrdersRes] = await Promise.all([
      db.query(`
        SELECT
          (SELECT COUNT(*) FROM customers) AS total_customers,
          (SELECT COUNT(*) FROM products) AS total_products,
          (SELECT COUNT(*) FROM orders WHERE order_status IN ('Pending', 'In Lab', 'Ready for Pickup')) AS active_orders,
          (SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE order_status <> 'Cancelled') AS total_revenue,
          (SELECT COALESCE(SUM(total_amount - advance_paid), 0) FROM orders WHERE order_status <> 'Cancelled') AS pending_receivables,
          (SELECT COUNT(*) FROM v_low_stock_inventory) AS low_stock_count
      `),
      db.query(`SELECT * FROM v_low_stock_inventory LIMIT 10`),
      db.query(`SELECT * FROM v_order_summary ORDER BY order_date DESC LIMIT 6`),
    ]);

    res.json({
      stats: statsRes.rows[0],
      lowStock: lowStockRes.rows,
      recentOrders: recentOrdersRes.rows,
    });
  } catch (err) {
    handleDbError(res, err);
  }
});

// ============================================================================
// 2. INVENTORY: PRODUCTS (Frames, Sunglasses, Cases) - Full CRUD + sp_restock_product
// ============================================================================
app.get('/api/products', async (req, res) => {
  try {
    const { type, search } = req.query;
    let sql = `
      SELECT p.*, s.company_name AS supplier_name
      FROM products p
      JOIN suppliers s ON p.supplier_id = s.supplier_id
      WHERE 1=1
    `;
    const params = [];
    if (type && type !== 'All') {
      params.push(type);
      sql += ` AND p.product_type = $${params.length}`;
    }
    if (search) {
      params.push(`%${search}%`);
      sql += ` AND (p.product_name ILIKE $${params.length} OR p.brand ILIKE $${params.length} OR p.sku ILIKE $${params.length})`;
    }
    sql += ` ORDER BY p.product_id ASC`;
    const result = await db.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.post('/api/products', async (req, res) => {
  try {
    const { supplier_id, sku, product_name, product_type, brand, material, color, unit_price, stock_quantity, reorder_level, image_url, image_data } = req.body;
    const finalImageUrl = saveSkuImage(sku, image_data) || image_url || null;
    const result = await db.query(
      `INSERT INTO products (supplier_id, sku, product_name, product_type, brand, material, color, unit_price, stock_quantity, reorder_level, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [supplier_id, sku, product_name, product_type, brand, material, color, unit_price, stock_quantity, reorder_level ?? 5, finalImageUrl]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.put('/api/products/:id', async (req, res) => {
  try {
    const { supplier_id, sku, product_name, product_type, brand, material, color, unit_price, stock_quantity, reorder_level } = req.body;
    const result = await db.query(
      `UPDATE products
       SET supplier_id=$1, sku=$2, product_name=$3, product_type=$4, brand=$5,
           material=$6, color=$7, unit_price=$8, stock_quantity=$9, reorder_level=$10
       WHERE product_id=$11 RETURNING *`,
      [supplier_id, sku, product_name, product_type, brand, material, color, unit_price, stock_quantity, reorder_level, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Product not found' });
    res.json(result.rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.post('/api/products/:id/restock', async (req, res) => {
  try {
    const { quantity } = req.body;
    await db.query(`CALL sp_restock_product($1, $2)`, [parseInt(req.params.id, 10), parseInt(quantity, 10)]);
    const updated = await db.query(`SELECT * FROM products WHERE product_id = $1`, [req.params.id]);
    res.json(updated.rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.delete('/api/products/:id', async (req, res) => {
  try {
    const result = await db.query(`DELETE FROM products WHERE product_id = $1 RETURNING *`, [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Product not found' });
    res.json({ deleted: result.rows[0] });
  } catch (err) {
    handleDbError(res, err);
  }
});

// ============================================================================
// 3. LENS TYPES - Full CRUD
// ============================================================================
app.get('/api/lenses', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT l.*, s.company_name AS supplier_name
      FROM lens_types l
      JOIN suppliers s ON l.supplier_id = s.supplier_id
      ORDER BY l.lens_type_id ASC
    `);
    res.json(result.rows);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.post('/api/lenses', async (req, res) => {
  try {
    const { supplier_id, lens_name, vision_type, coating, refractive_index, lens_price, stock_quantity } = req.body;
    const result = await db.query(
      `INSERT INTO lens_types (supplier_id, lens_name, vision_type, coating, refractive_index, lens_price, stock_quantity)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [supplier_id, lens_name, vision_type, coating, refractive_index, lens_price, stock_quantity]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.delete('/api/lenses/:id', async (req, res) => {
  try {
    const result = await db.query(`DELETE FROM lens_types WHERE lens_type_id = $1 RETURNING *`, [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Lens type not found' });
    res.json({ deleted: result.rows[0] });
  } catch (err) {
    handleDbError(res, err);
  }
});

// ============================================================================
// 4. CUSTOMERS - Full CRUD
// ============================================================================
app.get('/api/customers', async (req, res) => {
  try {
    const { search } = req.query;
    let sql = `
      SELECT c.*,
        (SELECT COUNT(*) FROM prescriptions p WHERE p.customer_id = c.customer_id) AS rx_count,
        (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.customer_id) AS order_count
      FROM customers c
    `;
    const params = [];
    if (search) {
      params.push(`%${search}%`);
      sql += ` WHERE c.full_name ILIKE $1 OR c.phone ILIKE $1 OR c.email ILIKE $1`;
    }
    sql += ` ORDER BY c.customer_id DESC`;
    const result = await db.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.post('/api/customers', async (req, res) => {
  try {
    const { full_name, phone, email, address } = req.body;
    const result = await db.query(
      `INSERT INTO customers (full_name, phone, email, address) VALUES ($1, $2, $3, $4) RETURNING *`,
      [full_name, phone, email || null, address || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.put('/api/customers/:id', async (req, res) => {
  try {
    const { full_name, phone, email, address } = req.body;
    const result = await db.query(
      `UPDATE customers SET full_name=$1, phone=$2, email=$3, address=$4 WHERE customer_id=$5 RETURNING *`,
      [full_name, phone, email || null, address || null, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Customer not found' });
    res.json(result.rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.delete('/api/customers/:id', async (req, res) => {
  try {
    const result = await db.query(`DELETE FROM customers WHERE customer_id = $1 RETURNING *`, [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Customer not found' });
    res.json({ deleted: result.rows[0] });
  } catch (err) {
    handleDbError(res, err);
  }
});

// ============================================================================
// 5. PRESCRIPTIONS (Uses v_customer_prescription_history + Full CRUD)
// ============================================================================
app.get('/api/prescriptions', async (req, res) => {
  try {
    const { customer_id } = req.query;
    let sql = `SELECT * FROM v_customer_prescription_history`;
    const params = [];
    if (customer_id) {
      params.push(customer_id);
      sql += ` WHERE customer_id = $1`;
    }
    sql += ` ORDER BY exam_date DESC, prescription_id DESC`;
    const result = await db.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.post('/api/prescriptions', async (req, res) => {
  try {
    const {
      customer_id, doctor_name,
      od_sph, od_cyl, od_axis, od_add,
      os_sph, os_cyl, os_axis, os_add,
      pd_mm, near_pd_mm, clinical_notes, exam_date, expiry_date,
    } = req.body;
    const result = await db.query(
      `INSERT INTO prescriptions
        (customer_id, doctor_name, od_sph, od_cyl, od_axis, od_add, os_sph, os_cyl, os_axis, os_add, pd_mm, near_pd_mm, clinical_notes, exam_date, expiry_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
      [
        customer_id, doctor_name,
        od_sph, od_cyl || 0, od_axis || 0, od_add || 0,
        os_sph, os_cyl || 0, os_axis || 0, os_add || 0,
        pd_mm, near_pd_mm || null, clinical_notes || null, exam_date, expiry_date,
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.delete('/api/prescriptions/:id', async (req, res) => {
  try {
    const result = await db.query(`DELETE FROM prescriptions WHERE prescription_id = $1 RETURNING *`, [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Prescription not found' });
    res.json({ deleted: result.rows[0] });
  } catch (err) {
    handleDbError(res, err);
  }
});

// ============================================================================
// 6. ORDERS & ORDER ITEMS (Triggers + Stored Procedures: sp_record_payment, sp_update_order_status)
// ============================================================================
app.get('/api/orders', async (req, res) => {
  try {
    const { status } = req.query;
    let sql = `SELECT * FROM v_order_summary`;
    const params = [];
    if (status && status !== 'All') {
      params.push(status);
      sql += ` WHERE order_status = $1`;
    }
    sql += ` ORDER BY order_date DESC`;
    const result = await db.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.get('/api/orders/:id/items', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT oi.*, p.product_name, p.product_type, p.sku, p.image_url,
              l.lens_name, l.vision_type, l.coating, l.refractive_index,
              pr.od_sph, pr.od_cyl, pr.od_axis, pr.od_add,
              pr.os_sph, pr.os_cyl, pr.os_axis, pr.os_add,
              pr.pd_mm, pr.near_pd_mm, pr.doctor_name
       FROM order_items oi
       JOIN products p ON oi.product_id = p.product_id
       LEFT JOIN lens_types l ON oi.lens_type_id = l.lens_type_id
       LEFT JOIN prescriptions pr ON oi.prescription_id = pr.prescription_id
       WHERE oi.order_id = $1
       ORDER BY oi.order_item_id ASC`,
      [req.params.id]
    );
    res.json(result.rows);
  } catch (err) {
    handleDbError(res, err);
  }
});

// Transactional Create Order + Line Items + Optional Advance Payment
app.post('/api/orders', async (req, res) => {
  const client = await db.pool.connect();
  try {
    const { customer_id, employee_id, expected_pickup_date, advance_paid, items } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'An order must contain at least one item.' });
    }

    await client.query('BEGIN');

    const orderRes = await client.query(
      `INSERT INTO orders (customer_id, employee_id, expected_pickup_date, order_status, advance_paid)
       VALUES ($1, $2, $3, 'Pending', 0.00) RETURNING order_id`,
      [customer_id, employee_id, expected_pickup_date || null]
    );
    const orderId = orderRes.rows[0].order_id;

    // Insert each item — Triggers automatically validate Rx, ADD, expiry, check stock, deduct inventory & compute total!
    for (const item of items) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, lens_type_id, prescription_id, lens_tint, lab_notes, quantity)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          orderId,
          item.product_id,
          item.lens_type_id || null,
          item.prescription_id || null,
          item.lens_tint || 'Clear',
          item.lab_notes || null,
          parseInt(item.quantity || 1, 10),
        ]
      );
    }

    // Record initial advance payment via Stored Procedure if provided
    const adv = parseFloat(advance_paid || 0);
    if (adv > 0) {
      await client.query(`CALL sp_record_payment($1, $2)`, [orderId, adv]);
    }

    await client.query('COMMIT');

    const summary = await db.query(`SELECT * FROM v_order_summary WHERE order_id = $1`, [orderId]);
    res.status(201).json(summary.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    handleDbError(res, err);
  } finally {
    client.release();
  }
});

app.post('/api/orders/:id/payment', async (req, res) => {
  try {
    const { amount } = req.body;
    await db.query(`CALL sp_record_payment($1, $2)`, [parseInt(req.params.id, 10), parseFloat(amount)]);
    const summary = await db.query(`SELECT * FROM v_order_summary WHERE order_id = $1`, [req.params.id]);
    res.json(summary.rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.patch('/api/orders/:id/status', async (req, res) => {
  try {
    const { order_status } = req.body;
    await db.query(`CALL sp_update_order_status($1, $2)`, [parseInt(req.params.id, 10), order_status]);
    const summary = await db.query(`SELECT * FROM v_order_summary WHERE order_id = $1`, [req.params.id]);
    res.json(summary.rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

// ============================================================================
// 7. SUPPLIERS & EMPLOYEES - Full CRUD
// ============================================================================
app.get('/api/suppliers', async (req, res) => {
  try {
    const result = await db.query(`SELECT * FROM suppliers ORDER BY supplier_id ASC`);
    res.json(result.rows);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.post('/api/suppliers', async (req, res) => {
  try {
    const { company_name, contact_person, phone, email, city } = req.body;
    const result = await db.query(
      `INSERT INTO suppliers (company_name, contact_person, phone, email, city) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [company_name, contact_person, phone, email || null, city]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.get('/api/employees', async (req, res) => {
  try {
    const result = await db.query(`SELECT employee_id, full_name, role, username, phone, email, hire_date FROM employees ORDER BY employee_id ASC`);
    res.json(result.rows);
  } catch (err) {
    handleDbError(res, err);
  }
});

app.post('/api/employees', requireRole('Manager'), async (req, res) => {
  try {
    const { full_name, role, username, password, phone, email, hire_date } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required for new staff accounts.' });
    }
    const result = await db.query(
      `INSERT INTO employees (full_name, role, username, password_hash, phone, email, hire_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING employee_id, full_name, role, username, phone, email, hire_date`,
      [full_name, role, username.trim(), hashPassword(password), phone, email, hire_date || new Date().toISOString().slice(0, 10)]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

// Serve built React frontend in production / single-server mode
const distPath = path.join(__dirname, 'client', 'dist');
app.use(express.static(distPath));
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(distPath, 'index.html'));
  }
});

ensureAuthColumns().finally(() => {
  app.listen(PORT, () => {
    console.log(`OptiVault Optical Shop OLTP Server running at http://localhost:${PORT}`);
  });
});
