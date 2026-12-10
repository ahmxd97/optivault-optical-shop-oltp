import React, { useEffect, useState } from 'react';
import { apiRequest, formatPKR, getProductImage } from '../api';

export default function Dashboard({ onNavigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setError('');
      const res = await apiRequest('/dashboard');
      setData(res);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => { load(); }, []);

  if (error) {
    return (
      <div>
        <div className="page-header"><h2>Dashboard</h2></div>
        <div className="alert-box alert-error">
          <strong>Database Connection Error:</strong> {error}. Make sure PostgreSQL is running and <code>Launch_OptiVault.bat</code> has initialized <code>optivault_db</code>.
        </div>
      </div>
    );
  }

  if (!data) return <p>Loading dashboard...</p>;

  const { stats, lowStock, recentOrders } = data;

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Optical Shop Dashboard</h2>
          <p>Real-time store sales, lab orders, and stock alerts</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-primary" onClick={() => onNavigate('orders')}>+ New Order</button>
          <button className="btn btn-secondary" onClick={load}>Refresh</button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card good">
          <div className="kpi-label">Total Revenue</div>
          <div className="kpi-value">{formatPKR(stats.total_revenue)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Pending Receivables</div>
          <div className="kpi-value">{formatPKR(stats.pending_receivables)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Active Lab Orders</div>
          <div className="kpi-value">{stats.active_orders}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Registered Customers</div>
          <div className="kpi-value">{stats.total_customers}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Products in Catalog</div>
          <div className="kpi-value">{stats.total_products}</div>
        </div>
        <div className={`kpi-card ${Number(stats.low_stock_count) > 0 ? 'alert' : ''}`}>
          <div className="kpi-label">Low Stock Alerts</div>
          <div className="kpi-value">{stats.low_stock_count}</div>
        </div>
      </div>

      {/* Golden Ratio Split: 61.8% Recent Orders | 38.2% Low-Stock Visual Alerts */}
      <div className="golden-grid">
        <div className="card">
          <div className="card-title">
            <span>Recent Orders</span>
            <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('orders')}>Inspect Ordered Frames →</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Status</th>
                  <th>Total</th>
                  <th>Balance</th>
                  <th>Payment</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((o) => (
                  <tr key={o.order_id} style={{ cursor: 'pointer' }} onClick={() => onNavigate('orders')}>
                    <td><strong>#{o.order_id}</strong></td>
                    <td>{o.customer_name}<br /><small style={{ color: '#64748b' }}>{o.customer_phone}</small></td>
                    <td>{o.item_count}</td>
                    <td><span className="badge badge-blue">{o.order_status}</span></td>
                    <td>{formatPKR(o.total_amount)}</td>
                    <td>{formatPKR(o.remaining_balance)}</td>
                    <td>
                      <span className={`badge ${o.payment_status === 'Paid' ? 'badge-green' : o.payment_status === 'Partial' ? 'badge-yellow' : 'badge-red'}`}>
                        {o.payment_status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-title">
            <span>Low-Stock Alerts</span>
            <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('inventory')}>Restock</button>
          </div>
          {lowStock.length === 0 ? (
            <div className="inner-panel" style={{ color: '#059669' }}>
              All frames, sunglasses, and cases are adequately stocked.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {lowStock.map((item) => (
                <div key={item.product_id} className="inner-panel order-thumb-row" style={{ justifyContent: 'space-between' }}>
                  <div className="order-thumb-row">
                    <img
                      className="mini-thumb"
                      src={getProductImage(item.sku, item.product_type, item.product_name)}
                      alt={item.product_name}
                    />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{item.product_name}</div>
                      <div style={{ fontSize: '0.76rem', color: '#64748b' }}>{item.brand} · {item.supplier_name}</div>
                    </div>
                  </div>
                  <span className="badge badge-red">{item.stock_quantity} left</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
