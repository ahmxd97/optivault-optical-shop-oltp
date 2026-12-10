import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api';

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ full_name: '', phone: '', email: '', address: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    try {
      const res = await apiRequest(`/customers?search=${encodeURIComponent(search)}`);
      setCustomers(res);
    } catch (e) { setErr(e.message); }
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ full_name: '', phone: '', email: '', address: '' });
    setShowModal(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({ full_name: c.full_name, phone: c.phone, email: c.email || '', address: c.address || '' });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setErr('');
      if (editing) {
        await apiRequest(`/customers/${editing.customer_id}`, { method: 'PUT', body: JSON.stringify(form) });
        setMsg('Customer updated.');
      } else {
        await apiRequest('/customers', { method: 'POST', body: JSON.stringify(form) });
        setMsg('New customer registered.');
      }
      setShowModal(false);
      load();
    } catch (ex) { setErr(ex.message); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this customer?')) return;
    try {
      setErr('');
      await apiRequest(`/customers/${id}`, { method: 'DELETE' });
      setMsg('Customer deleted.');
      load();
    } catch (ex) { setErr(ex.message); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Customer Directory</h2>
          <p>Register customers, update contact info, and view prescription/order history counts</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>+ Register Customer</button>
      </div>

      {msg && <div className="alert-box alert-success">{msg}</div>}
      {err && <div className="alert-box alert-error">{err}</div>}

      <div className="card">
        <div className="toolbar">
          <input
            placeholder="Search by name, phone, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ minWidth: 280 }}
          />
          <button className="btn btn-secondary" onClick={load}>Search</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Full Name</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Address</th>
                <th>Rx / Orders</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.customer_id}>
                  <td>#{c.customer_id}</td>
                  <td><strong>{c.full_name}</strong></td>
                  <td>{c.phone}</td>
                  <td>{c.email || '—'}</td>
                  <td>{c.address || '—'}</td>
                  <td>
                    <span className="badge badge-blue">{c.rx_count} Rx</span>{' '}
                    <span className="badge badge-gray">{c.order_count} Orders</span>
                  </td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => openEdit(c)}>Edit</button>
                    <button className="btn btn-danger btn-sm" onClick={() => handleDelete(c.customer_id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3>{editing ? 'Edit Customer' : 'Register New Customer'}</h3>
            <form onSubmit={handleSave} className="form-grid">
              <div className="form-group full">
                <label>Full Name</label>
                <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Phone Number</label>
                <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="0300-1234567" />
              </div>
              <div className="form-group">
                <label>Email</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="form-group full">
                <label>Address</label>
                <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              <div className="modal-actions full">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Customer</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
