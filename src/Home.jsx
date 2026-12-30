import { useData, rs } from './App.jsx'
import { Photo } from './Store.jsx'

export default function Home({ open }) {
  const [products] = useData('products')
  if (!products) return <p>Loading…</p>
  const cats = [...new Set(products.map(p => p.category))]
  const hero = products.find(p => p.name === 'Cricket Bat') || products[0]
  return <>
    <section className="relative h-[28rem] rounded-2xl overflow-hidden mb-10 bg-gradient-to-br from-emerald-900 to-slate-900">
      {hero && <img src={`/photos/${hero.sku}.jpg`} alt="" className="absolute inset-0 w-full h-full object-cover" onError={e => e.target.remove()} />}
      <div className="absolute inset-0 bg-gradient-to-r from-black via-black/70 to-transparent" />
      <div className="relative h-full flex flex-col justify-end p-8 md:p-14 max-w-2xl">
        <h1 className="text-5xl md:text-7xl leading-none">Own the next match</h1>
        <p className="my-5 text-lg text-slate-300">Cricket, football, racket sports and fitness gear, delivered with Cash on Delivery.</p>
        <div><button className="btn" onClick={() => open({})}>Shop all products</button></div></div></section>
    <h2 className="text-3xl mb-4">Shop by sport</h2>
    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-10">{cats.map(c => <button key={c} onClick={() => open({ category: c })} className="group relative rounded-xl overflow-hidden text-left">
      <div className="transition group-hover:scale-105"><Photo p={products.find(p => p.category === c)} /></div>
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black p-4 text-2xl font-extrabold">{c}</span></button>)}</div>
    <h2 className="text-3xl mb-4">New arrivals</h2>
    <div className="flex gap-4 overflow-x-auto snap-x pb-3 mb-10">{[...products].sort((a, b) => b.id - a.id).slice(0, 10).map(p =>
      <a key={p.id} href={'#product-' + p.id} className="card shrink-0 w-60 snap-start"><Photo p={p} /><p className="mt-3 font-semibold">{p.name}</p><p className="text-pitch">{rs(p.price)}</p></a>)}</div>
    <div className="grid md:grid-cols-4 gap-4">{[['Cash on Delivery', 'Pay when your order arrives.'], ['Order tracking', 'Follow it from placed to delivered.'],
      ['Kit builder', 'A squad kit that fits your budget.'], ['Gear life tracker', 'An estimate of when to replace gear.']].map(([t, d]) =>
      <div key={t} className="border-t-2 border-pitch pt-3"><p className="font-semibold">{t}</p><p className="text-slate-400 text-sm">{d}</p></div>)}</div></>
}
