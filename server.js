import express from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient(), app = express()
app.use(express.json())
const fail = (msg, code = 400) => { throw Object.assign(new Error(msg), { code, shown: true }) }
const num = (v, min = 1) => Number.isInteger(+v) && +v >= min ? +v : fail('Invalid number')
const text = v => typeof v === 'string' && v.trim() ? v.trim() : fail('All fields are required')
const route = fn => (req, res) => fn(req).then(d => res.json(d)).catch(e =>
  res.status(e.shown ? e.code : 400).json({ error: e.shown ? e.message : 'Request failed (duplicate email/SKU?)' }))
const safe = ({ password, ...u }) => u
const login = u => ({ user: safe(u), token: jwt.sign({ id: u.id }, process.env.JWT_SECRET, { expiresIn: '8h' }) })
async function userOf(req) {
  try {
    const { id } = jwt.verify(req.headers.authorization?.split(' ')[1], process.env.JWT_SECRET)
    const u = await db.user.findUnique({ where: { id } })
    if (u?.active) return u
  } catch {}
  fail('Please log in', 401)
}
const can = (u, p) => u.role === 'OWNER' || (u.role === 'MANAGER' && u.permissions.includes(p))
async function need(req, p) {
  const u = await userOf(req)
  const ok = Array.isArray(p) ? p.some(x => can(u, x)) : can(u, p)
  return ok ? u : fail('No permission', 403)
}
const opt = v => typeof v === 'string' && v.trim() ? v.trim() : null
const audit = (u, action, detail) => db.auditLog.create({ data: { userId: u.id, userName: u.name, action, detail } }).catch(() => {})
const waNum = p => String(p || '').replace(/\D/g, '')
async function notify(u, channel, type, subject, message) {
  const recipient = channel === 'EMAIL' ? u.email : waNum(u.phone)
  if (!recipient) return null
  let status = 'LOGGED'
  try {
    if (channel === 'EMAIL' && process.env.RESEND_API_KEY) {
      const r = await fetch('https://api.resend.com/emails', { method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.EMAIL_FROM || 'Athletic <onboarding@resend.dev>', to: recipient, subject, text: message }) })
      status = r.ok ? 'SENT' : 'FAILED'
    } else if (channel === 'WHATSAPP' && process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID) {
      const r = await fetch(`https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_ID}/messages`, { method: 'POST',
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: recipient, type: 'text', text: { body: message } }) })
      status = r.ok ? 'SENT' : 'FAILED'
    }
  } catch { status = 'FAILED' }
  return db.notificationLog.create({ data: { userId: u.id, channel, type, recipient, subject, message, status } }).catch(() => null)
}
const notifyUser = (u, type, subject, message) => Promise.all([notify(u, 'EMAIL', type, subject, message), notify(u, 'WHATSAPP', type, subject, message)])

app.post('/api/register', route(async ({ body }) => {
  const u = await db.user.create({ data: {
    name: text(body.name), email: text(body.email).toLowerCase(), password: await bcrypt.hash(text(body.password), 10),
    phone: opt(body.phone), address: opt(body.address) } })
  notifyUser(u, 'WELCOME', 'Welcome to Athletic Sports Store!', `Hi ${u.name}, your Athletic account is ready! Shop sports gear with Cash on Delivery.`)
  return login(u)
}))
app.post('/api/login', route(async ({ body }) => {
  const u = await db.user.findUnique({ where: { email: text(body.email).toLowerCase() } })
  return u?.active && await bcrypt.compare(text(body.password), u.password) ? login(u) : fail('Wrong email or password', 401)
}))
app.patch('/api/profile', route(async req => { const u = await userOf(req), b = req.body, data = { name: text(b.name), phone: opt(b.phone), address: opt(b.address) }
  if (b.marketingOptIn !== undefined) data.marketingOptIn = !!b.marketingOptIn
  return { user: safe(await db.user.update({ where: { id: u.id }, data })) } }))

app.get('/api/managers', route(async req => { await need(req, 'OWNER_ONLY')
  return (await db.user.findMany({ where: { role: 'MANAGER' } })).map(safe) }))
