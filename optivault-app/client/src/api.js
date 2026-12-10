const API_BASE = '/api';
const TOKEN_KEY = 'optivault_token';

export const getAuthToken = () => localStorage.getItem(TOKEN_KEY) || '';
export const setAuthToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearAuthToken = () => localStorage.removeItem(TOKEN_KEY);

export async function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/login')) {
      clearAuthToken();
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const formatPKR = (amount) =>
  `PKR ${Number(amount || 0).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export function getProductImage(sku = '', productType = '', productName = '', imageUrl = '') {
  if (imageUrl) return imageUrl;
  const s = String(sku).toUpperCase();
  const n = String(productName).toLowerCase();
  const t = String(productType).toLowerCase();

  if (s === 'FRM-RB-001' || n.includes('wayfarer')) return '/images/frame-wayfarer.png';
  if (s === 'FRM-TK-002' || n.includes('rimless') || n.includes('titanium')) return '/images/frame-titanium.png';
  if (s === 'FRM-VG-003' || n.includes('round') || n.includes('wireframe')) return '/images/frame-round-gold.png';
  if (s === 'FRM-CR-004' || n.includes('square') || n.includes('tortoise')) return '/images/frame-tortoise.png';

  if (t === 'sunglasses' || s.startsWith('SUN-') || n.includes('aviator') || n.includes('sun')) {
    return '/images/sun-aviator.png';
  }
  if (t === 'case' || s.startsWith('CAS-') || n.includes('case')) {
    return '/images/case-leather.png';
  }
  return '/images/frame-wayfarer.png';
}
