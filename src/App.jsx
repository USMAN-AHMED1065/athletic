import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Catalog, Product, Tracking, Photo } from './Store.jsx'
import Home from './Home.jsx'

let token = ''
export const rs = n => 'Rs. ' + Number(n).toLocaleString('en-PK')
export const toast = m => window.dispatchEvent(new CustomEvent('toast', { detail: m }))

export async function api(path, body, method = body ? 'POST' : 'GET') {
  const r = await fetch('/api/' + path, { method, body: body && JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } })
  const d = await r.json().catch(() => ({ error: 'Server is not responding' }))
  if (!r.ok || d.error) { toast(d.error); throw new Error(d.error) }
  return d
}
export function useData(path) {
  const [data, set] = useState()
  const load = () => path ? api(path).then(set).catch(() => {}) : Promise.resolve()
  useEffect(() => { load() }, [])
  return [data, load]
}
function Toast() {
  const [msg, set] = useState('')
  useEffect(() => {
    const show = e => { set(e.detail); setTimeout(() => set(''), 3500) }
    window.addEventListener('toast', show)
    return () => window.removeEventListener('toast', show)
  }, [])
  return msg && <div role="alert" className="fixed bottom-4 right-4 z-20 bg-ink px-4 py-3 rounded-md">{msg}</div>
}
export function Form({ fields, label, onSubmit }) {
  return <form className="flex flex-wrap gap-2 mb-4" onSubmit={async e => { e.preventDefault(); const f = e.target
    try { await onSubmit(Object.fromEntries(new FormData(f))); f.reset() } catch {} }}>
    {fields.map(([name, text, type = 'text', val]) => <input key={name} name={name} type={type} defaultValue={val} aria-label={text} placeholder={text}
      required={!text.includes('optional')} />)}
    <button className="btn">{label}</button></form>
}
const Table = ({ head, rows }) => <div className="overflow-x-auto bg-ink rounded-lg border border-slate-800">
  <table className="w-full"><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>
  {!rows.length && <p className="p-4 text-slate-500">Nothing here yet.</p>}</div>

