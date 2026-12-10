import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api';

function getOpticalAdvice(r) {
  const maxSph = Math.max(Math.abs(Number(r.od_sph || 0)), Math.abs(Number(r.os_sph || 0)));
  const hasAdd = Number(r.od_add || 0) > 0 || Number(r.os_add || 0) > 0;
  const tips = [];
  if (hasAdd) tips.push('Bifocal / Progressive (ADD)');
  if (maxSph >= 4.0) tips.push('High-Index 1.67+ Advised');
  else if (maxSph >= 2.0) tips.push('Index 1.56 / 1.60 Recommended');
  return tips;
}

export default function Prescriptions() {
  const [list, setList] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const twoYears = new Date(Date.now() + 730 * 86400000).toISOString().slice(0, 10);

  const [form, setForm] = useState({
    customer_id: '', doctor_name: 'Dr. Ayesha Siddiqa (In-Store)',
    od_sph: '-1.50', od_cyl: '-0.25', od_axis: '90', od_add: '0.00',
    os_sph: '-1.75', os_cyl: '-0.50', os_axis: '85', os_add: '0.00',
    pd_mm: '62.0', near_pd_mm: '', clinical_notes: '', exam_date: today, expiry_date: twoYears,
  });

  const load = async () => {
    try {
      const [rx, cust] = await Promise.all([apiRequest('/prescriptions'), apiRequest('/customers')]);
      setList(rx);
      setCustomers(cust);
      if (cust.length > 0 && !form.customer_id) {
        setForm((f) => ({ ...f, customer_id: cust[0].customer_id }));
      }
    } catch (e) { setErr(e.message); }
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      setErr('');
      await apiRequest('/prescriptions', { method: 'POST', body: JSON.stringify(form) });
      setShowModal(false);
      setMsg('Clinical eye prescription recorded.');
      load();
    } catch (ex) { setErr(ex.message); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this prescription?')) return;
    try {
      setErr('');
      await apiRequest(`/prescriptions/${id}`, { method: 'DELETE' });
      setMsg('Prescription removed.');
      load();
    } catch (ex) { setErr(ex.message); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Clinical Eye Prescriptions</h2>
          <p>OD/OS Sphere, Cylinder, Axis, Reading Addition (ADD), Distance/Near PD &amp; Lens Recommendations</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Record Prescription</button>
      </div>

      {msg && <div className="alert-box alert-success">{msg}</div>}
      {err && <div className="alert-box alert-error">{err}</div>}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Rx #</th>
                <th>Customer &amp; Doctor</th>
                <th>Right Eye (OD)</th>
                <th>Left Eye (OS)</th>
                <th>PD / Near PD</th>
                <th>Lens Guidance &amp; Notes</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const tips = getOpticalAdvice(r);
                return (
                  <tr key={r.prescription_id}>
                    <td><strong>#{r.prescription_id}</strong></td>
                    <td>
                      <strong>{r.customer_name}</strong><br />
                      <small style={{ color: '#64748b' }}>{r.doctor_name}</small>
                    </td>
                    <td>
                      SPH <strong>{r.od_sph}</strong> / CYL {r.od_cyl} / AX {r.od_axis}°
                      {Number(r.od_add) > 0 && <><br /><span className="badge badge-yellow">ADD +{r.od_add}</span></>}
                    </td>
                    <td>
                      SPH <strong>{r.os_sph}</strong> / CYL {r.os_cyl} / AX {r.os_axis}°
                      {Number(r.os_add) > 0 && <><br /><span className="badge badge-yellow">ADD +{r.os_add}</span></>}
                    </td>
                    <td>
                      <strong>{r.pd_mm} mm</strong>
                      {r.near_pd_mm && <><br /><small style={{ color: '#64748b' }}>Near: {r.near_pd_mm} mm</small></>}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 4 }}>
                        {tips.map((t, i) => <span key={i} className="badge badge-blue">{t}</span>)}
                      </div>
                      {r.clinical_notes && <small style={{ color: '#475569' }}>{r.clinical_notes}</small>}
                    </td>
                    <td>
                      <span className={`badge ${r.rx_status === 'Active' ? 'badge-green' : 'badge-red'}`}>
                        {r.rx_status}
                      </span><br />
                      <small style={{ color: '#64748b' }}>Exp: {String(r.expiry_date).slice(0, 10)}</small>
                    </td>
                    <td>
                      <button className="btn btn-danger btn-sm" onClick={() => handleDelete(r.prescription_id)}>Delete</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3>Record Clinical Eye Prescription</h3>
            <form onSubmit={handleCreate} className="form-grid">
              <div className="form-group">
                <label>Customer</label>
                <select required value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })}>
                  {customers.map((c) => <option key={c.customer_id} value={c.customer_id}>{c.full_name} ({c.phone})</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Doctor / Optometrist Name</label>
                <input required value={form.doctor_name} onChange={(e) => setForm({ ...form, doctor_name: e.target.value })} />
              </div>

              <div className="form-group">
                <label>Right Eye (OD) SPH (-20 to +20)</label>
                <input type="number" step="0.25" required value={form.od_sph} onChange={(e) => setForm({ ...form, od_sph: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Left Eye (OS) SPH (-20 to +20)</label>
                <input type="number" step="0.25" required value={form.os_sph} onChange={(e) => setForm({ ...form, os_sph: e.target.value })} />
              </div>

              <div className="form-group">
                <label>Right Eye (OD) CYL (Astigmatism)</label>
                <input type="number" step="0.25" value={form.od_cyl} onChange={(e) => setForm({ ...form, od_cyl: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Left Eye (OS) CYL (Astigmatism)</label>
                <input type="number" step="0.25" value={form.os_cyl} onChange={(e) => setForm({ ...form, os_cyl: e.target.value })} />
              </div>

              <div className="form-group">
                <label>Right Eye (OD) Axis (0°–180°)</label>
                <input type="number" min="0" max="180" value={form.od_axis} onChange={(e) => setForm({ ...form, od_axis: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Left Eye (OS) Axis (0°–180°)</label>
                <input type="number" min="0" max="180" value={form.os_axis} onChange={(e) => setForm({ ...form, os_axis: e.target.value })} />
              </div>

              <div className="form-group">
                <label>Right Eye (OD) Reading ADD (0.00–4.00)</label>
                <input type="number" step="0.25" min="0" max="4" value={form.od_add} onChange={(e) => setForm({ ...form, od_add: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Left Eye (OS) Reading ADD (0.00–4.00)</label>
                <input type="number" step="0.25" min="0" max="4" value={form.os_add} onChange={(e) => setForm({ ...form, os_add: e.target.value })} />
              </div>

              <div className="form-group">
                <label>Distance PD (mm)</label>
                <input type="number" step="0.5" required value={form.pd_mm} onChange={(e) => setForm({ ...form, pd_mm: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Near PD (mm, optional for Reading/Progressive)</label>
                <input type="number" step="0.5" value={form.near_pd_mm} onChange={(e) => setForm({ ...form, near_pd_mm: e.target.value })} placeholder="e.g. 60.0" />
              </div>

              <div className="form-group">
                <label>Exam Date</label>
                <input type="date" required value={form.exam_date} onChange={(e) => setForm({ ...form, exam_date: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Expiry Date</label>
                <input type="date" required value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} />
              </div>

              <div className="form-group full">
                <label>Clinical / Optometrist Notes</label>
                <input
                  value={form.clinical_notes}
                  onChange={(e) => setForm({ ...form, clinical_notes: e.target.value })}
                  placeholder="e.g. High myopia — recommend 1.67 high-index Blue-Cut lens"
                />
              </div>

              <div className="modal-actions full">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Prescription</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
