import React, { useEffect, useState } from 'react';
import { apiRequest, formatPKR, getProductImage } from '../api';

const STATUSES = ['Pending', 'In Lab', 'Ready for Pickup', 'Delivered', 'Cancelled'];
const LENS_TINTS = [
  'Clear',
  'Blue-Cut Clear',
  'Photochromic Grey',
  'Photochromic Brown',
  'Polarized Green (Sun)',
  'Polarized Grey (Sun)',
  'Amber Anti-Glare Drive',
];

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderItems, setOrderItems] = useState([]);
  const [showCreate, setShowCreate] = useState(false);

  const [customers, setCustomers] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [products, setProducts] = useState([]);
  const [lenses, setLenses] = useState([]);
  const [customerRx, setCustomerRx] = useState([]);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [newOrder, setNewOrder] = useState({
    customer_id: '',
    employee_id: '',
    expected_pickup_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    advance_paid: 0,
    items: [{ product_id: '', lens_type_id: '', prescription_id: '', lens_tint: 'Clear', lab_notes: '', quantity: 1 }],
  });

  const viewDetails = async (order) => {
    setSelectedOrder(order);
    try {
      const items = await apiRequest(`/orders/${order.order_id}/items`);
      setOrderItems(items);
    } catch (e) { setErr(e.message); }
  };

  const load = async () => {
    try {
      const [ord, cust, emp, prod, lens] = await Promise.all([
        apiRequest(`/orders?status=${encodeURIComponent(statusFilter)}`),
        apiRequest('/customers'),
        apiRequest('/employees'),
        apiRequest('/products'),
        apiRequest('/lenses'),
      ]);
      setOrders(ord);
      setCustomers(cust);
      setEmployees(emp);
      setProducts(prod);
      setLenses(lens);

      if (ord.length > 0 && !selectedOrder) {
        viewDetails(ord[0]);
      }

      if (cust.length > 0 && !newOrder.customer_id) {
        setNewOrder((o) => ({
          ...o,
          customer_id: cust[0].customer_id,
          employee_id: emp[0]?.employee_id || '',
          items: [{ product_id: prod[0]?.product_id || '', lens_type_id: '', prescription_id: '', lens_tint: 'Clear', lab_notes: '', quantity: 1 }],
        }));
      }
    } catch (e) { setErr(e.message); }
  };

  useEffect(() => { load(); }, [statusFilter]);

  useEffect(() => {
    if (newOrder.customer_id) {
      apiRequest(`/prescriptions?customer_id=${newOrder.customer_id}`)
        .then(setCustomerRx)
        .catch(() => setCustomerRx([]));
    }
  }, [newOrder.customer_id]);

  const handleStatusChange = async (orderId, nextStatus) => {
    try {
      setErr('');
      const updated = await apiRequest(`/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ order_status: nextStatus }),
      });
      setMsg(`Order #${orderId} status updated to "${nextStatus}".`);
      if (selectedOrder && selectedOrder.order_id === orderId) {
        setSelectedOrder(updated);
      }
      load();
    } catch (e) { setErr(e.message); }
  };

  const handlePayment = async (order) => {
    const amount = window.prompt(
      `Remaining balance for Order #${order.order_id} is ${formatPKR(order.remaining_balance)}.\nEnter payment amount (PKR):`,
      order.remaining_balance
    );
    if (!amount) return;
    try {
      setErr('');
      const updated = await apiRequest(`/orders/${order.order_id}/payment`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(amount) }),
      });
      setMsg(`Recorded payment of ${formatPKR(amount)} on Order #${order.order_id}.`);
      if (selectedOrder && selectedOrder.order_id === order.order_id) {
        setSelectedOrder(updated);
      }
      load();
    } catch (e) { setErr(e.message); }
  };

  const updateLineItem = (idx, field, value) => {
    setNewOrder((prev) => {
      const items = [...prev.items];
      items[idx] = { ...items[idx], [field]: value };
      return { ...prev, items };
    });
  };

  const addLineItem = () => {
    setNewOrder((prev) => ({
      ...prev,
      items: [...prev.items, { product_id: products[0]?.product_id || '', lens_type_id: '', prescription_id: '', lens_tint: 'Clear', lab_notes: '', quantity: 1 }],
    }));
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    try {
      setErr('');
      const created = await apiRequest('/orders', { method: 'POST', body: JSON.stringify(newOrder) });
      setShowCreate(false);
      setMsg(`Order #${created.order_id} placed successfully. Total: ${formatPKR(created.total_amount)}.`);
      viewDetails(created);
      load();
    } catch (ex) { setErr(ex.message); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Orders &amp; Lab Fitting Workflow</h2>
          <p>Select any order to inspect ordered frames, lens index/coating/tint, and clinical Rx lab cutting ticket</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)}>+ Create New Order</button>
      </div>

      {msg && <div className="alert-box alert-success">{msg}</div>}
      {err && <div className="alert-box alert-error">{err}</div>}

      {/* Golden Ratio Split: 61.8% Orders Table | 38.2% Visual Frame + Lab Rx Inspector */}
      <div className="golden-grid">
        <div className="card">
          <div className="toolbar">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="All">All Order Statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Workflow Status</th>
                  <th>Total / Balance</th>
                  <th>Payment</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr
                    key={o.order_id}
                    className={selectedOrder?.order_id === o.order_id ? 'selected-row' : ''}
                    style={{ cursor: 'pointer' }}
                    onClick={() => viewDetails(o)}
                  >
                    <td><strong>#{o.order_id}</strong></td>
                    <td>
                      <strong>{o.customer_name}</strong><br />
                      <small style={{ color: '#64748b' }}>{o.customer_phone}</small>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select
                        value={o.order_status}
                        onChange={(e) => handleStatusChange(o.order_id, e.target.value)}
                        style={{ padding: '5px 8px', fontSize: '0.8rem' }}
                      >
                        {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </td>
                    <td>
                      <strong>{formatPKR(o.total_amount)}</strong><br />
                      <small style={{ color: '#64748b' }}>Bal: {formatPKR(o.remaining_balance)}</small>
                    </td>
                    <td>
                      <span className={`badge ${o.payment_status === 'Paid' ? 'badge-green' : o.payment_status === 'Partial' ? 'badge-yellow' : 'badge-red'}`}>
                        {o.payment_status}
                      </span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()} style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => viewDetails(o)}>Lab Ticket ({o.item_count})</button>
                      {Number(o.remaining_balance) > 0 && o.order_status !== 'Cancelled' && (
                        <button className="btn btn-success btn-sm" onClick={() => handlePayment(o)}>Pay</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 38.2% Concentric Visual Eyewear & Lab Cutting Ticket Inspector */}
        <div className="card">
          <div className="card-title">
            <span>{selectedOrder ? `Order #${selectedOrder.order_id} — Lab Ticket` : 'Select an Order'}</span>
            {selectedOrder && <span className="badge badge-blue">{selectedOrder.order_status}</span>}
          </div>

          {!selectedOrder ? (
            <div className="inner-panel" style={{ color: '#64748b' }}>
              Click any order on the left to inspect ordered frames, lens specs, and prescription cutting details.
            </div>
          ) : (
            <div>
              <div className="inner-panel" style={{ marginBottom: 13, fontSize: '0.84rem' }}>
                <div><strong>Customer:</strong> {selectedOrder.customer_name}</div>
                <div><strong>Handled By:</strong> {selectedOrder.handled_by}</div>
                <div><strong>Expected Pickup:</strong> {selectedOrder.expected_pickup_date ? String(selectedOrder.expected_pickup_date).slice(0, 10) : '—'}</div>
                <div style={{ marginTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                  <span>Total: <strong>{formatPKR(selectedOrder.total_amount)}</strong></span>
                  <span>Paid: <strong>{formatPKR(selectedOrder.advance_paid)}</strong></span>
                </div>
              </div>

              {orderItems.map((it) => (
                <div key={it.order_item_id} className="order-item-visual">
                  <div className="golden-media-frame">
                    <img
                      src={getProductImage(it.sku, it.product_type, it.product_name, it.image_url)}
                      alt={it.product_name}
                    />
                    <span className="media-tag">{it.product_type} × {it.quantity}</span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.93rem' }}>{it.product_name}</div>
                      <div style={{ fontSize: '0.76rem', color: '#64748b' }}>SKU: <code>{it.sku}</code></div>
                    </div>
                    <strong style={{ color: '#1e3a8a' }}>{formatPKR(it.line_subtotal)}</strong>
                  </div>

                  {/* Lens Specifications */}
                  {it.lens_name ? (
                    <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: 8, padding: 9, fontSize: '0.78rem' }}>
                      <div style={{ fontWeight: 700, color: '#1e3a8a', marginBottom: 4 }}>
                        Lens: {it.lens_name} ({it.vision_type})
                      </div>
                      <div style={{ color: '#475569' }}>
                        Index <strong>{it.refractive_index}</strong> · {it.coating} · Tint: <strong>{it.lens_tint || 'Clear'}</strong>
                      </div>
                      {it.prescription_id && (
                        <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px dashed #cbd5e1', fontFamily: 'monospace', fontSize: '0.76rem' }}>
                          <div><strong>OD (R):</strong> SPH {it.od_sph} | CYL {it.od_cyl} | AX {it.od_axis}° {Number(it.od_add) > 0 ? `| ADD +${it.od_add}` : ''}</div>
                          <div><strong>OS (L):</strong> SPH {it.os_sph} | CYL {it.os_cyl} | AX {it.os_axis}° {Number(it.os_add) > 0 ? `| ADD +${it.os_add}` : ''}</div>
                          <div><strong>PD:</strong> {it.pd_mm} mm {it.near_pd_mm ? `(Near: ${it.near_pd_mm} mm)` : ''} · Rx #{it.prescription_id}</div>
                        </div>
                      )}
                      {it.lab_notes && (
                        <div style={{ marginTop: 5, color: '#92400e', fontStyle: 'italic' }}>
                          Lab Note: {it.lab_notes}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="badge badge-gray" style={{ alignSelf: 'flex-start' }}>Standalone Item (No Optical Lens)</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showCreate && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3>Create New Optical Order</h3>
            <form onSubmit={handleCreateOrder}>
              <div className="form-grid" style={{ marginBottom: 14 }}>
                <div className="form-group">
                  <label>Customer</label>
                  <select required value={newOrder.customer_id} onChange={(e) => setNewOrder({ ...newOrder, customer_id: e.target.value })}>
                    {customers.map((c) => <option key={c.customer_id} value={c.customer_id}>{c.full_name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Staff / Salesperson</label>
                  <select required value={newOrder.employee_id} onChange={(e) => setNewOrder({ ...newOrder, employee_id: e.target.value })}>
                    {employees.map((em) => <option key={em.employee_id} value={em.employee_id}>{em.full_name} ({em.role})</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Expected Pickup Date</label>
                  <input type="date" value={newOrder.expected_pickup_date} onChange={(e) => setNewOrder({ ...newOrder, expected_pickup_date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Advance Deposit (PKR)</label>
                  <input type="number" min="0" value={newOrder.advance_paid} onChange={(e) => setNewOrder({ ...newOrder, advance_paid: e.target.value })} />
                </div>
              </div>

              <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>Order Line Items &amp; Lens Specifications</strong>
                <button type="button" className="btn btn-secondary btn-sm" onClick={addLineItem}>+ Add Another Item</button>
              </div>

              {newOrder.items.map((item, idx) => {
                const chosenProd = products.find((p) => String(p.product_id) === String(item.product_id));
                const chosenRx = customerRx.find((r) => String(r.prescription_id) === String(item.prescription_id));
                const highPower = chosenRx && Math.max(Math.abs(Number(chosenRx.od_sph)), Math.abs(Number(chosenRx.os_sph))) >= 4.0;
                const hasAdd = chosenRx && (Number(chosenRx.od_add) > 0 || Number(chosenRx.os_add) > 0);

                return (
                  <div key={idx} className="inner-panel" style={{ marginBottom: 12 }}>
                    {chosenProd && (
                      <div className="order-thumb-row" style={{ marginBottom: 10 }}>
                        <img
                          className="mini-thumb"
                          src={getProductImage(chosenProd.sku, chosenProd.product_type, chosenProd.product_name, chosenProd.image_url)}
                          alt={chosenProd.product_name}
                        />
                        <div style={{ fontSize: '0.82rem' }}>
                          <strong>{chosenProd.product_name}</strong> ({chosenProd.brand}) · {formatPKR(chosenProd.unit_price)}
                        </div>
                      </div>
                    )}
                    <div className="form-grid">
                      <div className="form-group">
                        <label>Product (Frame / Sunglasses / Case)</label>
                        <select value={item.product_id} onChange={(e) => updateLineItem(idx, 'product_id', e.target.value)}>
                          {products.map((p) => (
                            <option key={p.product_id} value={p.product_id}>
                              [{p.product_type}] {p.product_name} ({formatPKR(p.unit_price)} · {p.stock_quantity} left)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Quantity</label>
                        <input type="number" min="1" value={item.quantity} onChange={(e) => updateLineItem(idx, 'quantity', e.target.value)} />
                      </div>
                      <div className="form-group">
                        <label>Optical Lens Package (Index &amp; Coating)</label>
                        <select value={item.lens_type_id} onChange={(e) => updateLineItem(idx, 'lens_type_id', e.target.value)}>
                          <option value="">No Lens (Frame/Sunglasses/Case Only)</option>
                          {lenses.map((l) => (
                            <option key={l.lens_type_id} value={l.lens_type_id}>
                              {l.lens_name} ({l.vision_type} · Idx {l.refractive_index} · {formatPKR(l.lens_price)})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Customer Prescription (Required for Rx Lenses)</label>
                        <select value={item.prescription_id} onChange={(e) => updateLineItem(idx, 'prescription_id', e.target.value)}>
                          <option value="">None</option>
                          {customerRx.map((r) => (
                            <option key={r.prescription_id} value={r.prescription_id}>
                              Rx #{r.prescription_id} (OD {r.od_sph} / OS {r.os_sph}{Number(r.od_add) > 0 ? ` · ADD +${r.od_add}` : ''} · {r.rx_status})
                            </option>
                          ))}
                        </select>
                      </div>

                      {item.lens_type_id && (
                        <>
                          <div className="form-group">
                            <label>Lens Tint / Finish</label>
                            <select value={item.lens_tint} onChange={(e) => updateLineItem(idx, 'lens_tint', e.target.value)}>
                              {LENS_TINTS.map((t) => <option key={t} value={t}>{t}</option>)}
                            </select>
                          </div>
                          <div className="form-group">
                            <label>Workshop / Lab Fitting Notes</label>
                            <input
                              value={item.lab_notes}
                              onChange={(e) => updateLineItem(idx, 'lab_notes', e.target.value)}
                              placeholder="e.g. Rimless edge polish, UV400 clip"
                            />
                          </div>
                        </>
                      )}
                    </div>

                    {chosenRx && (
                      <div style={{ marginTop: 8, padding: '8px 10px', background: '#eff6ff', borderRadius: 8, fontSize: '0.78rem', color: '#1e3a8a' }}>
                        <strong>Selected Rx #{chosenRx.prescription_id}:</strong> OD ({chosenRx.od_sph} / {chosenRx.od_cyl} × {chosenRx.od_axis}°{Number(chosenRx.od_add) > 0 ? ` ADD +${chosenRx.od_add}` : ''}) · OS ({chosenRx.os_sph} / {chosenRx.os_cyl} × {chosenRx.os_axis}°{Number(chosenRx.os_add) > 0 ? ` ADD +${chosenRx.os_add}` : ''}) · PD {chosenRx.pd_mm}mm
                        {highPower && <div style={{ color: '#b45309', marginTop: 3 }}>Tip: High prescription power detected — High-Index 1.67 UltraThin lens recommended!</div>}
                        {hasAdd && <div style={{ color: '#065f46', marginTop: 3 }}>Tip: Reading ADD present — compatible with Bifocal &amp; Progressive lenses.</div>}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Place Order</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