function Shop({ user, pos, shared }) {
  const [products, load] = useData('products'), [orders, loadOrders] = useData(pos ? 'orders' : null)
  const local = useState({}), [cart, setCart] = shared || local
  const [q, setQ] = useState(''), [cat, setCat] = useState('All')
  const [coupon, setCoupon] = useState(''), [receipt, setReceipt] = useState()
  if (!products) return <p>Loading products…</p>
  const items = products.filter(p => cart[p.id]).map(p => ({ ...p, qty: cart[p.id] }))
  const total = items.reduce((s, i) => s + i.price * i.qty, 0)
  const set = (id, n) => setCart({ ...cart, [id]: n })
  const shown = products.filter(p => (cat === 'All' || p.category === cat) && (p.name + p.sku + p.brand).toLowerCase().includes(q.toLowerCase()))
  async function order(extra) {
    if (!user) return toast('Log in or register to place your order')
    setReceipt(await api('orders', { items: items.map(({ id, qty }) => ({ id, qty })), pos, coupon, ...extra }))
    setCart({}); setCoupon(''); load(); if (pos) loadOrders()
  }
  return <>
    {!pos && <div className="relative overflow-hidden bg-pitch text-white rounded-xl p-8 md:p-14 mb-6">
      <div className="absolute -right-16 -top-10 w-72 h-72 rounded-full border-4 border-white/30" />
      <div className="absolute right-20 inset-y-0 border-l-4 border-white/30" />
      <h1 className="relative text-5xl md:text-7xl">Gear up for match day</h1>
      <p className="relative mt-2 text-lg">Cash on Delivery on every online order.</p></div>}
    <div className="grid lg:grid-cols-[1fr_20rem] gap-6 items-start">
      <section>
        <input className="w-full mb-3" placeholder="Search by name, code or brand" value={q} onChange={e => setQ(e.target.value)} />
        <div className="flex flex-wrap gap-2 mb-4">{['All', ...new Set(products.map(p => p.category))].map(c =>
          <button key={c} className={c === cat ? 'btn' : 'alt'} onClick={() => setCat(c)}>{c}</button>)}</div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">{shown.map(p => <article key={p.id} className="bg-ink rounded-lg border border-slate-800 overflow-hidden flex flex-col">
          <Photo p={p} />
          <div className="p-3 flex flex-col gap-1 grow"><h2 className="text-2xl">{p.name}</h2>
            <p className="text-sm text-slate-500">{p.brand}, {p.stock ? p.stock + ' in stock' : 'sold out'}</p>
            <p className="font-semibold mt-auto">{rs(p.price)}</p>
            <button className="btn" disabled={(cart[p.id] || 0) >= p.stock} onClick={() => set(p.id, (cart[p.id] || 0) + 1)}>Add to cart</button></div>
        </article>)}</div>
        {!shown.length && <p>No products match. Try another search.</p>}
      </section>
      <aside className="bg-ink rounded-lg border border-slate-800 p-4 lg:sticky lg:top-4">
        <h2 className="text-3xl mb-2">{pos ? 'Current sale' : 'Your cart'}</h2>
        {!items.length && <p className="text-slate-500">Add a product to start.</p>}
        {items.map(i => <div key={i.id} className="flex justify-between items-center py-2 border-b">
          <span>{i.name} × {i.qty}</span><button className="alt" aria-label={'Remove one ' + i.name} onClick={() => set(i.id, i.qty - 1)}>−</button></div>)}
        {items.length > 0 && <>
          <p className="text-xl font-semibold my-3">Subtotal {rs(total)}</p>
          <input className="w-full mb-3" placeholder="Coupon code (optional)" value={coupon} onChange={e => setCoupon(e.target.value)} />
          {pos ? <div className="flex gap-2"><button className="btn grow" onClick={() => order({ payment: 'CASH' })}>Paid by cash</button>
            <button className="btn grow" onClick={() => order({ payment: 'CARD' })}>Paid by card</button></div>
            : <Form fields={[['address', 'Delivery address and phone', 'text', user?.phone && user?.address ? `${user.address}, ${user.phone}` : user?.address || '']]} label="Place order" onSubmit={order} />}
        </>}
        {receipt && <div className="mt-4 border-t-2 border-dashed pt-3"><b>Receipt #{receipt.id}</b>
          {receipt.items.map(i => <p key={i.id}>{i.name} × {i.qty}: {rs(i.price * i.qty)}</p>)}
          <p>Discount: {rs(receipt.discount)}</p><b>Total: {rs(receipt.total)}</b>
          {pos && <button className="alt block mt-2" onClick={() => window.print()}>Print</button>}</div>}
      </aside>
    </div>
    {pos && orders && <><h2 className="text-2xl mt-8 mb-3">Recent POS sales</h2>
      <Table head={['Sale', 'Payment', 'Items', 'Total', 'Date']} rows={orders.filter(o => o.type === 'POS').slice(0, 20).map(o =>
        ['#' + o.id, o.payment, o.items.map(i => `${i.name} × ${i.qty}`).join(', '), rs(o.total), o.date.slice(0, 10)])} /></>}</>
}
function Orders({ manage }) {
  const [orders, load] = useData('orders')
  const next = { PENDING: ['PROCESSING', 'CANCELLED'], PROCESSING: ['DELIVERED', 'CANCELLED'] }
  const wa = o => { const p = (o.user.phone || '').replace(/\D/g, '')
    return p ? `https://wa.me/${p}?text=${encodeURIComponent(`Hi ${o.user.name}, your Athletic order #${o.id} (Rs. ${o.total}) is ${o.status}.`)}` : null }
  return <Table head={['Order', 'Customer', 'Items', 'Total', 'Status']} rows={(orders || []).map(o => ['#' + o.id, o.user.name + (o.address ? ', ' + o.address : ''),
    o.items.map(i => `${i.name} × ${i.qty}`).join(', '), rs(o.total),
    <div className="flex flex-wrap gap-2 items-center"><span>{o.status}</span>{manage && o.type === 'ONLINE' && next[o.status]?.map(s => <button key={s} className="alt"
      onClick={() => api('orders/' + o.id, { status: s }, 'PATCH').then(load)}>Mark {s.toLowerCase()}</button>)}
      {manage && wa(o) && <a href={wa(o)} target="_blank" rel="noreferrer" className="alt">WhatsApp</a>}</div>])} />
}
function Products() {
  const [list, load] = useData('products')
  return <><Form fields={[['name', 'Name'], ['sku', 'Product code'], ['category', 'Category'], ['brand', 'Brand'], ['description', 'Description (optional)'],
      ['price', 'Price', 'number'], ['cost', 'Cost (optional)', 'number'], ['stock', 'Stock', 'number'], ['image', 'Image link (optional)']]}
    label="Add product" onSubmit={b => api('products', b).then(load)} />
    <p className="mb-2">Update a product (leave optional fields blank to keep existing values):</p>
    <Form fields={[['id', 'Product ID', 'number'], ['price', 'New price (optional)', 'number'], ['stock', 'New stock (optional)', 'number'],
      ['cost', 'New cost (optional)', 'number'], ['description', 'New description (optional)']]} label="Update" onSubmit={b => api('products/' + b.id, b, 'PATCH').then(load)} />
    <Table head={['ID', 'Name', 'Code', 'Category', 'Stock', 'Page', '']} rows={(list || []).map(p => [p.id, p.name, p.sku, p.category, p.stock,
      <div className="flex gap-2"><button className="alt" onClick={() => { location.hash = 'product-' + p.id }}>View</button></div>,
      <button className="alt" onClick={() => api('products/' + p.id, null, 'DELETE').then(load)}>Remove</button>])} /></>
}
function Suppliers() {
  const [list, load] = useData('suppliers')
  return <><Form fields={[['name', 'Supplier name'], ['phone', 'Phone (optional)'], ['email', 'Email (optional)', 'email'], ['address', 'Address (optional)']]}
    label="Add supplier" onSubmit={b => api('suppliers', b).then(load)} />
    <Table head={['ID', 'Name', 'Phone', 'Email', 'Address', 'Purchases', 'Total spent', '']} rows={(list || []).map(s => [
      s.id, s.name, s.phone || '—', s.email || '—', s.address || '—', s.purchases.length,
      rs(s.purchases.reduce((sum, p) => sum + p.qty * p.cost, 0)),
      <button className="alt" onClick={() => api('suppliers/' + s.id, { active: !s.active }, 'PATCH').then(load)}>{s.active ? 'Deactivate' : 'Activate'}</button>])} /></>
}
function Purchases() {
  const [list, load] = useData('purchases'), [suppliers] = useData('suppliers'), [products] = useData('products')
  const [supplierId, setSupplierId] = useState(''), [lines, setLines] = useState([])
  const addLine = b => { setLines([...lines, { productId: +b.productId, qty: +b.qty, cost: +b.cost }]) }
  const total = lines.reduce((s, l) => s + l.qty * l.cost, 0)
  async function submitAll() {
    if (!supplierId || !lines.length) return toast('Select a supplier and add at least one product')
    await api('purchases', { supplierId: +supplierId, items: lines })
    setLines([]); toast('Purchase recorded'); load()
  }
  return <>
    <div className="card mb-4">
      <h2 className="text-xl mb-2">New multi-item purchase</h2>
      <div className="flex flex-wrap gap-2 mb-3 items-center">
        <select value={supplierId} onChange={e => setSupplierId(e.target.value)}>
          <option value="">Select supplier…</option>
          {(suppliers || []).filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {lines.length > 0 && <><span className="font-semibold">Total: {rs(total)}</span>
          <button className="btn" onClick={submitAll}>Save purchase ({lines.length})</button></>}
      </div>
      <Form fields={[['productId', 'Product ID', 'number'], ['qty', 'Quantity', 'number'], ['cost', 'Unit cost', 'number']]} label="Add line" onSubmit={addLine} />
      {lines.length > 0 && <Table head={['Product', 'Qty', 'Unit cost', 'Subtotal', '']} rows={lines.map((l, idx) => [
        products?.find(p => p.id === l.productId)?.name || ('#' + l.productId), l.qty, rs(l.cost), rs(l.qty * l.cost),
        <button className="alt" onClick={() => setLines(lines.filter((_, j) => j !== idx))}>Remove</button>])} />}
    </div>
    <Table head={['Date', 'Supplier', 'Product ID', 'Quantity', 'Total']} rows={(list || []).map(p => [p.date.slice(0, 10), p.supplier, p.productId, p.qty, rs(p.qty * p.cost)])} /></>
}
function Customers() {
  const [list] = useData('customers')
  return <Table head={['ID', 'Name', 'Email', 'Phone', 'Address', 'Orders', 'Total spent', 'Promo']} rows={(list || []).map(c => {
    const p = (c.phone || '').replace(/\D/g, '')
    return [c.id, c.name, c.email, c.phone || '—', c.address || '—', c.orderCount, rs(c.totalSpent),
      <div className="flex gap-2 items-center"><span>{c.marketingOptIn ? 'Yes' : 'No'}</span>
        {p && <a href={`https://wa.me/${p}`} target="_blank" rel="noreferrer" className="alt">WhatsApp</a>}
        <a href={`mailto:${c.email}`} className="alt">Email</a></div>]
  })} />
}
function Promotions() {
  const [logs, loadLogs] = useData('notifications'), [discounts] = useData('discounts')
  const [res, setRes] = useState()
  async function send(e) {
    e.preventDefault()
    const d = await api('promotions/send', Object.fromEntries(new FormData(e.target)))
    setRes(d); toast(`Prepared/sent to ${d.count} customer(s)`); e.target.reset(); loadLogs()
  }
  return <>
    <div className="card mb-4">
      <h2 className="text-xl mb-2">Send promotional campaign (Email & WhatsApp)</h2>
      <form onSubmit={send} className="flex flex-wrap gap-2 mb-3">
        <input name="title" placeholder="Subject / Title" required />
        <select name="couponCode"><option value="">No coupon</option>
          {(discounts || []).filter(d => d.active).map(d => <option key={d.id} value={d.code}>{d.code}</option>)}</select>
        <select name="channel"><option value="BOTH">Email + WhatsApp</option><option value="WHATSAPP">WhatsApp only</option><option value="EMAIL">Email only</option></select>
        <input name="message" className="grow" placeholder="Promotional message for customers" required />
        <button className="btn">Send promotion</button>
      </form>
      {res && <div className="mt-3">
        <p className="mb-2 text-sm text-slate-300">One-click free send links ({res.targets.length} opted-in customer(s)):</p>
        <Table head={['Customer', 'Email', 'WhatsApp', 'Send']} rows={res.targets.map(t => [t.name, t.email, t.phone || '—',
          <div className="flex gap-2">
            <a href={t.mailtoLink} className="alt">Open Email</a>
            {t.waLink && <a href={t.waLink} target="_blank" rel="noreferrer" className="alt">Send WhatsApp</a>}
          </div>])} />
      </div>}
    </div>
    <h2 className="text-2xl mb-2">Notification log (Welcome, Order, Status & Promos)</h2>
    <Table head={['Time', 'Channel', 'Type', 'Recipient', 'Status', 'Message']} rows={(logs || []).map(l => [
      l.date.slice(0, 16).replace('T', ' '), l.channel, l.type, l.recipient, l.status, l.message.slice(0, 80)])} />
  </>
}
function Discounts() {
  const [list, load] = useData('discounts')
  return <><Form fields={[['code', 'Coupon code'], ['type', 'PERCENT or FIXED'], ['value', 'Value', 'number'], ['minTotal', 'Minimum cart (optional)'], ['category', 'Category (optional)']]}
    label="Create discount" onSubmit={b => api('discounts', { ...b, type: b.type.toUpperCase() }).then(load)} />
    <Table head={['Code', 'Offer', 'Applies to', '']} rows={(list || []).map(d => [d.code, d.type === 'PERCENT' ? d.value + '% off' : rs(d.value) + ' off', d.category || 'All products',
      <button className="alt" onClick={() => api('discounts/' + d.id, { active: !d.active }, 'PATCH').then(load)}>{d.active ? 'Turn off' : 'Turn on'}</button>])} /></>
}
function Managers() {
  const [list, load] = useData('managers')
  return <><p className="mb-2">Permissions, separated by commas: POS, PRODUCTS, PURCHASES, ORDERS, DISCOUNTS, REPORTS</p>
    <Form fields={[['name', 'Name'], ['email', 'Email', 'email'], ['password', 'Password', 'password'], ['permissions', 'Permissions']]} label="Add manager" onSubmit={b => api('managers', b).then(load)} />
    <Table head={['Name', 'Email', 'Permissions', '']} rows={(list || []).map(m => [m.name, m.email, m.permissions.join(', '),
      <div className="flex gap-2">
        <button className="alt" onClick={() => { const p = prompt('Permissions (comma-separated):', m.permissions.join(', ')); if (p !== null) api('managers/' + m.id, { permissions: p }, 'PATCH').then(load) }}>Edit perms</button>
        <button className="alt" onClick={() => api('managers/' + m.id, { active: !m.active }, 'PATCH').then(load)}>{m.active ? 'Deactivate' : 'Activate'}</button>
      </div>])} /></>
}
function Dashboard({ owner }) {
  const [r] = useData('report'), [logs] = useData(owner ? 'audit' : null)
  if (!r) return <p>Loading…</p>
  return <><div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
    {[['Completed sales', `${r.sales} (${r.posSales} POS, ${r.onlineSales} Online)`], ['Revenue (All / 30d / 1y)', `${rs(r.revenue)}`], ['Gross profit', rs(r.profit)], ['Products / Orders', `${r.products} / ${r.totalOrders}`]].map(([k, v]) =>
      <div key={k} className="bg-ink border-l-4 border-pitch rounded-md p-4"><p>{k}</p><p className="font-head text-2xl">{v}</p></div>)}</div>
    <div className="grid sm:grid-cols-2 gap-4 mb-4">
      <p className="bg-ink rounded-md p-4"><b>Last 30 days:</b> {r.monthSales} sales, {rs(r.monthRevenue)}</p>
      <p className="bg-ink rounded-md p-4"><b>Last 12 months:</b> {r.yearSales} sales, {rs(r.yearRevenue)}</p>
    </div>
    <p className="bg-ink rounded-md p-4"><b>Low stock:</b> {r.lowStock}</p><h2 className="text-2xl my-3">Revenue, last 7 days</h2>
    <div className="card flex items-end gap-3 h-56">{r.week.map(d => <div key={d.day} className="flex-1 flex flex-col justify-end h-full text-center text-xs">
      <span>{d.total}</span><div className="bg-pitch rounded-t" style={{ height: d.total / Math.max(1, ...r.week.map(x => x.total)) * 75 + '%' }} /><span>{d.day}</span></div>)}</div>
    {owner && logs && <><h2 className="text-2xl my-3">Recent staff activity</h2>
      <Table head={['Time', 'User', 'Action', 'Detail']} rows={logs.map(l => [l.date.slice(0, 16).replace('T', ' '), l.userName, l.action, l.detail])} /></>}</>
}
const Panel = ({ children, onClick }) => <article onClick={onClick} className="bg-ink rounded-2xl p-5">{children}</article>
function KitBuilder({ setCart, go, canShop }) {
  const [products] = useData('products'), [kit, setKit] = useState()
  function build(e) {
    e.preventDefault()
    const { sport, players, budget } = Object.fromEntries(new FormData(e.target))
    let left = +budget
    const picked = []
    for (const p of (products || []).filter(p => p.category === sport).sort((a, b) => a.price - b.price)) {
      const qty = Math.min(p.stock, /shoe|boot|jersey|guard|glove|sock/i.test(p.name) ? +players : 1)
      if (qty && p.price * qty <= left) { picked.push({ ...p, qty }); left -= p.price * qty }
    }
    setKit({ picked, spent: budget - left })
  }
  return <><p className="mb-3">Tell us your sport, squad and budget. We build the kit from what is in stock.</p>
    <form onSubmit={build} className="flex flex-wrap gap-2 mb-4"><select name="sport">{['Football', 'Cricket', 'Badminton', 'Tennis', 'Fitness', 'Shoes'].map(s => <option key={s}>{s}</option>)}</select>
      <input name="players" type="number" min="1" placeholder="Players" required /><input name="budget" type="number" min="1" placeholder="Budget in Rs." required /><button className="btn">Build my kit</button></form>
    {kit && <><Table head={['Item', 'Quantity', 'Cost']} rows={kit.picked.map(p => [p.name, p.qty, rs(p.price * p.qty)])} />
      <p className="my-3 text-xl">Kit total {rs(kit.spent)}</p>
      {kit.picked.length > 0 && (canShop
        ? <button className="btn" onClick={() => { setCart(Object.fromEntries(kit.picked.map(p => [p.id, p.qty]))); go('Cart') }}>Put this kit in my cart</button>
        : <p className="text-slate-400">Log in as a customer to order this kit.</p>)}</>}</>
}
function Gear() {
  const [orders] = useData('orders'), [products] = useData('products'), [weekly, setWeekly] = useState(3)
  const months = { Shoes: 8, Football: 12, Cricket: 18, Badminton: 9, Tennis: 10, Fitness: 36 }
  const owned = (orders || []).filter(o => o.status === 'DELIVERED').flatMap(o => o.items.map(i => ({ ...i, date: o.date })))
  return <><label>Sessions per week <input type="number" min="1" max="14" value={weekly} onChange={e => setWeekly(+e.target.value || 1)} /></label>
    {!owned.length && <p className="mt-3">Your gear appears here after an order is delivered.</p>}
    <div className="grid md:grid-cols-3 gap-4 mt-4">{owned.map(i => {
      const life = (months[products?.find(p => p.id === i.productId)?.category] || 12) * 30 * 3 / weekly
      const left = Math.max(0, Math.round(100 - (Date.now() - new Date(i.date)) / 864e5 / life * 100))
      return <Panel key={i.id}><h2 className="text-2xl">{i.name}</h2><progress className="w-full" max="100" value={left} /><p>About {left}% of its life left (estimate)</p></Panel> })}</div></>
}
function Forecast() {
  const [list] = useData('forecast')
  return <><p className="mb-3">Based on units sold in the last 30 days.</p><Table head={['Product', 'Stock', 'Sold in 30 days', 'Runs out in', 'Suggested reorder']}
    rows={(list || []).map(p => [p.name, p.stock, p.sold, p.days === null ? 'No recent sales' : p.days + ' days', p.reorder])} /></>
}
const About = () => <Panel><h2 className="text-3xl">Athletic Sports Store</h2><p>Order online and pay cash on delivery, or buy at our counter. Track every order from your account.</p></Panel>
function App() {
  const [user, setUserState] = useState(() => { try { const s = JSON.parse(sessionStorage.session); token = s.token; return s.user } catch {} })
  const setUser = u => { try { u ? sessionStorage.session = JSON.stringify({ token, user: u }) : sessionStorage.removeItem('session') } catch {} setUserState(u) }
  const read = () => decodeURIComponent(location.hash.slice(1)) || 'Home'
  const [tab, setPage] = useState(read), setTab = t => { location.hash = t }
  useEffect(() => { const on = () => setPage(read()); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on) }, [])
  const shared = useState({}), [find, setFind] = useState({}), [auth, setAuth] = useState('')
  const can = p => user?.role === 'OWNER' || user?.permissions.includes(p)
  const staff = user && user.role !== 'CUSTOMER', customer = user?.role === 'CUSTOMER'
  const staffTabs = [...[['REPORTS', 'Dashboard'], ['REPORTS', 'Stock forecast'], ['POS', 'Point of sale'], ['PRODUCTS', 'Products'], ['PURCHASES', 'Suppliers'], ['PURCHASES', 'Purchases'], ['ORDERS', 'Orders'], ['ORDERS', 'Customers'], ['DISCOUNTS', 'Discounts'], ['DISCOUNTS', 'Promotions']]
    .filter(([p]) => can(p)).map(([, name]) => name), ...(user?.role === 'OWNER' ? ['Managers'] : [])]
  const tabs = staff ? ['Home', 'Shop', ...staffTabs]
    : customer ? ['Home', 'Shop', 'Kit builder', 'Wishlist', 'Cart', 'My orders', 'My gear', 'Account', 'About']
      : ['Home', 'Shop', 'Kit builder', 'About']
  const enter = path => async b => { const d = await api(path, b); token = d.token; setUser(d.user); setAuth('')
    setTab(d.user.role === 'CUSTOMER' ? 'Home' : (d.user.role === 'OWNER' || d.user.permissions.includes('REPORTS') ? 'Dashboard' : 'Home')) }
  const views = { Shop: <Catalog key={JSON.stringify(find)} shared={shared} find={find} user={user} />, Wishlist: <Catalog shared={shared} saved user={user} />, Cart: <Shop user={user} shared={shared} />,
    Account: <><h2 className="text-2xl mb-2">Profile</h2>
      <Form fields={[['name', 'Full name', 'text', user?.name || ''], ['phone', 'Phone (optional)', 'text', user?.phone || ''], ['address', 'Address (optional)', 'text', user?.address || '']]}
        label="Save profile" onSubmit={b => api('profile', b, 'PATCH').then(d => { setUser(d.user); toast('Profile updated') })} />
      <label className="flex items-center gap-2 mb-6"><input type="checkbox" checked={user?.marketingOptIn !== false}
        onChange={e => api('profile', { name: user.name, phone: user.phone || '', address: user.address || '', marketingOptIn: e.target.checked }, 'PATCH')
          .then(d => { setUser(d.user); toast('Notification preference saved') })} /> Receive promotional offers & updates (Email / WhatsApp)</label>
      <h2 className="text-2xl mb-2">Password</h2>
      <Form fields={[['old', 'Current password', 'password'], ['next', 'New password', 'password']]} label="Change password" onSubmit={b => api('password', b).then(() => toast('Password changed'))} /></>,
    Home: <Home open={x => { setFind(x); setTab('Shop') }} />, 'Kit builder': <KitBuilder setCart={shared[1]} go={setTab} canShop={customer} />,
    About: <About />, 'My gear': <Gear />, 'Stock forecast': <Forecast />, Dashboard: <Dashboard owner={user?.role === 'OWNER'} />, 'Point of sale': <Shop user={user} pos />, Products: <Products />, Suppliers: <Suppliers />, Purchases: <Purchases />,
    Orders: <Orders manage />, Customers: <Customers />, Discounts: <Discounts />, Promotions: <Promotions />, Managers: <Managers />, 'My orders': <Tracking /> }
  const login = [['email', 'Email', 'email'], ['password', 'Password', 'password']]
  const count = Object.values(shared[0]).reduce((x, y) => x + y, 0)
  return <><header className="sticky top-0 z-10 bg-[#0a0c10]/90 backdrop-blur border-b border-slate-800"><div className="max-w-7xl mx-auto p-4 flex flex-wrap gap-4 items-center">
    <a href="#Home" className="text-2xl font-extrabold">ATHLETIC<span className="text-pitch">.</span></a>
    <form className="flex grow gap-2 order-last md:order-none w-full md:w-auto" onSubmit={e => { e.preventDefault(); setFind({ q: e.target.q.value }); setAuth(''); setTab('Shop') }}>
      <input name="q" className="grow" aria-label="Search" placeholder="Search for bats, shoes, rackets" /><button className="alt">Search</button></form>
    {customer && <a href="#Cart" className="btn">Cart ({count})</a>}
    {user ? <span>{user.name} <button className="underline ml-2" onClick={() => { token = ''; setUser(); setTab('Home') }}>Log out</button></span>
      : <span className="flex gap-4"><button onClick={() => setAuth('login')}>Log in</button><button onClick={() => setAuth('register')}>Register</button></span>}
  </div></header>
    <div className={'max-w-7xl mx-auto p-4 ' + (staff ? 'md:flex gap-6' : '')}>
      {tabs.length > 1 && <nav className={'flex gap-2 overflow-x-auto mb-4 ' + (staff ? 'md:flex-col md:w-44 shrink-0' : '')}>
        {tabs.map(t => <button key={t} className={'text-left whitespace-nowrap rounded-md px-3 py-2 ' + (t === tab ? 'bg-pitch text-black font-semibold' : 'text-slate-400 hover:text-white hover:bg-ink')} onClick={() => setTab(t)}>{t}</button>)}</nav>}
      <main className="grow min-w-0">
        {auth && <div className="bg-ink border rounded-lg p-5 mb-4"><h2 className="text-3xl mb-3">{auth === 'login' ? 'Log in' : 'Create your account'}</h2>
          <Form key={auth} fields={auth === 'login' ? login : [['name', 'Full name'], ...login, ['phone', 'Phone (optional)'], ['address', 'Address (optional)']]} label={auth === 'login' ? 'Log in' : 'Register'} onSubmit={enter(auth)} />
          <button className="underline" onClick={() => setAuth('')}>Close</button></div>}
        {!auth && tab !== 'Shop' && tab !== 'Home' && !tab.startsWith('product-') && <h1 className="text-4xl mb-4">{tab}</h1>}
        {!auth && <div key={tab}>{tab.startsWith('product-') ? <Product id={+tab.slice(8)} shared={shared} user={user} /> : views[tab]}</div>}
      </main></div><footer className="border-t border-slate-800 mt-16 p-8 text-center text-slate-500">Athletic Sports Store. Cash on Delivery.</footer><Toast /></>
}
createRoot(document.getElementById('root')).render(<App />)
