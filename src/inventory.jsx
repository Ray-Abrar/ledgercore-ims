import React, { useState, useEffect, useMemo, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  getDocs,
} from 'firebase/firestore';
import {
  LayoutDashboard,
  Package,
  ScrollText,
  MapPin,
  ShoppingCart,
  ShieldCheck,
  Settings,
  Search,
  Plus,
  ScanBarcode,
  AlertTriangle,
  ArrowLeftRight,
  Download,
  Upload,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Edit3,
  Trash2,
  SlidersHorizontal,
  Lock,
  Layers,
  DollarSign,
  Boxes,
  ChevronRight,
  Menu,
  X,
  Info,
  RotateCcw,
  Truck,
  ClipboardCheck,
  Building2,
  Tag,
  Ruler,
  FileSpreadsheet,
  Archive,
  CheckSquare,
  Square,
  ExternalLink,
  Navigation,
  Phone,
  User,
  Globe,
  Compass,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

// ---------------------------------------------------------------------------
// 1. Firebase Initialization (graceful fallback if config is absent)
// ---------------------------------------------------------------------------
const hasFirebaseConfig =
  typeof __firebase_config !== 'undefined' && __firebase_config;
let app = null;
let auth = null;
let db = null;
if (hasFirebaseConfig) {
  try {
    const firebaseConfig = JSON.parse(__firebase_config);
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (e) {
    console.warn('Firebase init skipped; running in local mode:', e);
  }
}
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

const publicCol = (name) =>
  collection(db, 'artifacts', appId, 'public', 'data', name);
const publicDoc = (name, id) =>
  doc(db, 'artifacts', appId, 'public', 'data', name, id);

// ---------------------------------------------------------------------------
// 2. Constants & RBAC Configuration
// ---------------------------------------------------------------------------
const ROLES = [
  'Admin / Owner',
  'Inventory Manager',
  'Buyer / Procurement',
  'Warehouse Associate',
  'Auditor (Read-Only)',
];

const ROLE_PERMISSIONS = {
  'Admin / Owner': {
    canViewCost: true,
    canEditItems: true,
    canDeleteItems: true,
    canRecordMovement: true,
    canManagePO: true,
    canReceivePO: true,
    canManageLocations: true,
    canEditSettings: true,
    canViewAudit: true,
    canReverseLedger: true,
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  'Inventory Manager': {
    canViewCost: true,
    canEditItems: true,
    canDeleteItems: true,
    canRecordMovement: true,
    canManagePO: false,
    canReceivePO: true,
    canManageLocations: true,
    canEditSettings: false,
    canViewAudit: true,
    canReverseLedger: true,
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  'Buyer / Procurement': {
    canViewCost: true,
    canEditItems: false,
    canDeleteItems: false,
    canRecordMovement: false,
    canManagePO: true,
    canReceivePO: false,
    canManageLocations: false,
    canEditSettings: false,
    canViewAudit: false,
    canReverseLedger: false,
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  'Warehouse Associate': {
    canViewCost: false,
    canEditItems: false,
    canDeleteItems: false,
    canRecordMovement: true,
    canManagePO: false,
    canReceivePO: true,
    canManageLocations: false,
    canEditSettings: false,
    canViewAudit: false,
    canReverseLedger: false,
    badgeClass: 'bg-slate-200 text-slate-800 border-slate-300',
  },
  'Auditor (Read-Only)': {
    canViewCost: true,
    canEditItems: false,
    canDeleteItems: false,
    canRecordMovement: false,
    canManagePO: false,
    canReceivePO: false,
    canManageLocations: false,
    canEditSettings: false,
    canViewAudit: true,
    canReverseLedger: false,
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
  },
};

const FACILITY_TYPES = [
  'Warehouse',
  'Retail Store',
  'Distribution Center',
  '3PL / Partner',
  'Cross-Dock',
];

const DEFAULT_SETTINGS = {
  id: 'org-settings',
  orgName: 'LedgerCore Operations',
  currency: 'USD',
  lowStockBehavior: 'highlight',
  googleMapsApiKey: '',
  distanceUnit: 'mi',
  categories: ['Laptops', 'Networking', 'Peripherals', 'Monitors', 'Supplies', 'Raw Materials'],
  uoms: ['EA', 'BOX', 'ROLL', 'PACK', 'KG', 'L', 'SET'],
  reasonCodes: [
    { code: 'PO_RECEIVE', label: 'PO Receive', color: 'bg-emerald-100 text-emerald-800' },
    { code: 'SALE', label: 'Sale / Issue', color: 'bg-rose-100 text-rose-800' },
    { code: 'CYCLE_COUNT', label: 'Cycle Count', color: 'bg-purple-100 text-purple-800' },
    { code: 'ADJUSTMENT', label: 'Manual Adjustment', color: 'bg-indigo-100 text-indigo-800' },
    { code: 'TRANSFER_OUT', label: 'Transfer Out', color: 'bg-amber-100 text-amber-800' },
    { code: 'TRANSFER_IN', label: 'Transfer In', color: 'bg-sky-100 text-sky-800' },
    { code: 'DAMAGE', label: 'Damage / Loss', color: 'bg-red-100 text-red-800' },
    { code: 'RETURN_RMA', label: 'Return / RMA', color: 'bg-teal-100 text-teal-800' },
    { code: 'RESERVE', label: 'Reserve Stock', color: 'bg-orange-100 text-orange-800' },
    { code: 'RELEASE', label: 'Release Reserve', color: 'bg-cyan-100 text-cyan-800' },
    { code: 'REVERSAL', label: 'Ledger Reversal', color: 'bg-slate-200 text-slate-800' },
  ],
  attributeTemplates: ['Batch/Lot', 'Expiry Date', 'Warranty', 'Color', 'Size', 'Serial #'],
};

const CURRENCY_SYMBOLS = { USD: '$', EUR: '€', GBP: '£', CAD: 'C$', AUD: 'A$', JPY: '¥' };
const CHART_COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6'];

// ---------------------------------------------------------------------------
// 3. Utility & Geo Helpers
// ---------------------------------------------------------------------------
const genUUID = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'req-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36);
};

const shortId = (id) => (id ? String(id).slice(0, 8) : '—');

const formatCurrency = (val, currency = 'USD') => {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'JPY' ? 0 : 2,
    }).format(Number(val) || 0);
  } catch {
    return `${CURRENCY_SYMBOLS[currency] || '$'}${(Number(val) || 0).toFixed(2)}`;
  }
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

// Haversine straight-line distance calculator
const computeDistance = (lat1, lng1, lat2, lng2, unit = 'mi') => {
  if (
    lat1 == null ||
    lng1 == null ||
    lat2 == null ||
    lng2 == null ||
    isNaN(Number(lat1)) ||
    isNaN(Number(lng1)) ||
    isNaN(Number(lat2)) ||
    isNaN(Number(lng2))
  ) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = unit === 'km' ? 6371 : 3958.8;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLng = toRad(Number(lng2) - Number(lng1));
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(Number(lat1))) *
      Math.cos(toRad(Number(lat2))) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const dist = R * c;
  return `${dist.toFixed(1)} ${unit}`;
};

const googleMapsPlaceUrl = (loc) => {
  if (!loc) return 'https://www.google.com/maps';
  if (loc.lat != null && loc.lng != null) {
    return `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    loc.formattedAddress || loc.name || ''
  )}`;
};

const googleMapsRouteUrl = (origin, destination) => {
  const fmt = (l) =>
    l?.lat != null && l?.lng != null
      ? `${l.lat},${l.lng}`
      : encodeURIComponent(l?.formattedAddress || l?.name || '');
  return `https://www.google.com/maps/dir/?api=1&origin=${fmt(origin)}&destination=${fmt(destination)}`;
};

// Dynamically load Google Maps JS API with Places library
let gmapsLoadingPromise = null;
const loadGoogleMapsScript = (apiKey) => {
  if (!apiKey) return Promise.reject(new Error('No API key'));
  if (window.google?.maps?.places) return Promise.resolve(window.google.maps);
  if (gmapsLoadingPromise) return gmapsLoadingPromise;

  gmapsLoadingPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-google-maps-places="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google.maps));
      existing.addEventListener('error', reject);
      return;
    }
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.dataset.googleMapsPlaces = '1';
    script.onload = () => resolve(window.google.maps);
    script.onerror = (err) => {
      gmapsLoadingPromise = null;
      reject(err);
    };
    document.head.appendChild(script);
  });
  return gmapsLoadingPromise;
};

// ---------------------------------------------------------------------------
// 4. Seed Data (Facilities with Real Coordinates)
// ---------------------------------------------------------------------------
const SEED_LOCATIONS = [
  {
    id: 'loc-main-wh',
    code: 'MW-BK',
    name: 'Brooklyn Main Warehouse',
    warehouse: 'Brooklyn Main Warehouse',
    zone: 'Zone A',
    type: 'Warehouse',
    formattedAddress: '140 58th St, Brooklyn, NY 11220, USA',
    placeId: 'ChIJ_seed_brooklyn_wh',
    lat: 40.6461,
    lng: -74.0226,
    phone: '+1 (718) 555-0142',
    manager: 'Marcus Vance',
    status: 'Active',
  },
  {
    id: 'loc-bayridge',
    code: 'BR-ST',
    name: 'Bay Ridge Retail Store',
    warehouse: 'Bay Ridge Retail Store',
    zone: 'Backroom',
    type: 'Retail Store',
    formattedAddress: '8602 4th Ave, Brooklyn, NY 11209, USA',
    placeId: 'ChIJ_seed_bayridge',
    lat: 40.6219,
    lng: -74.0281,
    phone: '+1 (718) 555-0198',
    manager: 'Elena Rostova',
    status: 'Active',
  },
  {
    id: 'loc-nyc-store',
    code: 'MAN-FL',
    name: 'Manhattan Flagship Store',
    warehouse: 'Manhattan Flagship Store',
    zone: 'Stockroom B',
    type: 'Retail Store',
    formattedAddress: '450 Broadway, New York, NY 10013, USA',
    placeId: 'ChIJ_seed_manhattan',
    lat: 40.7209,
    lng: -74.0007,
    phone: '+1 (212) 555-0115',
    manager: 'Samira Chen',
    status: 'Active',
  },
  {
    id: 'loc-nj-dc',
    code: 'NJ-DC1',
    name: 'Newark Distribution Center',
    warehouse: 'Newark Distribution Center',
    zone: 'Bay 3',
    type: 'Distribution Center',
    formattedAddress: '320 Corbin St, Newark, NJ 07114, USA',
    placeId: 'ChIJ_seed_newark_dc',
    lat: 40.6881,
    lng: -74.1489,
    phone: '+1 (973) 555-0177',
    manager: 'David Park',
    status: 'Active',
  },
];

const SEED_ITEMS = [
  {
    id: 'item-1', sku: 'ELC-MBP-14', name: 'MacBook Pro 14" M3', category: 'Laptops', uom: 'EA',
    reorderPoint: 10, targetPar: 25, unitCost: 1420, retailPrice: 1999, barcode: '8801001001',
    supplier: 'Ingram Micro Tech', status: 'Active', description: 'Apple M3 Pro 18GB/512GB Space Black',
    attributes: { Warranty: '1 Year', Color: 'Space Black' },
  },
  {
    id: 'item-2', sku: 'NET-SW-24P', name: 'UniFi 24-Port PoE Switch', category: 'Networking', uom: 'EA',
    reorderPoint: 8, targetPar: 20, unitCost: 295, retailPrice: 449, barcode: '8801001002',
    supplier: 'Ingram Micro Tech', status: 'Active', description: 'Layer 2 managed PoE+ switch',
    attributes: { Warranty: '2 Years' },
  },
  {
    id: 'item-3', sku: 'PER-KB-MX', name: 'Logitech MX Keys Wireless', category: 'Peripherals', uom: 'EA',
    reorderPoint: 20, targetPar: 45, unitCost: 78, retailPrice: 119, barcode: '8801001003',
    supplier: 'TD Synnex', status: 'Active', description: 'Backlit wireless mechanical-feel keyboard',
    attributes: { Color: 'Graphite' },
  },
  {
    id: 'item-4', sku: 'SUP-CAT6-1000', name: 'Cat6 Plenum Cable (1000ft)', category: 'Supplies', uom: 'BOX',
    reorderPoint: 12, targetPar: 30, unitCost: 115, retailPrice: 185, barcode: '8801001004',
    supplier: 'Anixter Supply', status: 'Active', description: 'CMP rated pure copper plenum box',
    attributes: { 'Batch/Lot': 'B-2026-04', Color: 'Blue' },
  },
  {
    id: 'item-5', sku: 'ELC-MON-27', name: 'Dell UltraSharp 27" 4K', category: 'Monitors', uom: 'EA',
    reorderPoint: 6, targetPar: 16, unitCost: 380, retailPrice: 549, barcode: '8801001005',
    supplier: 'Dell Direct', status: 'Active', description: 'USB-C Hub Monitor U2723QE',
    attributes: { Warranty: '3 Years', Size: '27 inch' },
  },
  {
    id: 'item-6', sku: 'SUP-LBL-4X6', name: 'Thermal Shipping Labels (4x6)', category: 'Supplies', uom: 'ROLL',
    reorderPoint: 25, targetPar: 80, unitCost: 14, retailPrice: 28, barcode: '8801001006',
    supplier: 'Uline Warehouse Supply', status: 'Active', description: '500 labels per roll, perforated',
    attributes: { 'Batch/Lot': 'UL-9921' },
  },
  {
    id: 'item-7', sku: 'PER-SCN-HID', name: 'Bluetooth 2D Barcode Scanner', category: 'Peripherals', uom: 'EA',
    reorderPoint: 5, targetPar: 15, unitCost: 62, retailPrice: 110, barcode: '8801001007',
    supplier: 'Honeywell AIDC', status: 'Active', description: 'Handheld wireless HID/SPP scanner',
    attributes: { Warranty: '1 Year' },
  },
  {
    id: 'item-8', sku: 'NET-AP-W6', name: 'Wi-Fi 6E Access Point', category: 'Networking', uom: 'EA',
    reorderPoint: 10, targetPar: 24, unitCost: 148, retailPrice: 229, barcode: '8801001008',
    supplier: 'Ingram Micro Tech', status: 'Active', description: 'Ceiling mount tri-band enterprise AP',
    attributes: { Warranty: '2 Years' },
  },
];