app.post('/api/managers', route(async req => { const u = await need(req, 'OWNER_ONLY'), b = req.body
  const m = await db.user.create({ data: { name: text(b.name), email: text(b.email).toLowerCase(), role: 'MANAGER',
    password: await bcrypt.hash(text(b.password), 10), permissions: text(b.permissions).toUpperCase().split(',').map(s => s.trim()).filter(Boolean) } })
  await audit(u, 'CREATE_MANAGER', `${m.name} (${m.permissions.join(', ')})`)
  return safe(m) }))
app.patch('/api/managers/:id', route(async req => { const u = await need(req, 'OWNER_ONLY'), b = req.body, data = {}
  if (b.active !== undefined) data.active = !!b.active
  if (b.permissions !== undefined) data.permissions = text(b.permissions).toUpperCase().split(',').map(s => s.trim()).filter(Boolean)
  const m = await db.user.update({ where: { id: +req.params.id, role: 'MANAGER' }, data })
  await audit(u, 'UPDATE_MANAGER', `${m.name}: active=${m.active}, perms=${m.permissions.join(',')}`)
  return safe(m) }))

const imgUrl = v => typeof v === 'string' && (v.startsWith('https://') || v.startsWith('/photos/')) ? v.trim() : null
app.get('/api/products', route(async () => (await db.product.findMany({ where: { active: true }, orderBy: { name: 'asc' } }))
  .map(({ cost, ...p }) => p)))
app.post('/api/products', route(async req => { const u = await need(req, 'PRODUCTS'), b = req.body
  const p = await db.product.create({ data: { name: text(b.name), sku: text(b.sku), category: text(b.category), brand: text(b.brand),
    description: opt(b.description), image: imgUrl(b.image), price: num(b.price), cost: b.cost !== undefined && b.cost !== '' ? num(b.cost, 0) : 0,
    stock: num(b.stock, 0), minStock: b.minStock !== undefined && b.minStock !== '' ? num(b.minStock, 0) : 5 } })
  await audit(u, 'CREATE_PRODUCT', `${p.name} (${p.sku})`)
  return p }))
app.delete('/api/products/:id', route(async req => { const u = await need(req, 'PRODUCTS')
  const p = await db.product.update({ where: { id: +req.params.id }, data: { active: false } })
  await audit(u, 'REMOVE_PRODUCT', `${p.name} (${p.sku})`)
  return p }))

app.get('/api/suppliers', route(async req => { await need(req, 'PURCHASES')
  return db.supplier.findMany({ include: { purchases: { orderBy: { id: 'desc' } } }, orderBy: { name: 'asc' } }) }))
app.post('/api/suppliers', route(async req => { const u = await need(req, 'PURCHASES'), b = req.body
  const s = await db.supplier.create({ data: { name: text(b.name), phone: opt(b.phone), email: opt(b.email), address: opt(b.address) } })
  await audit(u, 'CREATE_SUPPLIER', s.name)
  return s }))
app.patch('/api/suppliers/:id', route(async req => { const u = await need(req, 'PURCHASES'), b = req.body, data = {}
  if (b.name !== undefined) data.name = text(b.name)
  if (b.phone !== undefined) data.phone = opt(b.phone)
  if (b.email !== undefined) data.email = opt(b.email)
  if (b.address !== undefined) data.address = opt(b.address)
  if (b.active !== undefined) data.active = !!b.active
  const s = await db.supplier.update({ where: { id: +req.params.id }, data })
  await audit(u, 'UPDATE_SUPPLIER', s.name)
  return s }))

