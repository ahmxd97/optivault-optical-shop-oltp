import React, { useEffect, useState } from 'react';
import { apiRequest, clearAuthToken, getAuthToken } from './api';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import Customers from './pages/Customers';
import Prescriptions from './pages/Prescriptions';
import Orders from './pages/Orders';
import SuppliersStaff from './pages/SuppliersStaff';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', roles: ['Manager', 'Salesperson', 'Optometrist'] },
  { id: 'orders', label: 'Orders & Lab Workflow', roles: ['Manager', 'Salesperson'] },
  { id: 'inventory', label: 'Inventory & Lenses', roles: ['Manager', 'Salesperson', 'Optometrist'] },
  { id: 'customers', label: 'Customers', roles: ['Manager', 'Salesperson', 'Optometrist'] },
  { id: 'prescriptions', label: 'Eye Prescriptions', roles: ['Manager', 'Salesperson', 'Optometrist'] },
  { id: 'admin', label: 'Suppliers & Staff', roles: ['Manager'] },
];

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setChecking(false);
      return;
    }
    apiRequest('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => { clearAuthToken(); setUser(null); })
      .finally(() => setChecking(false));
  }, []);

  const handleLogout = async () => {
    try { await apiRequest('/auth/logout', { method: 'POST' }); } catch {}
    clearAuthToken();
    setUser(null);
    setActiveTab('dashboard');
  };

  if (checking) return <div style={{ padding: 40, textAlign: 'center' }}>Loading OptiVault...</div>;
  if (!user) return <Login onLoginSuccess={(u) => { setUser(u); setActiveTab('dashboard'); }} />;

  const allowedNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const renderPage = () => {
    switch (activeTab) {
      case 'dashboard': return <Dashboard onNavigate={setActiveTab} />;
      case 'orders': return <Orders />;
      case 'inventory': return <Inventory />;
      case 'customers': return <Customers />;
      case 'prescriptions': return <Prescriptions />;
      case 'admin': return user.role === 'Manager' ? <SuppliersStaff /> : <Dashboard onNavigate={setActiveTab} />;
      default: return <Dashboard onNavigate={setActiveTab} />;
    }
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="concentric-mark" aria-hidden="true">
            <div className="concentric-mark-core" />
          </div>
          <div>
            <h1>OptiVault</h1>
            <p>Optical Shop System</p>
          </div>
        </div>
        <nav>
          {allowedNav.map((item) => (
            <button
              key={item.id}
              className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div style={{ marginBottom: 8 }}>
            <strong style={{ color: '#ffffff' }}>{user.full_name}</strong><br />
            <span style={{ color: '#60a5fa', fontWeight: 600 }}>{user.role}</span> · <code>@{user.username}</code>
          </div>
          <button
            className="btn btn-secondary btn-sm"
            style={{ width: '100%', background: 'rgba(255,255,255,0.12)', color: '#ffffff' }}
            onClick={handleLogout}
          >
            Sign Out
          </button>
        </div>
      </aside>
      <main className="main">{renderPage()}</main>
    </div>
  );
}