const SEED_BALANCES = [
  { id: 'bal-1', itemId: 'item-1', locationId: 'loc-main-wh', onHand: 18, reserved: 4, version: 3 },
  { id: 'bal-2', itemId: 'item-2', locationId: 'loc-main-wh', onHand: 5, reserved: 1, version: 2 },
  { id: 'bal-3', itemId: 'item-3', locationId: 'loc-nyc-store', onHand: 34, reserved: 5, version: 4 },
  { id: 'bal-4', itemId: 'item-4', locationId: 'loc-nj-dc', onHand: 22, reserved: 2, version: 2 },
  { id: 'bal-5', itemId: 'item-5', locationId: 'loc-bayridge', onHand: 4, reserved: 0, version: 1 },
  { id: 'bal-6', itemId: 'item-6', locationId: 'loc-bayridge', onHand: 19, reserved: 0, version: 2 },
  { id: 'bal-7', itemId: 'item-7', locationId: 'loc-nyc-store', onHand: 0, reserved: 0, version: 1 },
  { id: 'bal-8', itemId: 'item-8', locationId: 'loc-main-wh', onHand: 16, reserved: 3, version: 2 },
];

const hoursAgo = (h) => new Date(Date.now() - h * 3600 * 1000).toISOString();

const SEED_LEDGER = [
  {
    id: 'led-1', itemId: 'item-1', sku: 'ELC-MBP-14', itemName: 'MacBook Pro 14" M3',
    locationId: 'loc-main-wh', locationName: 'Brooklyn Main Warehouse',
    fromLocationId: null, fromLocationName: 'Ingram Micro Tech (Supplier)',
    toLocationId: 'loc-main-wh', toLocationName: 'Brooklyn Main Warehouse', transferDistance: null,
    prevQty: 0, newQty: 20, qtyDelta: 20, reasonCode: 'PO_RECEIVE', referenceId: 'PO-2026-098',
    performedBy: 'Alex Rivera (Admin / Owner)', idempotencyKey: 'a1f4c9d2-8801-4e2b',
    version: 1, notes: 'Initial stock delivery', createdAt: hoursAgo(48),
  },
  {
    id: 'led-2', itemId: 'item-1', sku: 'ELC-MBP-14', itemName: 'MacBook Pro 14" M3',
    locationId: 'loc-main-wh', locationName: 'Brooklyn Main Warehouse',
    fromLocationId: 'loc-main-wh', fromLocationName: 'Brooklyn Main Warehouse',
    toLocationId: 'ext-apex', toLocationName: 'Apex Corp HQ, Manhattan, NY', transferDistance: '5.4 mi',
    prevQty: 20, newQty: 18, qtyDelta: -2, reasonCode: 'SALE', referenceId: 'SO-4410',
    performedBy: 'Jordan Lee (Warehouse Associate)', idempotencyKey: 'b2e7d8a1-3349-410c',
    version: 2, notes: 'Shipped to Apex Corp', createdAt: hoursAgo(30),
  },
  {
    id: 'led-3', itemId: 'item-2', sku: 'NET-SW-24P', itemName: 'UniFi 24-Port PoE Switch',
    locationId: 'loc-main-wh', locationName: 'Brooklyn Main Warehouse',
    fromLocationId: 'loc-main-wh', fromLocationName: 'Brooklyn Main Warehouse',
    toLocationId: 'loc-bayridge', toLocationName: 'Bay Ridge Retail Store', transferDistance: '1.7 mi',
    prevQty: 8, newQty: 5, qtyDelta: -3, reasonCode: 'TRANSFER_OUT', referenceId: 'TRF-188',
    performedBy: 'Jordan Lee (Warehouse Associate)', idempotencyKey: 'c9a1f2e4-7712-409a',
    version: 2, notes: 'Local store restock', createdAt: hoursAgo(22),
  },
  {
    id: 'led-4', itemId: 'item-3', sku: 'PER-KB-MX', itemName: 'Logitech MX Keys Wireless',
    locationId: 'loc-nyc-store', locationName: 'Manhattan Flagship Store',
    fromLocationId: 'loc-nj-dc', fromLocationName: 'Newark Distribution Center',
    toLocationId: 'loc-nyc-store', toLocationName: 'Manhattan Flagship Store', transferDistance: '8.1 mi',
    prevQty: 19, newQty: 34, qtyDelta: 15, reasonCode: 'TRANSFER_IN', referenceId: 'TRF-194',
    performedBy: 'Samira Chen (Inventory Manager)', idempotencyKey: 'd4b2a9f1-6620-4f88',
    version: 4, notes: 'Weekly store replenishment', createdAt: hoursAgo(14),
  },
  {
    id: 'led-5', itemId: 'item-5', sku: 'ELC-MON-27', itemName: 'Dell UltraSharp 27" 4K',
    locationId: 'loc-bayridge', locationName: 'Bay Ridge Retail Store',
    fromLocationId: 'loc-bayridge', fromLocationName: 'Bay Ridge Retail Store',
    toLocationId: null, toLocationName: 'Write-Off / Scrap', transferDistance: null,
    prevQty: 5, newQty: 4, qtyDelta: -1, reasonCode: 'DAMAGE', referenceId: 'DMG-019',
    performedBy: 'Samira Chen (Inventory Manager)', idempotencyKey: 'e5c3b1a8-9941-4a77',
    version: 1, notes: 'Cracked panel during inspection', createdAt: hoursAgo(6),
  },
  {
    id: 'led-6', itemId: 'item-8', sku: 'NET-AP-W6', itemName: 'Wi-Fi 6E Access Point',
    locationId: 'loc-main-wh', locationName: 'Brooklyn Main Warehouse',
    fromLocationId: 'loc-nj-dc', fromLocationName: 'Newark Distribution Center',
    toLocationId: 'loc-main-wh', toLocationName: 'Brooklyn Main Warehouse', transferDistance: '7.2 mi',
    prevQty: 6, newQty: 16, qtyDelta: 10, reasonCode: 'TRANSFER_IN', referenceId: 'TRF-209',
    performedBy: 'Jordan Lee (Warehouse Associate)', idempotencyKey: 'f6d4c2b9-1123-4b66',
    version: 2, notes: 'Transferred from Newark DC', createdAt: hoursAgo(2),
  },
];

const SEED_POS = [
  {
    id: 'po-1',
    poNumber: 'PO-2026-104',
    supplier: 'Ingram Micro Tech',
    status: 'Ordered',
    expectedDate: new Date(Date.now() + 4 * 86400 * 1000).toISOString().slice(0, 10),
    locationId: 'loc-main-wh',
    items: [
      { itemId: 'item-2', sku: 'NET-SW-24P', name: 'UniFi 24-Port PoE Switch', qty: 12, receivedQty: 0, unitCost: 295 },
      { itemId: 'item-5', sku: 'ELC-MON-27', name: 'Dell UltraSharp 27" 4K', qty: 8, receivedQty: 0, unitCost: 380 },
    ],
    createdAt: hoursAgo(18),
  },
  {
    id: 'po-2',
    poNumber: 'PO-2026-105',
    supplier: 'Uline Warehouse Supply',
    status: 'Draft',
    expectedDate: new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10),
    locationId: 'loc-bayridge',
    items: [
      { itemId: 'item-6', sku: 'SUP-LBL-4X6', name: 'Thermal Shipping Labels (4x6)', qty: 50, receivedQty: 0, unitCost: 14 },
    ],
    createdAt: hoursAgo(4),
  },
];

const SEED_AUDIT = [
  { id: 'aud-1', action: 'SYSTEM_SEED', entity: 'Workspace', details: 'Initialized sample catalog, geo-coded facilities, ledger, and POs.', performedBy: 'System (Admin / Owner)', createdAt: hoursAgo(48) },
  { id: 'aud-2', action: 'PRICE_UPDATE', entity: 'ELC-MBP-14', details: 'Updated unit cost from $1,390.00 to $1,420.00', performedBy: 'Alex Rivera (Admin / Owner)', createdAt: hoursAgo(12) },
];