app.post('/api/purchases', route(async req => { const u = await need(req, 'PURCHASES'), b = req.body
  const sup = b.supplierId ? await db.supplier.findUnique({ where: { id: num(b.supplierId) } }) : null
  const supplierName = sup ? sup.name : text(b.supplier)
  const raw = Array.isArray(b.items) && b.items.length ? b.items : [{ productId: b.productId, qty: b.qty, cost: b.cost }]
  const items = raw.map(i => ({ supplier: supplierName, supplierId: sup?.id || null, productId: num(i.productId), qty: num(i.qty), cost: num(i.cost) }))
  const saved = await db.$transaction(async tx => {
    const out = []
    for (const data of items) {
      out.push(await tx.purchase.create({ data }))
      await tx.product.update({ where: { id: data.productId }, data: { stock: { increment: data.qty }, cost: data.cost } })
    }
    return out
  })
  await audit(u, 'RECORD_PURCHASE', `${supplierName}: ${items.length} line(s), total Rs. ${items.reduce((s, i) => s + i.qty * i.cost, 0)}`)
  return { items: saved, total: items.reduce((s, i) => s + i.qty * i.cost, 0) } }))
app.get('/api/purchases', route(async req => { await need(req, 'PURCHASES')
  return db.purchase.findMany({ orderBy: { id: 'desc' } }) }))

app.post('/api/orders', route(async req => {
  const u = await userOf(req), { items, address, payment, pos, coupon } = req.body
  if (pos ? !can(u, 'POS') : u.role !== 'CUSTOMER') fail('No permission', 403)
  if (!Array.isArray(items) || !items.length) fail('Cart is empty')
  return db.$transaction(async tx => {
    const lines = [], cats = []
    for (const i of items) {
      const where = { id: num(i.id), active: true }, qty = num(i.qty)
      const r = await tx.product.updateMany({ where: { ...where, stock: { gte: qty } }, data: { stock: { decrement: qty } } })
      if (!r.count) fail('Not enough stock')
      const p = await tx.product.findUnique({ where: { id: where.id } })
      cats.push(p.category.toLowerCase())
      lines.push({ productId: p.id, name: p.name, qty, price: p.price, cost: p.cost })
    }
    const sum = list => list.reduce((s, l) => s + l.price * l.qty, 0)
    let discount = 0
    const code = String(coupon || '').trim().toUpperCase()
    if (code) {
      const d = await tx.discount.findUnique({ where: { code } })
      if (!d?.active) fail('Coupon code is not valid')
      if (sum(lines) < d.minTotal) fail(`This coupon needs a cart of Rs. ${d.minTotal}`)
      const base = sum(lines.filter((l, i) => !d.category || cats[i] === d.category.toLowerCase()))
      if (!base) fail('Coupon does not apply to these products')
      discount = Math.min(base, d.type === 'PERCENT' ? Math.round(base * d.value / 100) : d.value)
    }
    const order = await tx.order.create({ include: { items: true }, data: { userId: u.id, type: pos ? 'POS' : 'ONLINE',
      status: pos ? 'COMPLETED' : 'PENDING', payment: pos && payment === 'CARD' ? 'CARD' : 'CASH',
      address: pos ? null : text(address), discount, total: sum(lines) - discount, items: { create: lines } } })
    if (!pos) notifyUser(u, 'ORDER', `Order #${order.id} Confirmed`,
      `Hi ${u.name}, your order #${order.id} (${lines.map(l => `${l.name} x${l.qty}`).join(', ')}) for Rs. ${order.total} is placed (Cash on Delivery).`)
    return order
  })
}))
app.get('/api/orders', route(async req => { const u = await userOf(req)
  const where = can(u, 'ORDERS') || can(u, 'POS') ? {} : { userId: u.id }
  const list = await db.order.findMany({ where, include: { items: true, user: true }, orderBy: { id: 'desc' } })
  return list.map(o => ({ ...o, user: safe(o.user), items: o.items.map(({ cost, ...i }) => i) })) }))
app.get('/api/customers', route(async req => { await need(req, ['ORDERS', 'POS', 'REPORTS'])
  const list = await db.user.findMany({ where: { role: 'CUSTOMER' }, include: { orders: { include: { items: true }, orderBy: { id: 'desc' } } }, orderBy: { id: 'desc' } })
  return list.map(c => ({ ...safe(c), orderCount: c.orders.length,
    totalSpent: c.orders.filter(o => o.status !== 'CANCELLED').reduce((s, o) => s + o.total, 0) })) }))
