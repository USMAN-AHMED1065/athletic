import { useState } from 'react'
import { api, useData, rs, toast, Form } from './App.jsx'

const read = () => { try { return JSON.parse(localStorage.wish || '[]') } catch { return [] } }
function useWish() {
  const [wish, set] = useState(read)
  return [wish, id => { const next = wish.includes(id) ? wish.filter(x => x !== id) : [...wish, id]
    try { localStorage.wish = JSON.stringify(next) } catch {} set(next) }]
}
export function Photo({ p, tall }) {
  const [bad, setBad] = useState(false)
  const box = 'w-full rounded ' + (tall ? 'h-96' : 'h-44')
  return bad ? <div className={box + ' bg-slate-800 grid place-items-center text-center p-3 font-extrabold text-2xl text-slate-500'}>{p.name}</div>
    : <img className={box + ' object-cover'} src={p.image || `/photos/${p.sku}.jpg`} alt={p.name} onError={() => setBad(true)} />
}
const add = ([cart, setCart], p, n = 1) => { setCart({ ...cart, [p.id]: Math.min(p.stock, (cart[p.id] || 0) + n) }); toast(p.name + ' added to cart') }
function Card({ p, shared, wish, flip, canShop, isStaff }) {
  return <article className="group bg-ink rounded-xl overflow-hidden border border-slate-800 hover:border-pitch transition flex flex-col">
    <a href={'#product-' + p.id} className="relative block overflow-hidden"><div className="transition duration-300 group-hover:scale-105"><Photo p={p} /></div>
      {p.stock <= p.minStock && <span className="absolute top-2 left-2 bg-red-600 text-xs font-semibold rounded px-2 py-1">{p.stock ? 'Only ' + p.stock + ' left' : 'Sold out'}</span>}</a>
    <div className="p-4 flex flex-col gap-2 grow"><p className="text-xs text-slate-400">{p.category}</p><a href={'#product-' + p.id} className="font-semibold text-lg">{p.name}</a>
      <p className="text-2xl font-extrabold mt-auto">{rs(p.price)}</p>
      {canShop && <div className="flex gap-2"><button className="btn grow" disabled={!p.stock} onClick={() => add(shared, p)}>Add to cart</button>
        <button className="alt" onClick={() => flip(p.id)}>{wish.includes(p.id) ? 'Saved' : 'Save'}</button></div>}
      {!canShop && !isStaff && <button className="alt" onClick={() => toast('Log in or register to buy')}>Log in to buy</button>}</div></article>
}
export function Catalog({ shared, saved, find = {}, user }) {
  const [products] = useData('products'), [wish, flip] = useWish()
  const canShop = user?.role === 'CUSTOMER', isStaff = !!(user && user.role !== 'CUSTOMER')
  const [f, setF] = useState({ q: '', category: '', brand: '', max: '', stock: false, sort: 'name', ...find }), [page, setPage] = useState(1)
  if (!products) return <p>Loading products…</p>
  const change = k => e => { setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }); setPage(1) }
  const list = products.filter(p => (!saved || wish.includes(p.id)) && (p.name + p.brand).toLowerCase().includes(f.q.toLowerCase())
    && (!f.category || p.category === f.category) && (!f.brand || p.brand === f.brand) && (!f.max || p.price <= f.max) && (!f.stock || p.stock > 0))
    .sort((a, b) => f.sort === 'low' ? a.price - b.price : f.sort === 'high' ? b.price - a.price : f.sort === 'new' ? b.id - a.id : a.name.localeCompare(b.name))
  const pick = (k, label) => <select value={f[k]} onChange={change(k)}><option value="">{label}</option>{[...new Set(products.map(p => p[k]))].map(v => <option key={v}>{v}</option>)}</select>
  return <><div className="card flex flex-wrap gap-3 items-center mb-4">
    <input placeholder="Search products" value={f.q} onChange={change('q')} />{pick('category', 'All categories')}{pick('brand', 'All brands')}
    <input type="number" placeholder="Maximum price" value={f.max} onChange={change('max')} />
    <select value={f.sort} onChange={change('sort')}><option value="name">Name A to Z</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="new">Newest</option></select>
    <label><input type="checkbox" checked={f.stock} onChange={change('stock')} /> In stock only</label></div>
    <p className="mb-3 text-slate-400">{list.length} products</p>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{list.slice(0, page * 12).map(p => <Card key={p.id} {...{ p, shared, wish, flip, canShop, isStaff }} />)}</div>
    {list.length > page * 12 && <button className="alt mt-4" onClick={() => setPage(page + 1)}>Show more</button>}</>
}
export function Product({ id, shared, user }) {
  const [products] = useData('products'), [reviews, load] = useData('reviews/' + id), [wish, flip] = useWish(), [n, setN] = useState(1)
  const canShop = user?.role === 'CUSTOMER', isStaff = !!(user && user.role !== 'CUSTOMER')
  const p = products?.find(x => x.id === id)
  if (!p) return <p>Loading…</p>
  const avg = reviews?.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : null
  return <><a href="#Shop" className="underline">Back to shop</a>
    <div className="grid md:grid-cols-2 gap-6 my-4"><Photo p={p} tall /><div>
      <h1 className="text-4xl">{p.name}</h1><p className="text-slate-400">{p.brand}, code {p.sku}</p>
      {p.description && <p className="mt-2 text-slate-300">{p.description}</p>}
      <p>{avg ? `Rated ${avg} out of 5 (${reviews.length} reviews)` : 'No reviews yet'}</p>
      <p className="text-3xl my-4">{rs(p.price)}</p><p className="mb-4">{p.stock} available. Cash on Delivery. You can cancel from the shop before delivery.</p>
      {canShop && <div className="flex gap-2"><input type="number" min="1" max={p.stock} value={n} onChange={e => setN(Math.max(1, +e.target.value))} />
        <button className="btn" disabled={!p.stock} onClick={() => add(shared, p, n)}>Add to cart</button>
        <button className="alt" onClick={() => flip(p.id)}>{wish.includes(p.id) ? 'Saved' : 'Save for later'}</button></div>}
      {!canShop && !isStaff && <button className="alt" onClick={() => toast('Log in or register to buy')}>Log in to buy</button>}</div></div>
    <h2 className="text-2xl mb-2">Customer reviews</h2>
    {user?.role === 'CUSTOMER' && <Form fields={[['rating', 'Rating 1 to 5', 'number'], ['text', 'Your review']]} label="Post review" onSubmit={b => api('reviews', { ...b, productId: id }).then(load)} />}
    {reviews?.map(r => <p key={r.id} className="card mb-2"><b>{r.name}, {r.rating}/5</b><br />{r.text}</p>)}
    <h2 className="text-2xl my-3">Related products</h2>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{products.filter(x => x.category === p.category && x.id !== id).slice(0, 4).map(x => <Card key={x.id} p={x} {...{ shared, wish, flip, canShop, isStaff }} />)}</div></>
}
export function Tracking() {
  const [orders, load] = useData('orders')
  const steps = ['PENDING', 'PROCESSING', 'DELIVERED']
  return <>{orders && !orders.length && <p>No orders yet.</p>}{orders?.map(o => <div key={o.id} className="card mb-3">
    <b>Order #{o.id}, {rs(o.total)}</b><p className="text-slate-400">{o.items.map(i => i.name + ' × ' + i.qty).join(', ')}</p>
    {o.status === 'CANCELLED' ? <p className="text-red-400">Cancelled</p> : <><div className="grid grid-cols-3 gap-2 mt-3">{steps.map((s, i) =>
      <div key={s} className={'border-t-4 pt-1 ' + (i <= steps.indexOf(o.status) ? 'border-pitch' : 'border-slate-700 text-slate-500')}>{['Placed', 'Packing', 'Delivered'][i]}</div>)}</div>
      {o.type === 'ONLINE' && (o.status === 'PENDING' || o.status === 'PROCESSING') && <button className="alt mt-3"
        onClick={() => api('orders/' + o.id, { status: 'CANCELLED' }, 'PATCH').then(load).catch(() => {})}>Cancel order</button>}</>}</div>)}</>
}