// ---------------------------------------------------------------------------
// 5. Reusable Address / Place Search Input (Google Places OR Nominatim)
// ---------------------------------------------------------------------------
function AddressSearchInput({ apiKey, value, onSelect, placeholder = 'Search store, warehouse, or street address...' }) {
  const [query, setQuery] = useState(value || '');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const inputRef = useRef(null);
  const autocompleteRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  // Load Google Places Autocomplete when API key is provided
  useEffect(() => {
    if (!apiKey) {
      setGoogleReady(false);
      return;
    }
    let mounted = true;
    loadGoogleMapsScript(apiKey)
      .then((gmaps) => {
        if (!mounted || !inputRef.current) return;
        setGoogleReady(true);
        if (!autocompleteRef.current) {
          const ac = new gmaps.places.Autocomplete(inputRef.current, {
            fields: ['formatted_address', 'place_id', 'geometry', 'name'],
          });
          ac.addListener('place_changed', () => {
            const place = ac.getPlace();
            if (!place || !place.geometry) return;
            const lat = place.geometry.location.lat();
            const lng = place.geometry.location.lng();
            const formattedAddress = place.formatted_address || place.name || '';
            setQuery(formattedAddress);
            setOpen(false);
            onSelect({
              formattedAddress,
              placeId: place.place_id || '',
              lat,
              lng,
              name: place.name || '',
            });
          });
          autocompleteRef.current = ac;
        }
      })
      .catch(() => {
        if (mounted) setGoogleReady(false);
      });
    return () => {
      mounted = false;
    };
  }, [apiKey]);

  // Fallback: OpenStreetMap Nominatim free geocoding search
  const handleInputChange = (val) => {
    setQuery(val);
    if (googleReady) return; // Google Places handles its own dropdown
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (val.trim().length < 3) {
      setResults([]);
      setOpen(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(val.trim())}`,
          { headers: { Accept: 'application/json' } }
        );
        if (!res.ok) throw new Error('Geocoder unavailable');
        const data = await res.json();
        setResults(data || []);
        setOpen((data || []).length > 0);
      } catch {
        setResults([]);
        setOpen(false);
      } finally {
        setLoading(false);
      }
    }, 350);
  };

  return (
    <div className="relative">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => handleInputChange(e.target.value)}
          onBlur={() => setTimeout(() => setOpen(false), 180)}
          placeholder={placeholder}
          className="w-full pl-8 pr-24 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
        />
        <span
          className={`absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
            googleReady
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-sky-100 text-sky-700'
          }`}
        >
          {loading ? 'Searching…' : googleReady ? 'Google Places' : 'OSM Search'}
        </span>
      </div>

      {!googleReady && open && results.length > 0 && (
        <div className="absolute left-0 right-0 mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100">
          {results.map((r) => (
            <button
              type="button"
              key={r.place_id}
              onMouseDown={(e) => {
                e.preventDefault();
                const lat = parseFloat(r.lat);
                const lng = parseFloat(r.lon);
                setQuery(r.display_name);
                setOpen(false);
                onSelect({
                  formattedAddress: r.display_name,
                  placeId: `osm-${r.place_id}`,
                  lat: isNaN(lat) ? null : lat,
                  lng: isNaN(lng) ? null : lng,
                  name: r.name || r.display_name.split(',')[0],
                });
              }}
              className="w-full text-left px-3 py-2.5 hover:bg-indigo-50 transition-colors flex items-start gap-2"
            >
              <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800 truncate">
                  {r.display_name.split(',')[0]}
                </div>
                <div className="text-[11px] text-slate-500 line-clamp-2">{r.display_name}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Main Application Component
// ---------------------------------------------------------------------------
export default function App() {
  const [user, setUser] = useState(null);
  const [localMode, setLocalMode] = useState(!db);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const seedingRef = useRef(false);

  const [role, setRole] = useState('Admin / Owner');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState('ALL');
  const [catalogCategoryFilter, setCatalogCategoryFilter] = useState('ALL');
  const [ledgerReasonFilter, setLedgerReasonFilter] = useState('ALL');
  const [showArchived, setShowArchived] = useState(false);

  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [items, setItems] = useState([]);
  const [locations, setLocations] = useState([]);
  const [balances, setBalances] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [selectedBalanceIds, setSelectedBalanceIds] = useState([]);

  const [toast, setToast] = useState(null);
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [showOpsModal, setShowOpsModal] = useState(false);
  const [opsPreset, setOpsPreset] = useState({ mode: 'SET_EXACT', itemId: '', locationId: '' });
  const [showPOModal, setShowPOModal] = useState(false);
  const [poPresetItem, setPoPresetItem] = useState(null);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [editingLocation, setEditingLocation] = useState(null);
  const [previewLocation, setPreviewLocation] = useState(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [confirmModal, setConfirmModal] = useState(null);

  const perms = ROLE_PERMISSIONS[role];
  const reasonMap = useMemo(() => {
    const m = {};
    (settings.reasonCodes || []).forEach((r) => (m[r.code] = r));
    return m;
  }, [settings.reasonCodes]);

  const notify = (message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 3400 ? null : prev));
    }, 3600);
  };

  const applyLocalSeed = () => {
    setSettings(DEFAULT_SETTINGS);
    setLocations(SEED_LOCATIONS);
    setItems(SEED_ITEMS);
    setBalances(SEED_BALANCES);
    setLedger(SEED_LEDGER);
    setPurchaseOrders(SEED_POS);
    setAuditLogs(SEED_AUDIT);
    setLoadingData(false);
  };

  useEffect(() => {
    if (!db || !auth) {
      setLocalMode(true);
      applyLocalSeed();
      setAuthReady(true);
      return;
    }
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.warn('Auth unavailable, switching to local mode:', err);
        setLocalMode(true);
        applyLocalSeed();
      } finally {
        setAuthReady(true);
      }
    };
    initAuth();
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  const seedWorkspaceIfEmpty = async () => {
    if (seedingRef.current || !db) return;
    seedingRef.current = true;
    try {
      const snap = await getDocs(publicCol('items'));
      if (!snap.empty) return;
      const batch = writeBatch(db);
      batch.set(publicDoc('settings', 'org-settings'), DEFAULT_SETTINGS);
      SEED_LOCATIONS.forEach((loc) => batch.set(publicDoc('locations', loc.id), loc));
      SEED_ITEMS.forEach((it) => batch.set(publicDoc('items', it.id), it));
      SEED_BALANCES.forEach((b) => batch.set(publicDoc('stock_balances', b.id), b));
      SEED_LEDGER.forEach((l) => batch.set(publicDoc('inventory_ledger', l.id), l));
      SEED_POS.forEach((po) => batch.set(publicDoc('purchase_orders', po.id), po));
      SEED_AUDIT.forEach((a) => batch.set(publicDoc('audit_logs', a.id), a));
      await batch.commit();
      notify('Workspace initialized with sample geo-coded facilities.', 'info');
    } catch (err) {
      console.warn('Seed error (falling back to local mode):', err);
      setLocalMode(true);
      applyLocalSeed();
    }
  };

  useEffect(() => {
    if (!user || localMode || !db) return;
    seedWorkspaceIfEmpty();
    const onErr = (colName) => (err) => console.warn(`Firestore ${colName} error:`, err);
    const unsubs = [
      onSnapshot(publicDoc('settings', 'org-settings'), (snap) => {
        if (snap.exists()) setSettings({ ...DEFAULT_SETTINGS, ...snap.data() });
      }, onErr('settings')),
      onSnapshot(publicCol('items'), (snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoadingData(false);
      }, onErr('items')),
      onSnapshot(publicCol('locations'), (snap) => {
        setLocations(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      }, onErr('locations')),
      onSnapshot(publicCol('stock_balances'), (snap) => {
        setBalances(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      }, onErr('stock_balances')),
      onSnapshot(publicCol('inventory_ledger'), (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setLedger(rows);
      }, onErr('inventory_ledger')),
      onSnapshot(publicCol('purchase_orders'), (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setPurchaseOrders(rows);
      }, onErr('purchase_orders')),
      onSnapshot(publicCol('audit_logs'), (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setAuditLogs(rows);
      }, onErr('audit_logs')),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user, localMode]);

  // ---------------------------------------------------------------------------
  // Derived Data
  // ---------------------------------------------------------------------------
  const itemMap = useMemo(() => {
    const m = {};
    items.forEach((i) => (m[i.id] = i));
    return m;
  }, [items]);

  const locationMap = useMemo(() => {
    const m = {};
    locations.forEach((l) => (m[l.id] = l));
    return m;
  }, [locations]);

  const enrichedBalances = useMemo(() => {
    return balances
      .map((b) => {
        const item = itemMap[b.itemId];
        const loc = locationMap[b.locationId];
        if (!item) return null;
        const onHand = Number(b.onHand) || 0;
        const reserved = Number(b.reserved) || 0;
        const available = onHand - reserved;
        const reorder = Number(item.reorderPoint) || 0;
        const status =
          item.status === 'Archived'
            ? 'Archived'
            : onHand <= 0
            ? 'Out of Stock'
            : onHand <= reorder
            ? 'Low Stock'
            : 'In Stock';
        return {
          ...b,
          item,
          location: loc,
          locationName: loc?.name || 'Unknown Facility',
          onHand,
          reserved,
          available,
          status,
          value: onHand * (Number(item.unitCost) || 0),
        };
      })
      .filter(Boolean);
  }, [balances, itemMap, locationMap]);

  const filteredBalances = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return enrichedBalances.filter((row) => {
      if (!showArchived && row.item.status === 'Archived') return false;
      if (locationFilter !== 'ALL' && row.locationId !== locationFilter) return false;
      if (catalogCategoryFilter !== 'ALL' && row.item.category !== catalogCategoryFilter) return false;
      if (q) {
        const attrText = row.item.attributes
          ? Object.entries(row.item.attributes).map(([k, v]) => `${k} ${v}`).join(' ').toLowerCase()
          : '';
        const match =
          row.item.sku.toLowerCase().includes(q) ||
          row.item.name.toLowerCase().includes(q) ||
          (row.item.category || '').toLowerCase().includes(q) ||
          (row.item.supplier || '').toLowerCase().includes(q) ||
          (row.item.barcode || '').toLowerCase().includes(q) ||
          row.locationName.toLowerCase().includes(q) ||
          (row.location?.formattedAddress || '').toLowerCase().includes(q) ||
          attrText.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [enrichedBalances, locationFilter, catalogCategoryFilter, globalSearch, showArchived]);

  const categories = useMemo(() => {
    const s = new Set([...(settings.categories || []), ...items.map((i) => i.category).filter(Boolean)]);
    return ['ALL', ...Array.from(s).sort()];
  }, [items, settings.categories]);

  const kpis = useMemo(() => {
    const scope =
      locationFilter === 'ALL'
        ? enrichedBalances.filter((r) => r.item.status !== 'Archived')
        : enrichedBalances.filter((r) => r.locationId === locationFilter && r.item.status !== 'Archived');
    const totalUnits = scope.reduce((s, r) => s + r.onHand, 0);
    const totalAvailable = scope.reduce((s, r) => s + r.available, 0);
    const totalValue = scope.reduce((s, r) => s + r.value, 0);
    const lowStockItems = scope.filter((r) => r.status === 'Low Stock' || r.status === 'Out of Stock');
    const pendingPOs = purchaseOrders.filter(
      (p) => p.status === 'Draft' || p.status === 'Ordered' || p.status === 'Partially Received'
    ).length;
    return {
      totalSkus: items.filter((i) => i.status !== 'Archived').length,
      totalUnits,
      totalAvailable,
      totalValue,
      lowStockCount: lowStockItems.length,
      lowStockItems,
      pendingPOs,
    };
  }, [enrichedBalances, locationFilter, items, purchaseOrders]);

  const categoryChartData = useMemo(() => {
    const agg = {};
    enrichedBalances.forEach((r) => {
      if (r.item.status === 'Archived') return;
      if (locationFilter !== 'ALL' && r.locationId !== locationFilter) return;
      const cat = r.item.category || 'Other';
      if (!agg[cat]) agg[cat] = { name: cat, units: 0, value: 0 };
      agg[cat].units += r.onHand;
      agg[cat].value += Math.round(r.value);
    });
    return Object.values(agg);
  }, [enrichedBalances, locationFilter]);

  const movementChartData = useMemo(() => {
    const buckets = {
      'PO Receive': { name: 'PO Recv', inbound: 0, outbound: 0 },
      Transfer: { name: 'Transfer', inbound: 0, outbound: 0 },
      'Sales/Issue': { name: 'Sales', inbound: 0, outbound: 0 },
      'Adj/Count': { name: 'Adj/Count', inbound: 0, outbound: 0 },
    };
    ledger.forEach((l) => {
      if (locationFilter !== 'ALL' && l.locationId !== locationFilter) return;
      const q = Number(l.qtyDelta) || 0;
      if (l.reasonCode === 'PO_RECEIVE') buckets['PO Receive'].inbound += Math.abs(q);
      else if (l.reasonCode === 'TRANSFER_IN') buckets.Transfer.inbound += Math.abs(q);
      else if (l.reasonCode === 'TRANSFER_OUT') buckets.Transfer.outbound += Math.abs(q);
      else if (l.reasonCode === 'SALE') buckets['Sales/Issue'].outbound += Math.abs(q);
      else if (q >= 0) buckets['Adj/Count'].inbound += q;
      else buckets['Adj/Count'].outbound += Math.abs(q);
    });
    return Object.values(buckets);
  }, [ledger, locationFilter]);

  // ---------------------------------------------------------------------------
  // Persistence & Actions
  // ---------------------------------------------------------------------------
  const performerLabel = () => `${user ? user.uid.slice(0, 6) : 'LocalUser'} (${role})`;

  const logAudit = async (action, entity, details) => {
    const entry = {
      id: 'aud-' + genUUID().slice(0, 8),
      action,
      entity,
      details,
      performedBy: performerLabel(),
      createdAt: new Date().toISOString(),
    };
    if (localMode || !db) {
      setAuditLogs((prev) => [entry, ...prev]);
      return;
    }
    try {
      await addDoc(publicCol('audit_logs'), entry);
    } catch {
      setAuditLogs((prev) => [entry, ...prev]);
    }
  };

  const saveSettings = async (nextSettings, summary = 'Updated business configuration') => {
    setSettings(nextSettings);
    if (!localMode && db) {
      try {
        await setDoc(publicDoc('settings', 'org-settings'), nextSettings);
      } catch {
        notify('Saved locally (cloud sync unavailable).', 'info');
      }
    }
    await logAudit('SETTINGS_UPDATED', nextSettings.orgName, summary);
    notify('Business settings saved.', 'success');
  };

  const handleRoleSwitch = async (newRole) => {
    const oldRole = role;
    setRole(newRole);
    notify(`Switched active role to ${newRole}`, 'info');
    await logAudit('ROLE_SWITCH', 'RBAC Session', `Changed active role from ${oldRole} to ${newRole}`);
  };

  const recordMovement = async ({
    mode,
    itemId,
    locationId,
    toLocationId,
    externalLocation, // { name, formattedAddress, lat, lng, placeId }
    qty,
    reasonCode,
    referenceId,
    notes,
    idempotencyKey,
  }) => {
    const numQty = Number(qty);
    if (
      !itemId ||
      !locationId ||
      isNaN(numQty) ||
      (mode !== 'SET_EXACT' && numQty <= 0) ||
      (mode === 'SET_EXACT' && numQty < 0)
    ) {
      notify('Please enter a valid item, facility, and quantity.', 'error');
      return false;
    }
    if (idempotencyKey && ledger.some((l) => l.idempotencyKey === idempotencyKey)) {
      notify('Duplicate request prevented by Idempotency Key.', 'error');
      return false;
    }

    const item = itemMap[itemId];
    const loc = locationMap[locationId];
    if (!item) return false;
    const now = new Date().toISOString();
    const performer = performerLabel();
    const distUnit = settings.distanceUnit || 'mi';

    const findBal = (iId, lId) => balances.find((b) => b.itemId === iId && b.locationId === lId);
    const srcBal = findBal(itemId, locationId);
    const srcOnHand = Number(srcBal?.onHand || 0);
    const srcReserved = Number(srcBal?.reserved || 0);
    const srcVersion = Number(srcBal?.version || 0);

    const extLabel = externalLocation?.formattedAddress || externalLocation?.name || null;
    const extDist =
      externalLocation && loc
        ? computeDistance(loc.lat, loc.lng, externalLocation.lat, externalLocation.lng, distUnit)
        : null;

    const newLedgerEntries = [];
    const balUpdates = [];

    if (mode === 'SET_EXACT') {
      const delta = numQty - srcOnHand;
      const newVer = srcVersion + 1;
      balUpdates.push({
        id: srcBal?.id || 'bal-' + genUUID().slice(0, 8),
        data: { itemId, locationId, onHand: numQty, reserved: Math.min(srcReserved, numQty), version: newVer, updatedAt: now },
      });
      newLedgerEntries.push({
        id: 'led-' + genUUID().slice(0, 8),
        itemId, sku: item.sku, itemName: item.name,
        locationId, locationName: loc?.name || locationId,
        fromLocationId: locationId, fromLocationName: loc?.name || locationId,
        toLocationId: locationId, toLocationName: loc?.name || locationId,
        transferDistance: null,
        prevQty: srcOnHand, newQty: numQty, qtyDelta: delta,
        reasonCode: reasonCode || 'CYCLE_COUNT',
        referenceId: referenceId || `CNT-${Date.now().toString().slice(-4)}`,
        performedBy: performer, idempotencyKey, version: newVer,
        notes: notes || `Physical count set ${srcOnHand} → ${numQty}`,
        createdAt: now,
      });
    } else if (mode === 'RECEIVE') {
      const newQty = srcOnHand + numQty;
      const newVer = srcVersion + 1;
      balUpdates.push({
        id: srcBal?.id || 'bal-' + genUUID().slice(0, 8),
        data: { itemId, locationId, onHand: newQty, reserved: srcReserved, version: newVer, updatedAt: now },
      });
      newLedgerEntries.push({
        id: 'led-' + genUUID().slice(0, 8),
        itemId, sku: item.sku, itemName: item.name,
        locationId, locationName: loc?.name || locationId,
        fromLocationId: externalLocation ? 'external' : null,
        fromLocationName: extLabel || 'Supplier / Inbound',
        toLocationId: locationId, toLocationName: loc?.name || locationId,
        transferDistance: extDist,
        prevQty: srcOnHand, newQty, qtyDelta: numQty,
        reasonCode: reasonCode || 'PO_RECEIVE',
        referenceId: referenceId || `RCV-${Date.now().toString().slice(-4)}`,
        performedBy: performer, idempotencyKey, version: newVer, notes: notes || '', createdAt: now,
      });
    } else if (mode === 'ISSUE') {
      if (srcOnHand - numQty < 0) {
        notify(`Insufficient stock! Only ${srcOnHand} units on hand.`, 'error');
        return false;
      }
      const newQty = srcOnHand - numQty;
      const newVer = srcVersion + 1;
      balUpdates.push({
        id: srcBal.id,
        data: { ...srcBal, onHand: newQty, version: newVer, updatedAt: now },
      });
      newLedgerEntries.push({
        id: 'led-' + genUUID().slice(0, 8),
        itemId, sku: item.sku, itemName: item.name,
        locationId, locationName: loc?.name || locationId,
        fromLocationId: locationId, fromLocationName: loc?.name || locationId,
        toLocationId: externalLocation ? 'external' : null,
        toLocationName: extLabel || 'Customer / Outbound',
        transferDistance: extDist,
        prevQty: srcOnHand, newQty, qtyDelta: -numQty,
        reasonCode: reasonCode || 'SALE',
        referenceId: referenceId || `ISS-${Date.now().toString().slice(-4)}`,
        performedBy: performer, idempotencyKey, version: newVer, notes: notes || '', createdAt: now,
      });
    } else if (mode === 'TRANSFER') {
      if (!externalLocation && (!toLocationId || toLocationId === locationId)) {
        notify('Choose a different destination facility or specify an external address.', 'error');
        return false;
      }
      if (srcOnHand - numQty < 0) {
        notify(`Insufficient stock to transfer. Only ${srcOnHand} on hand.`, 'error');
        return false;
      }
      const ref = referenceId || `TRF-${Date.now().toString().slice(-4)}`;

      // External one-off transfer out
      if (externalLocation) {
        balUpdates.push({
          id: srcBal.id,
          data: { ...srcBal, onHand: srcOnHand - numQty, version: srcVersion + 1, updatedAt: now },
        });
        newLedgerEntries.push({
          id: 'led-' + genUUID().slice(0, 8),
          itemId, sku: item.sku, itemName: item.name,
          locationId, locationName: loc?.name || locationId,
          fromLocationId: locationId, fromLocationName: loc?.name || locationId,
          toLocationId: 'external', toLocationName: extLabel,
          transferDistance: extDist,
          prevQty: srcOnHand, newQty: srcOnHand - numQty, qtyDelta: -numQty,
          reasonCode: 'TRANSFER_OUT', referenceId: ref,
          performedBy: performer, idempotencyKey, version: srcVersion + 1,
          notes: `External transfer to ${extLabel}. ${notes || ''}`, createdAt: now,
        });
      } else {
        const dstLoc = locationMap[toLocationId];
        const dstBal = findBal(itemId, toLocationId);
        const dstOnHand = Number(dstBal?.onHand || 0);
        const dstReserved = Number(dstBal?.reserved || 0);
        const dstVer = Number(dstBal?.version || 0) + 1;
        const dist = computeDistance(loc?.lat, loc?.lng, dstLoc?.lat, dstLoc?.lng, distUnit);

        balUpdates.push({
          id: srcBal.id,
          data: { ...srcBal, onHand: srcOnHand - numQty, version: srcVersion + 1, updatedAt: now },
        });
        balUpdates.push({
          id: dstBal?.id || 'bal-' + genUUID().slice(0, 8),
          data: { itemId, locationId: toLocationId, onHand: dstOnHand + numQty, reserved: dstReserved, version: dstVer, updatedAt: now },
        });
        newLedgerEntries.push({
          id: 'led-' + genUUID().slice(0, 8),
          itemId, sku: item.sku, itemName: item.name,
          locationId, locationName: loc?.name || locationId,
          fromLocationId: locationId, fromLocationName: loc?.name || locationId,
          toLocationId, toLocationName: dstLoc?.name || toLocationId,
          transferDistance: dist,
          prevQty: srcOnHand, newQty: srcOnHand - numQty, qtyDelta: -numQty,
          reasonCode: 'TRANSFER_OUT', referenceId: ref,
          performedBy: performer, idempotencyKey: `${idempotencyKey}-OUT`, version: srcVersion + 1,
          notes: `To ${dstLoc?.code || toLocationId}. ${notes || ''}`, createdAt: now,
        });
        newLedgerEntries.push({
          id: 'led-' + genUUID().slice(0, 8),
          itemId, sku: item.sku, itemName: item.name,
          locationId: toLocationId, locationName: dstLoc?.name || toLocationId,
          fromLocationId: locationId, fromLocationName: loc?.name || locationId,
          toLocationId, toLocationName: dstLoc?.name || toLocationId,
          transferDistance: dist,
          prevQty: dstOnHand, newQty: dstOnHand + numQty, qtyDelta: numQty,
          reasonCode: 'TRANSFER_IN', referenceId: ref,
          performedBy: performer, idempotencyKey: `${idempotencyKey}-IN`, version: dstVer,
          notes: `From ${loc?.code || locationId}. ${notes || ''}`, createdAt: now,
        });
      }
    } else if (mode === 'RESERVE') {
      if (srcOnHand - srcReserved < numQty) {
        notify(`Only ${srcOnHand - srcReserved} available units to reserve.`, 'error');
        return false;
      }
      const newVer = srcVersion + 1;
      balUpdates.push({
        id: srcBal.id,
        data: { ...srcBal, reserved: srcReserved + numQty, version: newVer, updatedAt: now },
      });
      newLedgerEntries.push({
        id: 'led-' + genUUID().slice(0, 8),
        itemId, sku: item.sku, itemName: item.name,
        locationId, locationName: loc?.name || locationId,
        fromLocationId: locationId, fromLocationName: loc?.name || locationId,
        toLocationId: locationId, toLocationName: loc?.name || locationId,
        transferDistance: null,
        prevQty: srcOnHand, newQty: srcOnHand, qtyDelta: 0,
        reasonCode: 'RESERVE', referenceId: referenceId || `RSV-${Date.now().toString().slice(-4)}`,
        performedBy: performer, idempotencyKey, version: newVer,
        notes: `Reserved ${numQty} units. ${notes || ''}`, createdAt: now,
      });
    } else if (mode === 'RELEASE') {
      const relQty = Math.min(srcReserved, numQty);
      if (relQty <= 0) {
        notify('No reserved stock to release here.', 'error');
        return false;
      }
      const newVer = srcVersion + 1;
      balUpdates.push({
        id: srcBal.id,
        data: { ...srcBal, reserved: srcReserved - relQty, version: newVer, updatedAt: now },
      });
      newLedgerEntries.push({
        id: 'led-' + genUUID().slice(0, 8),
        itemId, sku: item.sku, itemName: item.name,
        locationId, locationName: loc?.name || locationId,
        fromLocationId: locationId, fromLocationName: loc?.name || locationId,
        toLocationId: locationId, toLocationName: loc?.name || locationId,
        transferDistance: null,
        prevQty: srcOnHand, newQty: srcOnHand, qtyDelta: 0,
        reasonCode: 'RELEASE', referenceId: referenceId || `REL-${Date.now().toString().slice(-4)}`,
        performedBy: performer, idempotencyKey, version: newVer,
        notes: `Released ${relQty} reserved units. ${notes || ''}`, createdAt: now,
      });
    }

    if (localMode || !db) {
      setBalances((prev) => {
        const next = [...prev];
        balUpdates.forEach((u) => {
          const idx = next.findIndex((b) => b.id === u.id);
          if (idx >= 0) next[idx] = { id: u.id, ...u.data };
          else next.push({ id: u.id, ...u.data });
        });
        return next;
      });
      setLedger((prev) => [...newLedgerEntries, ...prev]);
    } else {
      try {
        const batch = writeBatch(db);
        balUpdates.forEach((u) => batch.set(publicDoc('stock_balances', u.id), u.data));
        newLedgerEntries.forEach((l) => batch.set(publicDoc('inventory_ledger', l.id), l));
        await batch.commit();
      } catch (err) {
        notify('Failed to commit movement: ' + err.message, 'error');
        return false;
      }
    }

    await logAudit('STOCK_ADJUSTED', item.sku, `${mode} ${mode === 'SET_EXACT' ? `→ ${numQty}` : `(${numQty})`} at ${loc?.code || locationId}`);
    notify(`Committed ${mode} for ${item.sku} to ledger.`, 'success');
    return true;
  };

  const handleReverseLedgerEntry = async (entry) => {
    if (!perms.canReverseLedger) {
      notify('Your role cannot create reversing entries.', 'error');
      return;
    }
    const delta = Number(entry.qtyDelta) || 0;
    if (delta === 0) {
      notify('Cannot reverse a zero-delta reservation log.', 'info');
      return;
    }
    const mode = delta > 0 ? 'ISSUE' : 'RECEIVE';
    await recordMovement({
      mode,
      itemId: entry.itemId,
      locationId: entry.locationId,
      qty: Math.abs(delta),
      reasonCode: 'REVERSAL',
      referenceId: `REV-${entry.referenceId || shortId(entry.id)}`,
      notes: `Reversal of ledger entry ${shortId(entry.id)} (${entry.reasonCode})`,
      idempotencyKey: genUUID(),
    });
  };

  const handleDeleteItem = async (item, hardDelete = false) => {
    if (!perms.canDeleteItems) {
      notify('Your role cannot delete or archive items.', 'error');
      return;
    }
    if (localMode || !db) {
      if (hardDelete) {
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setBalances((prev) => prev.filter((b) => b.itemId !== item.id));
      } else {
        setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, status: 'Archived' } : i)));
      }
    } else {
      try {
        if (hardDelete) {
          const batch = writeBatch(db);
          batch.delete(publicDoc('items', item.id));
          balances.filter((b) => b.itemId === item.id).forEach((b) => batch.delete(publicDoc('stock_balances', b.id)));
          await batch.commit();
        } else {
          await updateDoc(publicDoc('items', item.id), { status: 'Archived' });
        }
      } catch (err) {
        notify('Operation failed: ' + err.message, 'error');
        return;
      }
    }
    await logAudit(hardDelete ? 'ITEM_DELETED' : 'ITEM_ARCHIVED', item.sku, `${hardDelete ? 'Deleted' : 'Archived'} ${item.name}`);
    notify(`${item.sku} ${hardDelete ? 'deleted' : 'archived'}.`, 'success');
    setConfirmModal(null);
  };

  const handleReceivePO = async (po) => {
    if (!perms.canReceivePO) {
      notify('Your role cannot receive Purchase Orders.', 'error');
      return;
    }
    for (const line of po.items || []) {
      const remaining = Number(line.qty) - Number(line.receivedQty || 0);
      if (remaining <= 0) continue;
      await recordMovement({
        mode: 'RECEIVE',
        itemId: line.itemId,
        locationId: po.locationId,
        qty: remaining,
        reasonCode: 'PO_RECEIVE',
        referenceId: po.poNumber,
        notes: `Received from ${po.supplier}`,
        idempotencyKey: genUUID(),
      });
    }
    const updatedItems = (po.items || []).map((li) => ({ ...li, receivedQty: Number(li.qty) }));
    if (localMode || !db) {
      setPurchaseOrders((prev) => prev.map((p) => (p.id === po.id ? { ...p, status: 'Received', items: updatedItems } : p)));
    } else {
      await updateDoc(publicDoc('purchase_orders', po.id), { status: 'Received', items: updatedItems, receivedAt: new Date().toISOString() });
    }
    await logAudit('PO_RECEIVED', po.poNumber, `Received all line items from ${po.supplier}`);
    notify(`${po.poNumber} received and posted to ledger!`, 'success');
  };

  const handleExportCSV = () => {
    const headers = [
      'SKU', 'Item Name', 'Category', 'Facility Code', 'Facility Name', 'Address', 'UoM',
      'On Hand', 'Reserved', 'Available', 'Reorder Point', 'Status',
      ...(perms.canViewCost ? ['Unit Cost', 'Total Value'] : []),
    ];
    const rows = filteredBalances.map((r) => [
      r.item.sku, `"${r.item.name.replace(/"/g, '""')}"`, r.item.category,
      r.location?.code || r.locationId, `"${(r.locationName || '').replace(/"/g, '""')}"`,
      `"${(r.location?.formattedAddress || '').replace(/"/g, '""')}"`, r.item.uom,
      r.onHand, r.reserved, r.available, r.item.reorderPoint, r.status,
      ...(perms.canViewCost ? [r.item.unitCost, r.value.toFixed(2)] : []),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported inventory CSV.', 'success');
  };

  const handleExportLedgerCSV = () => {
    const headers = [
      'Timestamp', 'SKU', 'Item', 'From Location', 'To Location', 'Distance',
      'PrevQty', 'NewQty', 'Delta', 'Reason', 'RefID', 'IdempotencyKey', 'PerformedBy', 'Notes',
    ];
    const rows = ledger.map((l) => [
      l.createdAt, l.sku, `"${(l.itemName || '').replace(/"/g, '""')}"`,
      `"${(l.fromLocationName || l.locationName || '').replace(/"/g, '""')}"`,
      `"${(l.toLocationName || l.locationName || '').replace(/"/g, '""')}"`,
      l.transferDistance || '',
      l.prevQty ?? '', l.newQty ?? '', l.qtyDelta, l.reasonCode, l.referenceId || '',
      l.idempotencyKey || '', `"${l.performedBy || ''}"`, `"${(l.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported ledger history CSV.', 'success');
  };

  const toggleSelectBalance = (id) => {
    setSelectedBalanceIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const toggleSelectAll = () => {
    if (selectedBalanceIds.length === filteredBalances.length && filteredBalances.length > 0) setSelectedBalanceIds([]);
    else setSelectedBalanceIds(filteredBalances.map((r) => r.id));
  };

  const openQuickOp = (mode, itemId = '', locationId = '') => {
    setOpsPreset({ mode, itemId, locationId: locationId || locations[0]?.id || '' });
    setShowOpsModal(true);
  };

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'catalog', label: 'Catalog & Stock', icon: Package },
    { id: 'ledger', label: 'Inventory Ledger', icon: ScrollText },
    { id: 'locations', label: 'Locations & Maps', icon: MapPin },
    { id: 'pos', label: 'Purchase Orders', icon: ShoppingCart },
    { id: 'audit', label: 'Audit & RBAC', icon: ShieldCheck },
    { id: 'settings', label: 'Business Settings', icon: Settings },
  ];

  if (!authReady || loadingData) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">Loading LedgerCore IMS...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium bg-white border-slate-200">
          {toast.type === 'error' ? <XCircle className="w-4 h-4 text-rose-600 shrink-0" /> : toast.type === 'info' ? <Info className="w-4 h-4 text-sky-600 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
          <span className="text-slate-800">{toast.message}</span>
        </div>
      )}

      {/* Mobile Backdrop */}
      {sidebarOpen && <div className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* Sidebar */}
      <aside className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-slate-900 text-slate-200 flex flex-col transition-transform duration-200 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-500 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-white leading-tight truncate">{settings.orgName}</div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">LedgerCore IMS</div>
            </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => { setActiveTab(item.id); setSidebarOpen(false); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${active ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
                {item.id === 'catalog' && kpis.lowStockCount > 0 && (
                  <span className="ml-auto text-[11px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold">{kpis.lowStockCount}</span>
                )}
                {item.id === 'pos' && kpis.pendingPOs > 0 && (
                  <span className="ml-auto text-[11px] px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 font-semibold">{kpis.pendingPOs}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-xs text-slate-400 space-y-1.5">
          <div className="flex items-center gap-2 text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{localMode ? 'Local In-Memory Mode' : 'Central Cloud Sync'}</span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
            <Globe className="w-3 h-3 text-sky-400" />
            <span>{settings.googleMapsApiKey ? 'Google Places API' : 'Free OSM Search + Maps'}</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-6 py-3">
          <div className="flex flex-wrap items-center gap-2.5 justify-between">
            <div className="flex items-center gap-3 flex-1 min-w-[200px]">
              <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"><Menu className="w-5 h-5" /></button>
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="Search SKU, name, facility, address, barcode..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                <select
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                  className="text-xs font-medium bg-transparent text-slate-700 focus:outline-none max-w-[160px]"
                >
                  <option value="ALL">All Facilities</option>
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.code} · {l.name}</option>)}
                </select>
              </div>

              <div className={`flex items-center gap-1.5 border rounded-lg px-2.5 py-1.5 ${perms.badgeClass}`}>
                <ShieldCheck className="w-3.5 h-3.5" />
                <select value={role} onChange={(e) => handleRoleSwitch(e.target.value)} className="text-xs font-semibold bg-transparent focus:outline-none cursor-pointer">
                  {ROLES.map((r) => <option key={r} value={r} className="text-slate-900 bg-white">{r}</option>)}
                </select>
              </div>

              {perms.canRecordMovement && (
                <button
                  onClick={() => openQuickOp('TRANSFER')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  <span className="hidden sm:inline">Move / Adjust</span>
                </button>
              )}

              {perms.canEditItems && (
                <button
                  onClick={() => { setEditingItem(null); setShowItemModal(true); }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span className="hidden sm:inline">New Item</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* ---------------- 1. DASHBOARD ---------------- */}
          {activeTab === 'dashboard' && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Operations Dashboard</h1>
                  <p className="text-sm text-slate-500">
                    Real-time inventory across <strong>{locations.filter((l) => l.status !== 'Inactive').length}</strong> geo-verified facilities.
                  </p>
                </div>
                <button onClick={() => setActiveTab('locations')} className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1">
                  Manage Facilities & Maps <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {kpis.lowStockCount > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-amber-100 rounded-lg text-amber-700"><AlertTriangle className="w-5 h-5" /></div>
                    <div>
                      <h3 className="text-sm font-semibold text-amber-900">{kpis.lowStockCount} SKU{kpis.lowStockCount > 1 ? 's' : ''} below reorder threshold</h3>
                      <p className="text-xs text-amber-800 mt-0.5">{kpis.lowStockItems.slice(0, 4).map((r) => `${r.item.sku} (${r.onHand} at ${r.location?.code || r.locationId})`).join(' · ')}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {perms.canRecordMovement && (
                      <button onClick={() => openQuickOp('TRANSFER', kpis.lowStockItems[0]?.itemId, locations[0]?.id)} className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 text-xs font-semibold">Transfer In</button>
                    )}
                    {perms.canManagePO && (
                      <button onClick={() => { setPoPresetItem(kpis.lowStockItems[0]?.item || null); setShowPOModal(true); }} className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold">Reorder PO</button>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                <KpiCard title="Active SKUs" value={kpis.totalSkus} icon={Boxes} color="indigo" />
                <KpiCard title="On-Hand Units" value={kpis.totalUnits.toLocaleString()} sub={`${kpis.totalAvailable.toLocaleString()} available`} icon={Package} color="sky" />
                <KpiCard
                  title="Inventory Value"
                  value={perms.canViewCost ? formatCurrency(kpis.totalValue, settings.currency) : 'Restricted'}
                  sub={perms.canViewCost ? `${settings.currency} Cost Basis` : 'RBAC Hidden'}
                  icon={perms.canViewCost ? DollarSign : Lock}
                  color={perms.canViewCost ? 'emerald' : 'slate'}
                />
                <KpiCard title="Low-Stock Alerts" value={kpis.lowStockCount} icon={AlertTriangle} color={kpis.lowStockCount > 0 ? 'amber' : 'slate'} />
                <KpiCard title="Pending POs" value={kpis.pendingPOs} icon={ShoppingCart} color="purple" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                  <h2 className="text-sm font-semibold text-slate-800 mb-4">{perms.canViewCost ? `Stock Value by Category (${settings.currency})` : 'Units by Category'}</h2>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={categoryChartData} dataKey={perms.canViewCost ? 'value' : 'units'} nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3}>
                          {categoryChartData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                        </Pie>
                        <Tooltip formatter={(val) => (perms.canViewCost ? formatCurrency(val, settings.currency) : `${val} units`)} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                  <h2 className="text-sm font-semibold text-slate-800 mb-4">Inbound vs. Outbound Activity</h2>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={movementChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="inbound" name="Inbound (+)" fill="#10b981" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="outbound" name="Outbound (−)" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ---------------- 2. CATALOG & STOCK ---------------- */}
          {activeTab === 'catalog' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Catalog & Stock Balances</h1>
                  <p className="text-sm text-slate-500">Edit SKUs, custom attributes, set exact counts, or transfer between facilities.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select value={catalogCategoryFilter} onChange={(e) => setCatalogCategoryFilter(e.target.value)} className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-2">
                    {categories.map((c) => <option key={c} value={c}>{c === 'ALL' ? 'All Categories' : c}</option>)}
                  </select>
                  <button
                    onClick={() => setShowArchived((s) => !s)}
                    className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 ${showArchived ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                  >
                    <Archive className="w-3.5 h-3.5" /> {showArchived ? 'Showing Archived' : 'Show Archived'}
                  </button>
                  {perms.canEditItems && (
                    <button onClick={() => setShowImportModal(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700">
                      <Upload className="w-3.5 h-3.5" /> Import CSV
                    </button>
                  )}
                  <button onClick={handleExportCSV} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700">
                    <Download className="w-3.5 h-3.5" /> Export
                  </button>
                </div>
              </div>

              {selectedBalanceIds.length > 0 && (
                <div className="bg-indigo-600 text-white rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
                  <span className="text-sm font-semibold">{selectedBalanceIds.length} row(s) selected</span>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setShowBulkModal(true)} className="px-3 py-1.5 rounded-lg bg-white text-indigo-700 text-xs font-bold hover:bg-indigo-50">Bulk Edit / Adjust Stock</button>
                    <button onClick={() => setSelectedBalanceIds([])} className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold">Clear</button>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
                <table className="w-full text-left text-sm min-w-[980px]">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-3 w-10">
                        <button onClick={toggleSelectAll} className="text-slate-400 hover:text-indigo-600">
                          {selectedBalanceIds.length > 0 && selectedBalanceIds.length === filteredBalances.length ? <CheckSquare className="w-4 h-4 text-indigo-600" /> : <Square className="w-4 h-4" />}
                        </button>
                      </th>
                      <th className="px-4 py-3 font-semibold">SKU / Item / Attributes</th>
                      <th className="px-4 py-3 font-semibold">Category</th>
                      <th className="px-4 py-3 font-semibold">Facility</th>
                      <th className="px-4 py-3 font-semibold text-right">On Hand</th>
                      <th className="px-4 py-3 font-semibold text-right">Reserved</th>
                      <th className="px-4 py-3 font-semibold text-right">Available</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      {perms.canViewCost && <th className="px-4 py-3 font-semibold text-right">Unit Cost</th>}
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBalances.map((r) => {
                      const isSel = selectedBalanceIds.includes(r.id);
                      return (
                        <tr key={r.id} className={`hover:bg-slate-50 transition-colors ${isSel ? 'bg-indigo-50/40' : ''}`}>
                          <td className="px-3 py-3">
                            <button onClick={() => toggleSelectBalance(r.id)} className="text-slate-400 hover:text-indigo-600">
                              {isSel ? <CheckSquare className="w-4 h-4 text-indigo-600" /> : <Square className="w-4 h-4" />}
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{r.item.name}</div>
                            <div className="text-xs text-slate-500 font-mono">{r.item.sku} · {r.item.uom} · v{r.version || 1}{r.item.supplier ? ` · ${r.item.supplier}` : ''}</div>
                            {r.item.attributes && Object.keys(r.item.attributes).length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {Object.entries(r.item.attributes).map(([k, v]) => (
                                  <span key={k} className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">{k}: <strong>{v}</strong></span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">{r.item.category}</td>
                          <td className="px-4 py-3">
                            <div className="text-xs font-semibold text-slate-800">{r.location?.code || r.locationId}</div>
                            <div className="text-[11px] text-slate-500 truncate max-w-[160px]">{r.locationName}</div>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-slate-900">{r.onHand}</td>
                          <td className="px-4 py-3 text-right text-amber-700 font-medium">{r.reserved}</td>
                          <td className="px-4 py-3 text-right font-bold text-indigo-700">{r.available}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${r.status === 'In Stock' ? 'bg-emerald-100 text-emerald-800' : r.status === 'Low Stock' ? 'bg-amber-100 text-amber-800' : r.status === 'Archived' ? 'bg-slate-200 text-slate-600' : 'bg-rose-100 text-rose-800'}`}>{r.status}</span>
                          </td>
                          {perms.canViewCost && <td className="px-4 py-3 text-right font-mono text-xs text-slate-700">{formatCurrency(r.item.unitCost, settings.currency)}</td>}
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              {perms.canRecordMovement && (
                                <button onClick={() => openQuickOp('TRANSFER', r.itemId, r.locationId)} className="px-2 py-1 rounded-md text-[11px] font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 flex items-center gap-1">
                                  <SlidersHorizontal className="w-3 h-3" /> Move
                                </button>
                              )}
                              {perms.canEditItems && (
                                <button onClick={() => { setEditingItem(r.item); setShowItemModal(true); }} className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"><Edit3 className="w-4 h-4" /></button>
                              )}
                              {perms.canDeleteItems && (
                                <button onClick={() => setConfirmModal({ type: 'item', item: r.item })} className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50"><Trash2 className="w-4 h-4" /></button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredBalances.length === 0 && (
                      <tr><td colSpan={10} className="px-4 py-10 text-center text-sm text-slate-400">No matching inventory items found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ---------------- 3. INVENTORY LEDGER ---------------- */}
          {activeTab === 'ledger' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Immutable Inventory Ledger</h1>
                  <p className="text-sm text-slate-500">Permanent movement history with source/destination facilities and calculated transfer distance.</p>
                </div>
                <div className="flex items-center gap-2">
                  <select value={ledgerReasonFilter} onChange={(e) => setLedgerReasonFilter(e.target.value)} className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-2">
                    <option value="ALL">All Reason Codes</option>
                    {(settings.reasonCodes || []).map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
                  </select>
                  <button onClick={handleExportLedgerCSV} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700">
                    <Download className="w-3.5 h-3.5" /> CSV
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[1060px]">
                  <thead className="bg-slate-50 uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Timestamp</th>
                      <th className="px-4 py-3 font-semibold">SKU / Item</th>
                      <th className="px-4 py-3 font-semibold">Route (From → To)</th>
                      <th className="px-4 py-3 font-semibold text-center">Distance</th>
                      <th className="px-4 py-3 font-semibold text-center">Before → After</th>
                      <th className="px-4 py-3 font-semibold text-right">Delta</th>
                      <th className="px-4 py-3 font-semibold">Reason</th>
                      <th className="px-4 py-3 font-semibold">Ref / Key</th>
                      <th className="px-4 py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ledger
                      .filter((l) => {
                        if (ledgerReasonFilter !== 'ALL' && l.reasonCode !== ledgerReasonFilter) return false;
                        if (locationFilter !== 'ALL' && l.locationId !== locationFilter) return false;
                        const q = globalSearch.trim().toLowerCase();
                        if (q) {
                          return (
                            (l.sku || '').toLowerCase().includes(q) ||
                            (l.itemName || '').toLowerCase().includes(q) ||
                            (l.fromLocationName || '').toLowerCase().includes(q) ||
                            (l.toLocationName || '').toLowerCase().includes(q) ||
                            (l.referenceId || '').toLowerCase().includes(q)
                          );
                        }
                        return true;
                      })
                      .map((l) => {
                        const rc = reasonMap[l.reasonCode] || { label: l.reasonCode, color: 'bg-slate-100 text-slate-700' };
                        return (
                          <tr key={l.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-800">{l.sku}</div>
                              <div className="text-slate-500 truncate max-w-[140px]">{l.itemName}</div>
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="truncate max-w-[140px]" title={l.fromLocationName || l.locationName}>{l.fromLocationName || '—'}</span>
                                <span className="text-slate-400">→</span>
                                <span className="font-semibold truncate max-w-[140px]" title={l.toLocationName || l.locationName}>{l.toLocationName || l.locationName}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-center font-mono text-[11px] text-sky-700">
                              {l.transferDistance ? (
                                <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200">{l.transferDistance}</span>
                              ) : '—'}
                            </td>
                            <td className="px-4 py-3 text-center font-mono text-slate-700">
                              {l.prevQty !== undefined && l.newQty !== undefined ? `${l.prevQty} → ${l.newQty}` : '—'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold">
                              <span className={l.qtyDelta > 0 ? 'text-emerald-600' : l.qtyDelta < 0 ? 'text-rose-600' : 'text-slate-500'}>
                                {l.qtyDelta > 0 ? `+${l.qtyDelta}` : l.qtyDelta}
                              </span>
                            </td>
                            <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${rc.color}`}>{rc.label}</span></td>
                            <td className="px-4 py-3 font-mono text-[10px] text-slate-500">
                              <div>{l.referenceId || '—'}</div>
                              <div className="text-slate-400">{shortId(l.idempotencyKey)}</div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              {perms.canReverseLedger && l.qtyDelta !== 0 && l.reasonCode !== 'REVERSAL' && (
                                <button onClick={() => handleReverseLedgerEntry(l)} className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[10px] inline-flex items-center gap-1">
                                  <RotateCcw className="w-3 h-3" /> Reverse
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ---------------- 4. LOCATIONS & FACILITIES (MAPS) ---------------- */}
          {activeTab === 'locations' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Store & Facility Locations</h1>
                  <p className="text-sm text-slate-500 flex items-center gap-2">
                    <span>Geo-verified addresses for accurate receiving, shipping, and transfers.</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${settings.googleMapsApiKey ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800'}`}>
                      {settings.googleMapsApiKey ? 'Live Google Places Mode' : 'Free OSM Search + Google Maps Links'}
                    </span>
                  </p>
                </div>
                {perms.canManageLocations && (
                  <button
                    onClick={() => { setEditingLocation(null); setShowLocationModal(true); }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
                  >
                    <Plus className="w-4 h-4" /> Add Store / Facility
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {locations.map((loc) => {
                  const locBals = enrichedBalances.filter((b) => b.locationId === loc.id && b.item.status !== 'Archived');
                  const totalUnits = locBals.reduce((s, r) => s + r.onHand, 0);
                  const totalValue = locBals.reduce((s, r) => s + r.value, 0);
                  const isActive = loc.status !== 'Inactive';
                  return (
                    <div key={loc.id} className={`bg-white rounded-xl border p-5 shadow-sm flex flex-col justify-between gap-4 ${isActive ? 'border-slate-200' : 'border-slate-200 opacity-70'}`}>
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5">
                            <div className={`p-2 rounded-lg ${isActive ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                              <Building2 className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="font-bold text-slate-900 text-sm">{loc.name}</h3>
                                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>{loc.status || 'Active'}</span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono mt-0.5">{loc.code} · {loc.type}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="text-xs font-semibold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full mr-1">{totalUnits} units</span>
                            {perms.canManageLocations && (
                              <>
                                <button onClick={() => { setEditingLocation(loc); setShowLocationModal(true); }} className="p-1 text-slate-500 hover:text-indigo-600"><Edit3 className="w-3.5 h-3.5" /></button>
                                <button
                                  onClick={async () => {
                                    const nextStatus = isActive ? 'Inactive' : 'Active';
                                    if (localMode || !db) setLocations((p) => p.map((x) => (x.id === loc.id ? { ...x, status: nextStatus } : x)));
                                    else await updateDoc(publicDoc('locations', loc.id), { status: nextStatus });
                                    await logAudit('LOCATION_STATUS', loc.code, `Marked ${loc.name} as ${nextStatus}`);
                                    notify(`${loc.code} marked ${nextStatus}.`, 'info');
                                  }}
                                  title={isActive ? 'Deactivate Facility' : 'Reactivate Facility'}
                                  className="p-1 text-slate-400 hover:text-amber-600"
                                >
                                  <Archive className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Address & Contact */}
                        <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-1.5 text-xs">
                          <div className="flex items-start gap-2 text-slate-700">
                            <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                            <span>{loc.formattedAddress || 'No street address set'}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                            {loc.lat != null && loc.lng != null && (
                              <span className="font-mono flex items-center gap-1"><Compass className="w-3 h-3" /> {Number(loc.lat).toFixed(4)}, {Number(loc.lng).toFixed(4)}</span>
                            )}
                            {loc.manager && <span className="flex items-center gap-1"><User className="w-3 h-3" /> {loc.manager}</span>}
                            {loc.phone && <span className="flex items-center gap-1"><Phone className="w-3 h-3" /> {loc.phone}</span>}
                          </div>
                        </div>

                        <div className="mt-3 space-y-1.5">
                          {locBals.slice(0, 3).map((b) => (
                            <div key={b.id} className="flex items-center justify-between text-xs bg-slate-50/70 px-3 py-1.5 rounded-lg">
                              <span className="font-medium text-slate-700 truncate">{b.item.sku} · {b.item.name}</span>
                              <span className="font-mono font-semibold text-slate-900 ml-2">{b.onHand}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
                        <span className="text-slate-500">{perms.canViewCost ? `Value: ${formatCurrency(totalValue, settings.currency)}` : `${locBals.length} SKUs`}</span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setPreviewLocation(loc)}
                            className="font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200"
                          >
                            <MapPin className="w-3 h-3" /> Map Preview
                          </button>
                          <a
                            href={googleMapsPlaceUrl(loc)}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-sky-700 hover:text-sky-900 flex items-center gap-1 px-2 py-1 rounded bg-sky-50 hover:bg-sky-100"
                          >
                            <ExternalLink className="w-3 h-3" /> Google Maps
                          </a>
                          {perms.canRecordMovement && (
                            <button
                              onClick={() => openQuickOp('TRANSFER', locBals[0]?.itemId || '', loc.id)}
                              className="font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100"
                            >
                              <ArrowLeftRight className="w-3 h-3" /> Transfer
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ---------------- 5. PURCHASE ORDERS ---------------- */}
          {activeTab === 'pos' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Purchase Orders</h1>
                  <p className="text-sm text-slate-500">Receive inbound POs directly into a selected facility.</p>
                </div>
                {perms.canManagePO && (
                  <button onClick={() => { setPoPresetItem(null); setShowPOModal(true); }} className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm">
                    <Plus className="w-4 h-4" /> Create PO
                  </button>
                )}
              </div>

              <div className="space-y-4">
                {purchaseOrders.map((po) => {
                  const totalCost = (po.items || []).reduce((s, i) => s + Number(i.qty) * Number(i.unitCost || 0), 0);
                  const destLoc = locationMap[po.locationId];
                  return (
                    <div key={po.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <div className="flex items-center gap-3">
                          <div className="p-2.5 rounded-lg bg-sky-50 text-sky-600"><Truck className="w-5 h-5" /></div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">{po.poNumber}</span>
                              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${po.status === 'Received' ? 'bg-emerald-100 text-emerald-800' : po.status === 'Ordered' ? 'bg-sky-100 text-sky-800' : 'bg-slate-200 text-slate-700'}`}>{po.status}</span>
                            </div>
                            <div className="text-xs text-slate-500">Supplier: <strong>{po.supplier}</strong> · Dest: <strong>{destLoc?.name || po.locationId}</strong> · ETA: {po.expectedDate}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          {perms.canViewCost && <span className="text-sm font-bold font-mono">{formatCurrency(totalCost, settings.currency)}</span>}
                          {po.status !== 'Received' && perms.canReceivePO && (
                            <button onClick={() => handleReceivePO(po)} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5">
                              <ClipboardCheck className="w-3.5 h-3.5" /> Receive All
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="bg-slate-50 rounded-lg divide-y divide-slate-200/70">
                        {(po.items || []).map((li, idx) => (
                          <div key={idx} className="px-4 py-2 flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-800">{li.sku} · {li.name}</span>
                            <div className="flex items-center gap-4 font-mono">
                              <span className="text-slate-600">Qty: <strong>{li.qty}</strong></span>
                              {perms.canViewCost && <span className="text-slate-500">@ {formatCurrency(li.unitCost, settings.currency)}</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ---------------- 6. AUDIT & RBAC ---------------- */}
          {activeTab === 'audit' && (
            <>
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Audit Log & RBAC Matrix</h1>
                <p className="text-sm text-slate-500">Review role permissions and metadata change history.</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[700px]">
                  <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Role</th>
                      <th className="px-4 py-2.5 text-center">View Cost</th>
                      <th className="px-4 py-2.5 text-center">Edit Items</th>
                      <th className="px-4 py-2.5 text-center">Move / Adjust</th>
                      <th className="px-4 py-2.5 text-center">Manage PO</th>
                      <th className="px-4 py-2.5 text-center">Settings</th>
                      <th className="px-4 py-2.5 text-center">Reverse Ledger</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ROLES.map((r) => {
                      const p = ROLE_PERMISSIONS[r];
                      const icon = (ok) => ok ? <CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /> : <XCircle className="w-4 h-4 text-slate-300 mx-auto" />;
                      return (
                        <tr key={r} className={r === role ? 'bg-indigo-50/60' : ''}>
                          <td className="px-4 py-3 font-semibold text-slate-800">{r}</td>
                          <td className="px-4 py-3">{icon(p.canViewCost)}</td>
                          <td className="px-4 py-3">{icon(p.canEditItems)}</td>
                          <td className="px-4 py-3">{icon(p.canRecordMovement)}</td>
                          <td className="px-4 py-3">{icon(p.canManagePO)}</td>
                          <td className="px-4 py-3">{icon(p.canEditSettings)}</td>
                          <td className="px-4 py-3">{icon(p.canReverseLedger)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-800">Audit Trail</div>
                <div className="divide-y divide-slate-100">
                  {auditLogs.map((a) => (
                    <div key={a.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-bold text-indigo-700 mr-2">{a.action}</span>
                        <span className="font-semibold text-slate-800">{a.entity}</span>
                        <span className="text-slate-500 ml-2">— {a.details}</span>
                      </div>
                      <div className="text-slate-400">{a.performedBy} • {formatDateTime(a.createdAt)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ---------------- 7. BUSINESS SETTINGS ---------------- */}
          {activeTab === 'settings' && (
            <BusinessSettingsView
              settings={settings}
              canEdit={perms.canEditSettings}
              onSave={saveSettings}
              onResetDemo={async () => {
                applyLocalSeed();
                notify('Demo data restored in current session.', 'info');
              }}
            />
          )}
        </main>
      </div>

      {/* ------------------------------------------------------------------- */}
      {/* MODALS                                                              */}
      {/* ------------------------------------------------------------------- */}
      {showOpsModal && (
        <QuickOpsModal
          onClose={() => setShowOpsModal(false)}
          preset={opsPreset}
          items={items.filter((i) => i.status !== 'Archived')}
          locations={locations}
          balances={balances}
          reasonCodes={settings.reasonCodes || []}
          googleMapsApiKey={settings.googleMapsApiKey}
          distanceUnit={settings.distanceUnit || 'mi'}
          onSubmit={recordMovement}
        />
      )}

      {showItemModal && (
        <ItemModal
          onClose={() => setShowItemModal(false)}
          editingItem={editingItem}
          locations={locations}
          settings={settings}
          onSave={async (data, initialQty, initialLocId) => {
            if (editingItem) {
              if (localMode || !db) setItems((p) => p.map((i) => (i.id === editingItem.id ? { ...i, ...data } : i)));
              else await updateDoc(publicDoc('items', editingItem.id), data);
              await logAudit('ITEM_UPDATED', data.sku, `Updated SKU details/pricing/attributes for ${data.name}`);
              notify(`Updated ${data.sku}.`, 'success');
            } else {
              const newId = 'item-' + genUUID().slice(0, 8);
              if (localMode || !db) setItems((p) => [...p, { id: newId, ...data }]);
              else await setDoc(publicDoc('items', newId), data);
              if (Number(initialQty) > 0 && initialLocId) {
                await recordMovement({
                  mode: 'RECEIVE',
                  itemId: newId,
                  locationId: initialLocId,
                  qty: Number(initialQty),
                  reasonCode: 'ADJUSTMENT',
                  referenceId: 'INIT-STOCK',
                  notes: 'Initial stock on creation',
                  idempotencyKey: genUUID(),
                });
              }
              await logAudit('ITEM_CREATED', data.sku, `Added new SKU ${data.name}`);
              notify(`Added ${data.sku} to catalog.`, 'success');
            }
            setShowItemModal(false);
          }}
        />
      )}

      {showLocationModal && (
        <LocationModal
          onClose={() => setShowLocationModal(false)}
          editingLocation={editingLocation}
          googleMapsApiKey={settings.googleMapsApiKey}
          onSave={async (loc) => {
            if (editingLocation) {
              if (localMode || !db) setLocations((p) => p.map((x) => (x.id === editingLocation.id ? { ...x, ...loc } : x)));
              else await updateDoc(publicDoc('locations', editingLocation.id), loc);
              await logAudit('LOCATION_UPDATED', loc.code, `Updated ${loc.name}`);
            } else {
              const newLoc = { id: 'loc-' + genUUID().slice(0, 8), ...loc };
              if (localMode || !db) setLocations((p) => [...p, newLoc]);
              else await setDoc(publicDoc('locations', newLoc.id), newLoc);
              await logAudit('LOCATION_CREATED', loc.code, `Added ${loc.name}`);
            }
            notify(`Facility ${loc.code} saved.`, 'success');
            setShowLocationModal(false);
          }}
        />
      )}

      {previewLocation && (
        <MapPreviewModal
          location={previewLocation}
          apiKey={settings.googleMapsApiKey}
          onClose={() => setPreviewLocation(null)}
        />
      )}

      {showBulkModal && (
        <BulkActionModal
          onClose={() => setShowBulkModal(false)}
          count={selectedBalanceIds.length}
          categories={settings.categories || []}
          reasonCodes={settings.reasonCodes || []}
          onApply={async ({ action, value, reasonCode, notes }) => {
            const targets = enrichedBalances.filter((r) => selectedBalanceIds.includes(r.id));
            if (action === 'CATEGORY') {
              for (const t of targets) {
                if (localMode || !db) setItems((p) => p.map((i) => (i.id === t.itemId ? { ...i, category: value } : i)));
                else await updateDoc(publicDoc('items', t.itemId), { category: value });
              }
              notify(`Updated category to ${value} for ${targets.length} item(s).`, 'success');
            } else if (action === 'REORDER') {
              for (const t of targets) {
                if (localMode || !db) setItems((p) => p.map((i) => (i.id === t.itemId ? { ...i, reorderPoint: Number(value) } : i)));
                else await updateDoc(publicDoc('items', t.itemId), { reorderPoint: Number(value) });
              }
              notify(`Updated reorder point to ${value} for ${targets.length} item(s).`, 'success');
            } else if (action === 'STOCK_ADD' || action === 'STOCK_SET') {
              for (const t of targets) {
                await recordMovement({
                  mode: action === 'STOCK_ADD' ? 'RECEIVE' : 'SET_EXACT',
                  itemId: t.itemId,
                  locationId: t.locationId,
                  qty: Number(value),
                  reasonCode: reasonCode || 'ADJUSTMENT',
                  referenceId: 'BULK-ADJ',
                  notes: notes || 'Bulk stock adjustment',
                  idempotencyKey: genUUID(),
                });
              }
            }
            setSelectedBalanceIds([]);
            setShowBulkModal(false);
          }}
        />
      )}

      {showImportModal && (
        <CsvImportModal
          onClose={() => setShowImportModal(false)}
          locations={locations}
          onImport={async (rows, locId) => {
            let added = 0;
            for (const r of rows) {
              if (!r.sku || !r.name) continue;
              const existing = items.find((i) => i.sku.toLowerCase() === r.sku.toLowerCase());
              if (existing) {
                if (!isNaN(Number(r.qty))) {
                  await recordMovement({
                    mode: 'SET_EXACT',
                    itemId: existing.id,
                    locationId: locId,
                    qty: Number(r.qty),
                    reasonCode: 'CYCLE_COUNT',
                    referenceId: 'CSV-IMPORT',
                    notes: 'CSV bulk stock update',
                    idempotencyKey: genUUID(),
                  });
                }
              } else {
                const newId = 'item-' + genUUID().slice(0, 8);
                const newItem = {
                  sku: r.sku.toUpperCase(),
                  name: r.name,
                  category: r.category || 'Supplies',
                  uom: r.uom || 'EA',
                  reorderPoint: Number(r.reorderPoint) || 5,
                  unitCost: Number(r.unitCost) || 0,
                  retailPrice: Number(r.retailPrice) || 0,
                  status: 'Active',
                  attributes: {},
                };
                if (localMode || !db) setItems((p) => [...p, { id: newId, ...newItem }]);
                else await setDoc(publicDoc('items', newId), newItem);
                if (Number(r.qty) > 0) {
                  await recordMovement({
                    mode: 'RECEIVE',
                    itemId: newId,
                    locationId: locId,
                    qty: Number(r.qty),
                    reasonCode: 'PO_RECEIVE',
                    referenceId: 'CSV-IMPORT',
                    notes: 'Imported from CSV',
                    idempotencyKey: genUUID(),
                  });
                }
              }
              added++;
            }
            notify(`Processed ${added} CSV row(s).`, 'success');
            setShowImportModal(false);
          }}
        />
      )}

      {showPOModal && (
        <CreatePOModal
          onClose={() => setShowPOModal(false)}
          items={items.filter((i) => i.status !== 'Archived')}
          locations={locations}
          presetItem={poPresetItem}
          onCreate={async (po) => {
            const newPo = { id: 'po-' + genUUID().slice(0, 8), ...po, createdAt: new Date().toISOString() };
            if (localMode || !db) setPurchaseOrders((p) => [newPo, ...p]);
            else await addDoc(publicCol('purchase_orders'), newPo);
            await logAudit('PO_CREATED', po.poNumber, `Created PO for ${po.supplier}`);
            notify(`${po.poNumber} created.`, 'success');
            setShowPOModal(false);
          }}
        />
      )}

      {confirmModal && confirmModal.type === 'item' && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-5 border border-slate-200 space-y-4">
            <h3 className="font-bold text-slate-900">Archive or Delete {confirmModal.item.sku}?</h3>
            <p className="text-xs text-slate-600">Archiving hides the item while preserving ledger history. Permanent deletion removes the SKU and its balance rows.</p>
            <div className="flex flex-col gap-2">
              <button onClick={() => handleDeleteItem(confirmModal.item, false)} className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold">Archive Item (Recommended)</button>
              <button onClick={() => handleDeleteItem(confirmModal.item, true)} className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">Delete Permanently</button>
              <button onClick={() => setConfirmModal(null)} className="w-full py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 7. Sub-Components
// ---------------------------------------------------------------------------
function KpiCard({ title, value, sub, icon: Icon, color = 'indigo' }) {
  const styles = {
    indigo: 'bg-indigo-50 text-indigo-600',
    sky: 'bg-sky-50 text-sky-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    purple: 'bg-purple-50 text-purple-600',
    slate: 'bg-slate-100 text-slate-500',
  };
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-slate-500">{title}</span>
        <div className={`p-1.5 rounded-lg ${styles[color] || styles.indigo}`}><Icon className="w-4 h-4" /></div>
      </div>
      <div className="text-xl font-bold text-slate-900 tracking-tight">{value}</div>
      {sub && <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>}
    </div>
  );
}

function MapPreviewModal({ location, apiKey, onClose }) {
  const q =
    location.lat != null && location.lng != null
      ? `${location.lat},${location.lng}`
      : encodeURIComponent(location.formattedAddress || location.name || '');

  const embedSrc = apiKey
    ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(apiKey)}&q=${q}`
    : `https://maps.google.com/maps?q=${q}&z=15&output=embed`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-indigo-600" /> {location.name} ({location.code})
            </h3>
            <p className="text-xs text-slate-500">{location.formattedAddress}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
        </div>
        <div className="w-full h-80 bg-slate-100">
          <iframe
            title={`Map of ${location.name}`}
            src={embedSrc}
            className="w-full h-full border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-mono text-slate-500">
            {location.lat != null && location.lng != null ? `${Number(location.lat).toFixed(5)}, ${Number(location.lng).toFixed(5)}` : 'Coordinates not set'}
            {location.placeId ? ` · Place ID: ${location.placeId}` : ''}
          </div>
          <a
            href={googleMapsPlaceUrl(location)}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open in Google Maps
          </a>
        </div>
      </div>
    </div>
  );
}

function BusinessSettingsView({ settings, canEdit, onSave, onResetDemo }) {
  const [orgName, setOrgName] = useState(settings.orgName);
  const [currency, setCurrency] = useState(settings.currency);
  const [distanceUnit, setDistanceUnit] = useState(settings.distanceUnit || 'mi');
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState(settings.googleMapsApiKey || '');
  const [newCat, setNewCat] = useState('');
  const [newUom, setNewUom] = useState('');
  const [newReasonCode, setNewReasonCode] = useState('');
  const [newReasonLabel, setNewReasonLabel] = useState('');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Business Settings</h1>
          <p className="text-sm text-slate-500">Configure Google Maps / Places Search, organization profile, categories, UoMs, and reason codes.</p>
        </div>
        {!canEdit && (
          <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-amber-100 text-amber-800 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" /> Admin / Owner Role Required to Edit
          </span>
        )}
      </div>

      {/* Google Maps / Search Configuration */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-800">
            <Globe className="w-4 h-4 text-indigo-600" /> Google Maps & Address Search Configuration
          </div>
          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${googleMapsApiKey.trim() ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800'}`}>
            {googleMapsApiKey.trim() ? 'Live Google Places Mode' : 'Free Address Search Mode (OSM Nominatim)'}
          </span>
        </div>
        <p className="text-xs text-slate-500">
          Leave blank to use free OpenStreetMap address autocomplete + direct Google Maps route links immediately with zero setup. Enter a Google Maps JavaScript API Key (with Places API enabled) to upgrade to live Google Places Autocomplete and embedded Place maps.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="md:col-span-2">
            <label className="text-xs font-semibold text-slate-600">Google Maps JavaScript API Key (Optional)</label>
            <input
              disabled={!canEdit}
              type="password"
              value={googleMapsApiKey}
              onChange={(e) => setGoogleMapsApiKey(e.target.value)}
              placeholder="AIzaSy... (leave empty for free OSM search)"
              className="w-full mt-1 px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Distance Unit</label>
            <select disabled={!canEdit} value={distanceUnit} onChange={(e) => setDistanceUnit(e.target.value)} className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50">
              <option value="mi">Miles (mi)</option>
              <option value="km">Kilometers (km)</option>
            </select>
          </div>
        </div>
        {canEdit && (
          <div className="flex justify-end">
            <button
              onClick={() => onSave({ ...settings, googleMapsApiKey: googleMapsApiKey.trim(), distanceUnit }, `Updated Maps configuration (${googleMapsApiKey.trim() ? 'Google Places' : 'OSM Free'}, ${distanceUnit})`)}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              Save Maps Settings
            </button>
          </div>
        )}
      </div>

      {/* Org Profile */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <label className="text-xs font-semibold text-slate-600">Organization Name</label>
          <input disabled={!canEdit} value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50" />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-600">Default Currency</label>
          <select disabled={!canEdit} value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50">
            {Object.keys(CURRENCY_SYMBOLS).map((c) => <option key={c} value={c}>{c} ({CURRENCY_SYMBOLS[c]})</option>)}
          </select>
        </div>
        {canEdit && (
          <button
            onClick={() => onSave({ ...settings, orgName, currency }, `Updated org to ${orgName} (${currency})`)}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold h-[38px]"
          >
            Save Profile
          </button>
        )}
      </div>

      {/* Categories & UoM */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-800"><Tag className="w-4 h-4 text-indigo-600" /> Custom Categories</div>
          <div className="flex flex-wrap gap-2">
            {(settings.categories || []).map((c) => (
              <span key={c} className="inline-flex items-center gap-1.5 text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
                {c}
                {canEdit && <button onClick={() => onSave({ ...settings, categories: settings.categories.filter((x) => x !== c) }, `Removed category ${c}`)} className="text-slate-400 hover:text-rose-600"><X className="w-3 h-3" /></button>}
              </span>
            ))}
          </div>
          {canEdit && (
            <div className="flex gap-2 pt-2">
              <input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Add category..." className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg" />
              <button onClick={() => { if (!newCat.trim()) return; onSave({ ...settings, categories: [...(settings.categories || []), newCat.trim()] }, `Added category ${newCat.trim()}`); setNewCat(''); }} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold">Add</button>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-800"><Ruler className="w-4 h-4 text-indigo-600" /> Units of Measure (UoM)</div>
          <div className="flex flex-wrap gap-2">
            {(settings.uoms || []).map((u) => (
              <span key={u} className="inline-flex items-center gap-1.5 text-xs font-mono bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
                {u}
                {canEdit && <button onClick={() => onSave({ ...settings, uoms: settings.uoms.filter((x) => x !== u) }, `Removed UoM ${u}`)} className="text-slate-400 hover:text-rose-600"><X className="w-3 h-3" /></button>}
              </span>
            ))}
          </div>
          {canEdit && (
            <div className="flex gap-2 pt-2">
              <input value={newUom} onChange={(e) => setNewUom(e.target.value)} placeholder="e.g. CASE, GAL..." className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg font-mono uppercase" />
              <button onClick={() => { if (!newUom.trim()) return; onSave({ ...settings, uoms: [...(settings.uoms || []), newUom.trim().toUpperCase()] }, `Added UoM ${newUom.trim().toUpperCase()}`); setNewUom(''); }} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold">Add</button>
            </div>
          )}
        </div>
      </div>

      {/* Custom Reason Codes */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
        <div className="font-semibold text-sm text-slate-800">Stock Adjustment Reason Codes</div>
        <div className="flex flex-wrap gap-2">
          {(settings.reasonCodes || []).map((r) => (
            <span key={r.code} className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full font-semibold ${r.color}`}>
              <span>{r.label}</span><span className="font-mono text-[10px] opacity-75">({r.code})</span>
              {canEdit && r.code !== 'REVERSAL' && (
                <button onClick={() => onSave({ ...settings, reasonCodes: settings.reasonCodes.filter((x) => x.code !== r.code) }, `Removed reason code ${r.code}`)} className="hover:text-rose-700"><X className="w-3 h-3" /></button>
              )}
            </span>
          ))}
        </div>
        {canEdit && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
            <input value={newReasonCode} onChange={(e) => setNewReasonCode(e.target.value)} placeholder="CODE (e.g. PROMO_GIFT)" className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg font-mono uppercase" />
            <input value={newReasonLabel} onChange={(e) => setNewReasonLabel(e.target.value)} placeholder="Display Label" className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg" />
            <button onClick={() => { if (!newReasonCode.trim() || !newReasonLabel.trim()) return; const code = newReasonCode.trim().toUpperCase().replace(/\s+/g, '_'); onSave({ ...settings, reasonCodes: [...(settings.reasonCodes || []), { code, label: newReasonLabel.trim(), color: 'bg-indigo-100 text-indigo-800' }] }, `Added reason code ${code}`); setNewReasonCode(''); setNewReasonLabel(''); }} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold">Add Reason Code</button>
          </div>
        )}
      </div>

      {canEdit && (
        <div className="flex justify-end">
          <button onClick={onResetDemo} className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700">Restore Sample Demo Data</button>
        </div>
      )}
    </div>
  );
}

function QuickOpsModal({ onClose, preset, items, locations, balances, reasonCodes, googleMapsApiKey, distanceUnit, onSubmit }) {
  const [mode, setMode] = useState(preset.mode || 'TRANSFER');
  const [itemId, setItemId] = useState(preset.itemId || items[0]?.id || '');
  const [locationId, setLocationId] = useState(preset.locationId || locations[0]?.id || '');
  const [toLocationId, setToLocationId] = useState(
    locations.find((l) => l.id !== (preset.locationId || locations[0]?.id))?.id || locations[0]?.id || ''
  );
  const [useExternal, setUseExternal] = useState(false);
  const [externalLocation, setExternalLocation] = useState(null);

  const currentBal = balances.find((b) => b.itemId === itemId && b.locationId === locationId);
  const [qty, setQty] = useState(preset.mode === 'SET_EXACT' ? (currentBal?.onHand ?? 0) : 1);
  const [reasonCode, setReasonCode] = useState(
    preset.mode === 'SET_EXACT' ? 'CYCLE_COUNT' : preset.mode === 'ISSUE' ? 'SALE' : 'TRANSFER_OUT'
  );
  const [referenceId, setReferenceId] = useState('');
  const [notes, setNotes] = useState('');
  const [barcode, setBarcode] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(genUUID());
  const [submitting, setSubmitting] = useState(false);

  const srcLoc = locations.find((l) => l.id === locationId);
  const dstLoc = useExternal ? externalLocation : locations.find((l) => l.id === toLocationId);
  const showRouteCard = (mode === 'TRANSFER' || mode === 'ISSUE' || mode === 'RECEIVE') && srcLoc && dstLoc && (dstLoc.formattedAddress || dstLoc.lat != null);
  const distanceStr = showRouteCard
    ? computeDistance(srcLoc.lat, srcLoc.lng, dstLoc.lat, dstLoc.lng, distanceUnit)
    : null;

  const handleBarcodeLookup = (val) => {
    setBarcode(val);
    const match = items.find((i) => i.barcode === val.trim() || i.sku.toLowerCase() === val.trim().toLowerCase());
    if (match) setItemId(match.id);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <SlidersHorizontal className="w-5 h-5 text-indigo-600" />
            <span>Move, Transfer & Adjust Stock</span>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSubmitting(true);
            const ok = await onSubmit({
              mode, itemId, locationId, toLocationId,
              externalLocation: useExternal ? externalLocation : null,
              qty, reasonCode, referenceId, notes, idempotencyKey,
            });
            setSubmitting(false);
            if (ok) onClose();
          }}
          className="p-5 space-y-4 overflow-y-auto"
        >
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 bg-slate-100 p-1 rounded-xl">
            {[
              { id: 'TRANSFER', label: 'Transfer' },
              { id: 'RECEIVE', label: 'Add (+)' },
              { id: 'ISSUE', label: 'Deduct (−)' },
              { id: 'SET_EXACT', label: 'Set Exact' },
              { id: 'RESERVE', label: 'Reserve' },
              { id: 'RELEASE', label: 'Release' },
            ].map((m) => (
              <button
                type="button"
                key={m.id}
                onClick={() => {
                  setMode(m.id);
                  setUseExternal(false);
                  if (m.id === 'SET_EXACT') { setReasonCode('CYCLE_COUNT'); setQty(currentBal?.onHand ?? 0); }
                  else if (m.id === 'RECEIVE') { setReasonCode('PO_RECEIVE'); setQty(1); }
                  else if (m.id === 'ISSUE') { setReasonCode('SALE'); setQty(1); }
                  else if (m.id === 'TRANSFER') { setReasonCode('TRANSFER_OUT'); setQty(1); }
                }}
                className={`py-1.5 rounded-lg text-[10px] font-bold transition ${mode === m.id ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <input type="text" value={barcode} onChange={(e) => handleBarcodeLookup(e.target.value)} placeholder="Scan barcode or type SKU to select..." className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono" />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Item</label>
              <select value={itemId} onChange={(e) => setItemId(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                {items.map((i) => <option key={i.id} value={i.id}>{i.sku} — {i.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {mode === 'TRANSFER' || mode === 'ISSUE' ? 'Source Facility (From)' : 'Target Facility'}
              </label>
              <select value={locationId} onChange={(e) => setLocationId(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                {locations.map((l) => <option key={l.id} value={l.id}>{l.code} · {l.name} ({l.type})</option>)}
              </select>
            </div>
          </div>

          {/* Destination / External Location Selector */}
          {(mode === 'TRANSFER' || mode === 'ISSUE' || mode === 'RECEIVE') && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  {mode === 'RECEIVE' ? 'Origin / Supplier Location (Optional)' : 'Destination Facility (To)'}
                </label>
                {mode === 'TRANSFER' && (
                  <button
                    type="button"
                    onClick={() => setUseExternal((x) => !x)}
                    className="text-[11px] font-semibold text-indigo-600 hover:underline"
                  >
                    {useExternal ? '← Choose Internal Facility' : '+ One-off External Address'}
                  </button>
                )}
              </div>

              {mode === 'TRANSFER' && !useExternal ? (
                <select value={toLocationId} onChange={(e) => setToLocationId(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.code} · {l.name} — {l.formattedAddress || l.type}</option>
                  ))}
                </select>
              ) : (
                <AddressSearchInput
                  apiKey={googleMapsApiKey}
                  value={externalLocation?.formattedAddress || ''}
                  onSelect={(place) => setExternalLocation(place)}
                  placeholder="Search external store, customer site, or supplier address..."
                />
              )}

              {showRouteCard && mode === 'TRANSFER' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-600">
                  <div className="flex items-center gap-1.5 font-semibold text-sky-800">
                    <Navigation className="w-3.5 h-3.5" />
                    <span>{distanceStr ? `Est. straight-line distance: ${distanceStr}` : 'Coordinates needed for distance'}</span>
                  </div>
                  <a
                    href={googleMapsRouteUrl(srcLoc, dstLoc)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                  >
                    Open Route in Google Maps <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 px-3 py-2 rounded-lg">
            <span>Current On Hand at <strong>{srcLoc?.code || 'Facility'}</strong>: <strong>{currentBal?.onHand ?? 0}</strong> (Reserved: {currentBal?.reserved ?? 0})</span>
            <span className="font-mono text-slate-500">v{currentBal?.version ?? 0}</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">{mode === 'SET_EXACT' ? 'Exact New Quantity' : 'Quantity'}</label>
              <input type="number" min={mode === 'SET_EXACT' ? 0 : 1} value={qty} onChange={(e) => setQty(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono font-bold" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Reason Code</label>
              <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                {reasonCodes.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <input value={referenceId} onChange={(e) => setReferenceId(e.target.value)} placeholder="Ref / PO / Order ID" className="px-3 py-2 text-xs border border-slate-200 rounded-lg" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reason notes..." className="px-3 py-2 text-xs border border-slate-200 rounded-lg" />
          </div>

          <div className="flex items-center justify-between text-[10px] bg-indigo-50 px-3 py-1.5 rounded-lg font-mono text-indigo-800">
            <span className="truncate">IDEMPOTENCY: {idempotencyKey}</span>
            <button type="button" onClick={() => setIdempotencyKey(genUUID())} className="ml-2 text-indigo-600"><RefreshCw className="w-3 h-3" /></button>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg">{submitting ? 'Saving...' : 'Commit Movement'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function LocationModal({ onClose, editingLocation, googleMapsApiKey, onSave }) {
  const [name, setName] = useState(editingLocation?.name || '');
  const [code, setCode] = useState(editingLocation?.code || '');
  const [type, setType] = useState(editingLocation?.type || 'Warehouse');
  const [formattedAddress, setFormattedAddress] = useState(editingLocation?.formattedAddress || '');
  const [placeId, setPlaceId] = useState(editingLocation?.placeId || '');
  const [lat, setLat] = useState(editingLocation?.lat ?? '');
  const [lng, setLng] = useState(editingLocation?.lng ?? '');
  const [phone, setPhone] = useState(editingLocation?.phone || '');
  const [manager, setManager] = useState(editingLocation?.manager || '');
  const [status, setStatus] = useState(editingLocation?.status || 'Active');

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-indigo-600" />
            {editingLocation ? `Edit Facility: ${editingLocation.code}` : 'Add Store / Facility'}
          </h3>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave({
              name: name.trim(),
              warehouse: name.trim(),
              code: code.trim().toUpperCase(),
              type,
              formattedAddress: formattedAddress.trim(),
              placeId,
              lat: lat !== '' ? Number(lat) : null,
              lng: lng !== '' ? Number(lng) : null,
              phone: phone.trim(),
              manager: manager.trim(),
              status,
            });
          }}
          className="p-5 space-y-3 text-xs overflow-y-auto"
        >
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Search Address / Place (Powered by {googleMapsApiKey ? 'Google Places' : 'OpenStreetMap'})</label>
            <AddressSearchInput
              apiKey={googleMapsApiKey}
              value={formattedAddress}
              onSelect={(place) => {
                setFormattedAddress(place.formattedAddress);
                setPlaceId(place.placeId || '');
                if (place.lat != null) setLat(place.lat.toFixed(6));
                if (place.lng != null) setLng(place.lng.toFixed(6));
                if (!name.trim() && place.name) setName(place.name);
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="font-semibold text-slate-600">Facility Name *</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bay Ridge Retail Store" className="w-full mt-1 px-2.5 py-2 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Code *</label>
              <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. BR-ST" className="w-full mt-1 px-2.5 py-2 border border-slate-200 rounded-lg font-mono uppercase" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-600">Facility Type</label>
              <select value={type} onChange={(e) => setType(e.target.value)} className="w-full mt-1 px-2.5 py-2 border border-slate-200 rounded-lg bg-white">
                {FACILITY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-600">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full mt-1 px-2.5 py-2 border border-slate-200 rounded-lg bg-white">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-600">Formatted Street Address</label>
            <input value={formattedAddress} onChange={(e) => setFormattedAddress(e.target.value)} placeholder="Street, City, State, ZIP" className="w-full mt-1 px-2.5 py-2 border border-slate-200 rounded-lg" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-600">Latitude</label>
              <input type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="40.6219" className="w-full mt-1 px-2.5 py-2 border border-slate-200 rounded-lg font-mono" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Longitude</label>
              <input type="number" step="any" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="-74.0281" className="w-full mt-1 px-2.5 py-2 border border-slate-200 rounded-lg font-mono" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-600">Manager</label>
              <input value={manager} onChange={(e) => setManager(e.target.value)} placeholder="Site Manager" className="w-full mt-1 px-2.5 py-2 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Phone</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 (555) 010-0000" className="w-full mt-1 px-2.5 py-2 border border-slate-200 rounded-lg" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg">Save Facility</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ItemModal({ onClose, editingItem, locations, settings, onSave }) {
  const [sku, setSku] = useState(editingItem?.sku || '');
  const [name, setName] = useState(editingItem?.name || '');
  const [category, setCategory] = useState(editingItem?.category || settings.categories?.[0] || 'Supplies');
  const [uom, setUom] = useState(editingItem?.uom || settings.uoms?.[0] || 'EA');
  const [reorderPoint, setReorderPoint] = useState(editingItem?.reorderPoint ?? 10);
  const [targetPar, setTargetPar] = useState(editingItem?.targetPar ?? 25);
  const [unitCost, setUnitCost] = useState(editingItem?.unitCost ?? 0);
  const [retailPrice, setRetailPrice] = useState(editingItem?.retailPrice ?? 0);
  const [barcode, setBarcode] = useState(editingItem?.barcode || '');
  const [supplier, setSupplier] = useState(editingItem?.supplier || '');
  const [status, setStatus] = useState(editingItem?.status || 'Active');
  const [description, setDescription] = useState(editingItem?.description || '');
  const [initialQty, setInitialQty] = useState(0);
  const [initialLocId, setInitialLocId] = useState(locations[0]?.id || '');
  const [attrs, setAttrs] = useState(editingItem?.attributes ? Object.entries(editingItem.attributes).map(([k, v]) => ({ k, v })) : []);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] flex flex-col border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <h3 className="font-bold text-slate-900">{editingItem ? `Edit SKU: ${editingItem.sku}` : 'Add New Catalog Item'}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const attributes = {};
            attrs.forEach(({ k, v }) => { if (k.trim() && v.trim()) attributes[k.trim()] = v.trim(); });
            onSave({
              sku: sku.trim().toUpperCase(), name: name.trim(), category, uom,
              reorderPoint: Number(reorderPoint), targetPar: Number(targetPar),
              unitCost: Number(unitCost), retailPrice: Number(retailPrice),
              barcode: barcode.trim(), supplier: supplier.trim(), status,
              description: description.trim(), attributes,
            }, initialQty, initialLocId);
          }}
          className="p-5 space-y-3 text-xs overflow-y-auto"
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div><label className="font-semibold text-slate-600">SKU *</label><input required value={sku} onChange={(e) => setSku(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono" /></div>
            <div><label className="font-semibold text-slate-600">Barcode</label><input value={barcode} onChange={(e) => setBarcode(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono" /></div>
            <div><label className="font-semibold text-slate-600">Status</label><select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"><option value="Active">Active</option><option value="Archived">Archived</option></select></div>
          </div>
          <div><label className="font-semibold text-slate-600">Item Name *</label><input required value={name} onChange={(e) => setName(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg" /></div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div><label className="font-semibold text-slate-600">Category</label><select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">{(settings.categories || ['Supplies']).map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
            <div><label className="font-semibold text-slate-600">UoM</label><select value={uom} onChange={(e) => setUom(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">{(settings.uoms || ['EA']).map((u) => <option key={u} value={u}>{u}</option>)}</select></div>
            <div><label className="font-semibold text-slate-600">Supplier</label><input value={supplier} onChange={(e) => setSupplier(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg" /></div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div><label className="font-semibold text-slate-600">Unit Cost</label><input type="number" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg" /></div>
            <div><label className="font-semibold text-slate-600">Retail Price</label><input type="number" step="0.01" value={retailPrice} onChange={(e) => setRetailPrice(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg" /></div>
            <div><label className="font-semibold text-slate-600">Reorder Pt</label><input type="number" value={reorderPoint} onChange={(e) => setReorderPoint(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg" /></div>
            <div><label className="font-semibold text-slate-600">Target Par</label><input type="number" value={targetPar} onChange={(e) => setTargetPar(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg" /></div>
          </div>
          <div><label className="font-semibold text-slate-600">Description</label><input value={description} onChange={(e) => setDescription(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg" /></div>

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700">Custom Attributes (Batch, Expiry, Size, Warranty...)</span>
              <button type="button" onClick={() => setAttrs([...attrs, { k: '', v: '' }])} className="text-indigo-600 hover:underline font-semibold">+ Add Field</button>
            </div>
            {attrs.map((a, idx) => (
              <div key={idx} className="flex gap-2">
                <input value={a.k} onChange={(e) => setAttrs(attrs.map((x, i) => (i === idx ? { ...x, k: e.target.value } : x)))} placeholder="Key" className="flex-1 px-2.5 py-1 border border-slate-200 rounded-lg" />
                <input value={a.v} onChange={(e) => setAttrs(attrs.map((x, i) => (i === idx ? { ...x, v: e.target.value } : x)))} placeholder="Value" className="flex-1 px-2.5 py-1 border border-slate-200 rounded-lg" />
                <button type="button" onClick={() => setAttrs(attrs.filter((_, i) => i !== idx))} className="text-rose-500 px-1"><X className="w-4 h-4" /></button>
              </div>
            ))}
          </div>

          {!editingItem && (
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div><label className="font-semibold text-slate-600">Initial Stock Qty</label><input type="number" min={0} value={initialQty} onChange={(e) => setInitialQty(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg" /></div>
              <div><label className="font-semibold text-slate-600">Initial Facility</label><select value={initialLocId} onChange={(e) => setInitialLocId(e.target.value)} className="w-full mt-1 px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">{locations.map((l) => <option key={l.id} value={l.id}>{l.code} · {l.name}</option>)}</select></div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={onClose} className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">Save SKU</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function BulkActionModal({ onClose, count, categories, reasonCodes, onApply }) {
  const [action, setAction] = useState('STOCK_SET');
  const [value, setValue] = useState('10');
  const [reasonCode, setReasonCode] = useState('CYCLE_COUNT');
  const [notes, setNotes] = useState('');
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between"><h3 className="font-bold text-slate-900">Bulk Edit ({count} items)</h3><button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button></div>
        <select value={action} onChange={(e) => setAction(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
          <option value="STOCK_SET">Set Exact On-Hand Quantity</option>
          <option value="STOCK_ADD">Add Stock (+)</option>
          <option value="CATEGORY">Change Category</option>
          <option value="REORDER">Update Reorder Point</option>
        </select>
        {action === 'CATEGORY' ? (
          <select value={value} onChange={(e) => setValue(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        ) : (
          <input type="number" value={value} onChange={(e) => setValue(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono" />
        )}
        {(action === 'STOCK_SET' || action === 'STOCK_ADD') && (
          <>
            <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">{reasonCodes.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}</select>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Bulk adjustment notes..." className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
          </>
        )}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
          <button onClick={() => onApply({ action, value, reasonCode, notes })} className="px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">Apply Bulk Change</button>
        </div>
      </div>
    </div>
  );
}

function CsvImportModal({ onClose, locations, onImport }) {
  const [text, setText] = useState('SKU-NEW-01,USB-C Dock,Peripherals,EA,12,45,89,5\nELC-MBP-14,MacBook Pro 14" M3,Laptops,EA,22,1420,1999,10');
  const [locId, setLocId] = useState(locations[0]?.id || '');
  const handleImport = () => {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const rows = lines.map((line) => {
      const [sku, name, category, uom, qty, unitCost, retailPrice, reorderPoint] = line.split(',').map((s) => (s || '').trim());
      return { sku, name, category, uom, qty, unitCost, retailPrice, reorderPoint };
    });
    onImport(rows, locId);
  };
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between"><h3 className="font-bold text-slate-900 flex items-center gap-2"><FileSpreadsheet className="w-4 h-4 text-indigo-600" /> Import CSV Rows</h3><button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button></div>
        <p className="text-[11px] text-slate-500 font-mono">Format: sku,name,category,uom,qty,unitCost,retailPrice,reorderPoint</p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} className="w-full p-2.5 text-xs font-mono border border-slate-200 rounded-lg" />
        <select value={locId} onChange={(e) => setLocId(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">{locations.map((l) => <option key={l.id} value={l.id}>Target Facility: {l.code} · {l.name}</option>)}</select>
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
          <button onClick={handleImport} className="px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">Process Import</button>
        </div>
      </div>
    </div>
  );
}

function CreatePOModal({ onClose, items, locations, presetItem, onCreate }) {
  const [supplier, setSupplier] = useState('Ingram Micro Tech');
  const [locationId, setLocationId] = useState(locations[0]?.id || '');
  const [itemId, setItemId] = useState(presetItem?.id || items[0]?.id || '');
  const [qty, setQty] = useState(15);
  const [expectedDate, setExpectedDate] = useState(new Date(Date.now() + 5 * 86400 * 1000).toISOString().slice(0, 10));
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50"><h3 className="font-bold text-slate-900">Draft Purchase Order</h3><button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button></div>
        <form onSubmit={(e) => { e.preventDefault(); const item = items.find((i) => i.id === itemId); if (!item) return; onCreate({ poNumber: `PO-2026-${Math.floor(200 + Math.random() * 799)}`, supplier, status: 'Ordered', expectedDate, locationId, items: [{ itemId: item.id, sku: item.sku, name: item.name, qty: Number(qty), receivedQty: 0, unitCost: Number(item.unitCost || 0) }] }); }} className="p-5 space-y-3 text-sm">
          <input required value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Supplier" className="w-full px-3 py-1.5 border border-slate-200 rounded-lg" />
          <select value={itemId} onChange={(e) => setItemId(e.target.value)} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white">{items.map((i) => <option key={i.id} value={i.id}>{i.sku} — {i.name}</option>)}</select>
          <div className="grid grid-cols-2 gap-3">
            <input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="px-3 py-1.5 border border-slate-200 rounded-lg" />
            <input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} className="px-3 py-1.5 border border-slate-200 rounded-lg" />
          </div>
          <select value={locationId} onChange={(e) => setLocationId(e.target.value)} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white">{locations.map((l) => <option key={l.id} value={l.id}>{l.code} · {l.name}</option>)}</select>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg">Submit PO</button>
          </div>
        </form>
      </div>
    </div>
  );
}