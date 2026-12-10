import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api';

export default function SuppliersStaff() {
  const [suppliers, setSuppliers] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [supForm, setSupForm] = useState({ company_name: '', contact_person: '', phone: '', email: '', city: '' });
  const [empForm, setEmpForm] = useState({ full_name: '', role: 'Salesperson', username: '', password: '', phone: '', email: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    try {
      const [s, e] = await Promise.all([apiRequest('/suppliers'), apiRequest('/employees')]);
      setSuppliers(s);
      setEmployees(e);
    } catch (ex) { setErr(ex.message); }
  };

  useEffect(() => { load(); }, []);

  const addSupplier = async (e) => {
    e.preventDefault();
    try {
      setErr('');
      await apiRequest('/suppliers', { method: 'POST', body: JSON.stringify(supForm) });
      setSupForm({ company_name: '', contact_person: '', phone: '', email: '', city: '' });
      setMsg('Supplier added.');
      load();
    } catch (ex) { setErr(ex.message); }
  };

  const addEmployee = async (e) => {
    e.preventDefault();
    try {
      setErr('');
      await apiRequest('/employees', { method: 'POST', body: JSON.stringify(empForm) });
      setEmpForm({ full_name: '', role: 'Salesperson', username: '', password: '', phone: '', email: '' });
      setMsg('New staff user created with login credentials.');
      load();
    } catch (ex) { setErr(ex.message); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Suppliers &amp; Store Staff</h2>
          <p>Admin-only management of eyewear distributors and staff login accounts</p>
        </div>
      </div>

      {msg && <div className="alert-box alert-success">{msg}</div>}
      {err && <div className="alert-box alert-error">{err}</div>}

      <div className="card">
        <div className="card-title"><span>Shop Employees &amp; Login Credentials ({employees.length})</span></div>
        <form onSubmit={addEmployee} className="toolbar">
          <input required placeholder="Full Name" value={empForm.full_name} onChange={(e) => setEmpForm({ ...empForm, full_name: e.target.value })} />
          <select value={empForm.role} onChange={(e) => setEmpForm({ ...empForm, role: e.target.value })}>
            <option value="Manager">Manager</option>
            <option value="Optometrist">Optometrist</option>
            <option value="Salesperson">Salesperson</option>
          </select>
          <input required placeholder="Username" value={empForm.username} onChange={(e) => setEmpForm({ ...empForm, username: e.target.value })} />
          <input required type="password" placeholder="Password" value={empForm.password} onChange={(e) => setEmpForm({ ...empForm, password: e.target.value })} />
          <input required placeholder="Phone" value={empForm.phone} onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })} />
          <input required type="email" placeholder="Email" value={empForm.email} onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })} />
          <button type="submit" className="btn btn-primary btn-sm">+ Create User</button>
        </form>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>ID</th><th>Name</th><th>Role</th><th>Username</th><th>Phone</th><th>Email</th><th>Hire Date</th></tr>
            </thead>
            <tbody>
              {employees.map((e) => (
                <tr key={e.employee_id}>
                  <td>#{e.employee_id}</td>
                  <td><strong>{e.full_name}</strong></td>
                  <td><span className="badge badge-blue">{e.role}</span></td>
                  <td><code>{e.username}</code></td>
                  <td>{e.phone}</td>
                  <td>{e.email}</td>
                  <td>{String(e.hire_date).slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-title"><span>Suppliers ({suppliers.length})</span></div>
        <form onSubmit={addSupplier} className="toolbar">
          <input required placeholder="Company Name" value={supForm.company_name} onChange={(e) => setSupForm({ ...supForm, company_name: e.target.value })} />
          <input required placeholder="Contact Person" value={supForm.contact_person} onChange={(e) => setSupForm({ ...supForm, contact_person: e.target.value })} />
          <input required placeholder="Phone" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} />
          <input placeholder="Email" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} />
          <input required placeholder="City" value={supForm.city} onChange={(e) => setSupForm({ ...supForm, city: e.target.value })} />
          <button type="submit" className="btn btn-primary btn-sm">+ Add Supplier</button>
        </form>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>ID</th><th>Company</th><th>Contact</th><th>Phone</th><th>Email</th><th>City</th></tr>
            </thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.supplier_id}>
                  <td>#{s.supplier_id}</td>
                  <td><strong>{s.company_name}</strong></td>
                  <td>{s.contact_person}</td>
                  <td>{s.phone}</td>
                  <td>{s.email || '—'}</td>
                  <td>{s.city}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