app.patch('/api/orders/:id', route(async req => { const u = await userOf(req), id = +req.params.id, { status } = req.body
  const staff = can(u, 'ORDERS')
  if (!staff && status !== 'CANCELLED') fail('No permission', 403)
  const from = { PROCESSING: ['PENDING'], DELIVERED: ['PROCESSING'], CANCELLED: ['PENDING', 'PROCESSING'] }[status] || fail('Bad status')
  return db.$transaction(async tx => {
    const r = await tx.order.updateMany({ where: { id, type: 'ONLINE', status: { in: from }, ...(staff ? {} : { userId: u.id }) }, data: { status } })
    if (!r.count) fail('That status change is not allowed')
    if (status === 'CANCELLED')
      for (const i of await tx.orderItem.findMany({ where: { orderId: id } }))
        await tx.product.update({ where: { id: i.productId }, data: { stock: { increment: i.qty } } })
    const ord = await tx.order.findUnique({ where: { id }, include: { user: true } })
    if (ord?.user) notifyUser(ord.user, 'STATUS', `Order #${id} ${status}`,
      `Hi ${ord.user.name}, your Athletic order #${id} is now ${status}.`)
    return { ok: true }
  }) }))
app.get('/api/report', route(async req => { await need(req, 'REPORTS')
  const all = await db.order.findMany({ include: { items: true } })
  const orders = all.filter(o => o.status === 'COMPLETED' || o.status === 'DELIVERED')
  const products = await db.product.findMany({ where: { active: true } })
  const now = Date.now(), sum = list => list.reduce((s, o) => s + o.total, 0)
  const monthOrders = orders.filter(o => now - o.date <= 30 * 864e5), yearOrders = orders.filter(o => now - o.date <= 365 * 864e5)
  return { sales: orders.length, totalOrders: all.length, posSales: orders.filter(o => o.type === 'POS').length, onlineSales: orders.filter(o => o.type === 'ONLINE').length,
    revenue: sum(orders), monthRevenue: sum(monthOrders), monthSales: monthOrders.length, yearRevenue: sum(yearOrders), yearSales: yearOrders.length,
    profit: orders.flatMap(o => o.items).reduce((s, i) => s + (i.price - i.cost) * i.qty, 0) - orders.reduce((s, o) => s + o.discount, 0),
    products: products.length,
    week: [6, 5, 4, 3, 2, 1, 0].map(n => { const day = new Date(now - n * 864e5).toDateString()
      return { day: day.slice(0, 3), total: sum(orders.filter(o => o.date.toDateString() === day)) } }),
    lowStock: products.filter(p => p.stock <= p.minStock).map(p => `${p.name} (${p.stock})`).join(', ') || 'None' } }))
app.get('/api/audit', route(async req => { await need(req, 'OWNER_ONLY')
  return db.auditLog.findMany({ orderBy: { id: 'desc' }, take: 50 }) }))
app.get('/api/forecast', route(async req => { await need(req, 'REPORTS')
  const items = await db.orderItem.findMany({ where: { order: { status: { not: 'CANCELLED' }, date: { gte: new Date(Date.now() - 30 * 864e5) } } } })
  return (await db.product.findMany({ where: { active: true } })).map(p => {
    const sold = items.filter(i => i.productId === p.id).reduce((s, i) => s + i.qty, 0)
    return { name: p.name, stock: p.stock, sold, days: sold ? Math.floor(p.stock * 30 / sold) : null, reorder: Math.max(0, sold + p.minStock - p.stock) }
  }).sort((a, b) => (a.days ?? 1e9) - (b.days ?? 1e9)) }))
app.patch('/api/products/:id', route(async req => { const u = await need(req, 'PRODUCTS'), b = req.body, data = {}
  if (b.name !== undefined && b.name !== '') data.name = text(b.name)
  if (b.category !== undefined && b.category !== '') data.category = text(b.category)
  if (b.brand !== undefined && b.brand !== '') data.brand = text(b.brand)
  if (b.description !== undefined) data.description = opt(b.description)
  if (b.price !== undefined && b.price !== '') data.price = num(b.price)
  if (b.stock !== undefined && b.stock !== '') data.stock = num(b.stock, 0)
  if (b.cost !== undefined && b.cost !== '') data.cost = num(b.cost, 0)
  if (b.image !== undefined) data.image = imgUrl(b.image)
  const p = await db.product.update({ where: { id: +req.params.id }, data })
  await audit(u, 'UPDATE_PRODUCT', `${p.name} (price=${p.price}, stock=${p.stock})`)
  return p }))
