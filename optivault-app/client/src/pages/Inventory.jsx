import React, { useEffect, useState } from 'react';
import { apiRequest, formatPKR, getProductImage } from '../api';

export default function Inventory() {
  const [tab, setTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [lenses, setLenses] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [filterType, setFilterType] = useState('All');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [showModal, setShowModal] = useState(false);

  const [prodForm, setProdForm] = useState({
    supplier_id: '', sku: '', product_name: '', product_type: 'Frame',
    brand: '', material: '', color: '', unit_price: '', stock_quantity: 10, reorder_level: 5,
    image_data: '', image_url: '',
  });
  const [lensForm, setLensForm] = useState({
    supplier_id: '', lens_name: '', vision_type: 'Single Vision',
    coating: 'Blue-Light Filter + Anti-Glare', refractive_index: '1.56', lens_price: '', stock_quantity: 20,
  });

  const load = async () => {
    try {
      const [p, l, s] = await Promise.all([
        apiRequest(`/products?type=${encodeURIComponent(filterType)}&search=${encodeURIComponent(search)}`),
        apiRequest('/lenses'),
        apiRequest('/suppliers'),
      ]);
      setProducts(p);
      setLenses(l);
      setSuppliers(s);
      if (s.length > 0 && !prodForm.supplier_id) {
        setProdForm((f) => ({ ...f, supplier_id: s[0].supplier_id }));
        setLensForm((f) => ({ ...f, supplier_id: s[0].supplier_id }));
      }
    } catch (e) { setErr(e.message); }
  };

  useEffect(() => { load(); }, [filterType]);

  const handleRestock = async (productId) => {
    const qty = window.prompt('Enter quantity to restock:', '10');
    if (!qty) return;
    try {
      setErr('');
      await apiRequest(`/products/${productId}/restock`, {
        method: 'POST',
        body: JSON.stringify({ quantity: Number(qty) }),
      });
      setMsg(`Restocked product #${productId} by +${qty} units.`);
      load();
    } catch (e) { setErr(e.message); }
  };

  const handleDeleteProduct = async (id) => {
    if (!window.confirm('Delete this product?')) return;
    try {
      setErr('');
      await apiRequest(`/products/${id}`, { method: 'DELETE' });
      setMsg('Product deleted.');
      load();
    } catch (e) { setErr(e.message); }
  };

  const handleImageFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setProdForm((f) => ({ ...f, image_data: String(reader.result || ''), image_url: '' }));
    };
    reader.readAsDataURL(file);
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    try {
      setErr('');
      await apiRequest('/products', { method: 'POST', body: JSON.stringify(prodForm) });
      setShowModal(false);
      setProdForm((f) => ({
        ...f, sku: '', product_name: '', brand: '', material: '', color: '', unit_price: '', image_data: '', image_url: '',
      }));
      setMsg('New eyewear product added with SKU picture.');
      load();
    } catch (ex) { setErr(ex.message); }
  };

  const handleCreateLens = async (e) => {
    e.preventDefault();
    try {
      setErr('');
      await apiRequest('/lenses', { method: 'POST', body: JSON.stringify(lensForm) });
      setShowModal(false);
      setMsg('New lens package added.');
      load();
    } catch (ex) { setErr(ex.message); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Inventory &amp; Optical Lenses</h2>
          <p>Manage frames, sunglasses, protective cases, and prescription lens packages</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          + Add {tab === 'products' ? 'Product' : 'Lens Package'}
        </button>
      </div>

      {msg && <div className="alert-box alert-success">{msg}</div>}
      {err && <div className="alert-box alert-error">{err}</div>}

      <div className="tabs">
        <button className={`tab-btn ${tab === 'products' ? 'active' : ''}`} onClick={() => setTab('products')}>
          Frames, Sunglasses &amp; Cases ({products.length})
        </button>
        <button className={`tab-btn ${tab === 'lenses' ? 'active' : ''}`} onClick={() => setTab('lenses')}>
          Optical Lens Packages ({lenses.length})
        </button>
      </div>

      {tab === 'products' ? (
        <div>
          <div className="card" style={{ padding: '13px 21px' }}>
            <div className="toolbar" style={{ marginBottom: 0 }}>
              <select value={filterType} onChange={(e) => setFilterType(e.target.value)}>
                <option value="All">All Types</option>
                <option value="Frame">Frames</option>
                <option value="Sunglasses">Sunglasses</option>
                <option value="Case">Cases</option>
              </select>
              <input
                placeholder="Search SKU, brand, or name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ minWidth: 260 }}
              />
              <button className="btn btn-secondary" onClick={load}>Search</button>
            </div>
          </div>

          <div className="product-grid">
            {products.map((p) => (
              <div key={p.product_id} className="product-card">
                <div className="golden-media-frame">
                  <img
                    src={getProductImage(p.sku, p.product_type, p.product_name, p.image_url)}
                    alt={p.product_name}
                  />
                  <span className="media-tag">{p.product_type}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>{p.product_name}</div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      {p.brand} · {p.material} · {p.color}
                    </div>
                  </div>
                  <span className={`badge ${p.stock_quantity <= p.reorder_level ? 'badge-red' : 'badge-green'}`}>
                    {p.stock_quantity} in stock
                  </span>
                </div>

                <div className="inner-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>SKU: <code>{p.sku}</code></div>
                    <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#1e3a8a' }}>{formatPKR(p.unit_price)}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-success btn-sm" onClick={() => handleRestock(p.product_id)}>+ Restock</button>
                    <button className="btn btn-danger btn-sm" onClick={() => handleDeleteProduct(p.product_id)}>Delete</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Lens Name</th>
                  <th>Vision Type</th>
                  <th>Coating</th>
                  <th>Index</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Supplier</th>
                </tr>
              </thead>
              <tbody>
                {lenses.map((l) => (
                  <tr key={l.lens_type_id}>
                    <td><strong>{l.lens_name}</strong></td>
                    <td><span className="badge badge-blue">{l.vision_type}</span></td>
                    <td>{l.coating}</td>
                    <td>{l.refractive_index}</td>
                    <td>{formatPKR(l.lens_price)}</td>
                    <td><span className="badge badge-green">{l.stock_quantity}</span></td>
                    <td>{l.supplier_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && tab === 'products' && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3>Add New Eyewear Product</h3>
            <form onSubmit={handleCreateProduct} className="form-grid">
              <div className="form-group">
                <label>SKU</label>
                <input required value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} placeholder="FRM-NEW-005" />
              </div>
              <div className="form-group">
                <label>Product Type</label>
                <select value={prodForm.product_type} onChange={(e) => setProdForm({ ...prodForm, product_type: e.target.value })}>
                  <option value="Frame">Frame</option>
                  <option value="Sunglasses">Sunglasses</option>
                  <option value="Case">Case</option>
                </select>
              </div>
              <div className="form-group full">
                <label>SKU Product Picture (Upload PNG / JPG / WebP)</label>
                <div className="inner-panel" style={{ display: 'flex', gap: 13, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div className="golden-media-frame" style={{ width: 145, flexShrink: 0 }}>
                    <img
                      src={prodForm.image_data || prodForm.image_url || getProductImage(prodForm.sku, prodForm.product_type, prodForm.product_name)}
                      alt="SKU Preview"
                    />
                  </div>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 200 }}>
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImageFile} />
                    <input
                      placeholder="Or paste image URL (optional)..."
                      value={prodForm.image_url}
                      onChange={(e) => setProdForm({ ...prodForm, image_url: e.target.value, image_data: '' })}
                    />
                  </div>
                </div>
              </div>
              <div className="form-group full">
                <label>Product Name</label>
                <input required value={prodForm.product_name} onChange={(e) => setProdForm({ ...prodForm, product_name: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Brand</label>
                <input required value={prodForm.brand} onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Material</label>
                <input required value={prodForm.material} onChange={(e) => setProdForm({ ...prodForm, material: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Color</label>
                <input required value={prodForm.color} onChange={(e) => setProdForm({ ...prodForm, color: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Unit Price (PKR)</label>
                <input type="number" step="0.01" required value={prodForm.unit_price} onChange={(e) => setProdForm({ ...prodForm, unit_price: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Initial Stock</label>
                <input type="number" required value={prodForm.stock_quantity} onChange={(e) => setProdForm({ ...prodForm, stock_quantity: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Supplier</label>
                <select value={prodForm.supplier_id} onChange={(e) => setProdForm({ ...prodForm, supplier_id: e.target.value })}>
                  {suppliers.map((s) => <option key={s.supplier_id} value={s.supplier_id}>{s.company_name}</option>)}
                </select>
              </div>
              <div className="modal-actions full">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Product</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showModal && tab === 'lenses' && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3>Add New Optical Lens Package</h3>
            <form onSubmit={handleCreateLens} className="form-grid">
              <div className="form-group full">
                <label>Lens Name</label>
                <input required value={lensForm.lens_name} onChange={(e) => setLensForm({ ...lensForm, lens_name: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Vision Type</label>
                <select value={lensForm.vision_type} onChange={(e) => setLensForm({ ...lensForm, vision_type: e.target.value })}>
                  <option value="Single Vision">Single Vision</option>
                  <option value="Bifocal">Bifocal</option>
                  <option value="Progressive">Progressive</option>
                  <option value="Zero Power">Zero Power</option>
                </select>
              </div>
              <div className="form-group">
                <label>Refractive Index</label>
                <select value={lensForm.refractive_index} onChange={(e) => setLensForm({ ...lensForm, refractive_index: e.target.value })}>
                  <option value="1.50">1.50</option>
                  <option value="1.56">1.56</option>
                  <option value="1.60">1.60</option>
                  <option value="1.67">1.67</option>
                  <option value="1.74">1.74</option>
                </select>
              </div>
              <div className="form-group full">
                <label>Coating</label>
                <input required value={lensForm.coating} onChange={(e) => setLensForm({ ...lensForm, coating: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Price (PKR)</label>
                <input type="number" step="0.01" required value={lensForm.lens_price} onChange={(e) => setLensForm({ ...lensForm, lens_price: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Stock Quantity</label>
                <input type="number" required value={lensForm.stock_quantity} onChange={(e) => setLensForm({ ...lensForm, stock_quantity: e.target.value })} />
              </div>
              <div className="form-group full">
                <label>Supplier</label>
                <select value={lensForm.supplier_id} onChange={(e) => setLensForm({ ...lensForm, supplier_id: e.target.value })}>
                  {suppliers.map((s) => <option key={s.supplier_id} value={s.supplier_id}>{s.company_name}</option>)}
                </select>
              </div>
              <div className="modal-actions full">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Lens</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