app.get('/api/reviews/:id', route(async req => db.review.findMany({ where: { productId: +req.params.id }, orderBy: { id: 'desc' } })))
app.post('/api/reviews', route(async req => { const u = await userOf(req), productId = num(req.body.productId), rating = num(req.body.rating)
  if (rating > 5) fail('Rating must be 1 to 5')
  const bought = await db.orderItem.findFirst({ where: { productId, order: { userId: u.id, status: 'DELIVERED' } } })
  if (!bought) fail('You can review a product after it is delivered to you')
  const data = { rating, text: text(req.body.text), name: u.name }
  return db.review.upsert({ where: { productId_userId: { productId, userId: u.id } }, update: data, create: { ...data, productId, userId: u.id } }) }))
app.post('/api/password', route(async req => { const u = await userOf(req)
  if (!await bcrypt.compare(text(req.body.old), u.password)) fail('Current password is wrong')
  if (text(req.body.next).length < 8) fail('Use at least 8 characters')
  await db.user.update({ where: { id: u.id }, data: { password: await bcrypt.hash(text(req.body.next), 10) } })
  return { ok: true } }))
app.get('/api/discounts', route(async req => { await need(req, 'DISCOUNTS'); return db.discount.findMany() }))
app.post('/api/discounts', route(async req => { await need(req, 'DISCOUNTS'); const b = req.body
  const type = b.type === 'FIXED' ? 'FIXED' : 'PERCENT', value = num(b.value)
  if (type === 'PERCENT' && value > 100) fail('Percent cannot exceed 100')
  return db.discount.create({ data: { code: text(b.code).toUpperCase(), type, value, minTotal: num(b.minTotal || 0, 0), category: b.category?.trim() || null } }) }))
app.patch('/api/discounts/:id', route(async req => { await need(req, 'DISCOUNTS')
  return db.discount.update({ where: { id: +req.params.id }, data: { active: !!req.body.active } }) }))
app.get('/api/notifications', route(async req => { await need(req, ['DISCOUNTS', 'ORDERS', 'REPORTS'])
  return db.notificationLog.findMany({ orderBy: { id: 'desc' }, take: 100 }) }))
app.post('/api/promotions/send', route(async req => { const u = await need(req, 'DISCOUNTS'), b = req.body
  const title = text(b.title), bodyText = text(b.message), coupon = opt(b.couponCode)?.toUpperCase(), channel = (b.channel || 'BOTH').toUpperCase()
  const customers = await db.user.findMany({ where: { role: 'CUSTOMER', active: true, marketingOptIn: true } })
  const full = coupon ? `${bodyText}\n\nUse coupon code: ${coupon} at Athletic!` : bodyText
  const targets = []
  for (const c of customers) {
    const msg = `Hi ${c.name}, ${full}`
    if (channel === 'EMAIL' || channel === 'BOTH') await notify(c, 'EMAIL', 'PROMO', title, msg)
    if ((channel === 'WHATSAPP' || channel === 'BOTH') && waNum(c.phone)) await notify(c, 'WHATSAPP', 'PROMO', title, msg)
    targets.push({ id: c.id, name: c.name, email: c.email, phone: c.phone,
      waLink: waNum(c.phone) ? `https://wa.me/${waNum(c.phone)}?text=${encodeURIComponent(msg)}` : null,
      mailtoLink: `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(msg)}` })
  }
  await audit(u, 'SEND_PROMO', `${title} (${channel}) to ${customers.length} customer(s)`)
  return { count: customers.length, targets } }))
app.use(express.static('dist'))
app.listen(process.env.PORT || 4000, () => console.log('API on http://localhost:4000'))
