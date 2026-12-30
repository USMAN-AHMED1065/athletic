// Downloads openly licensed photos found through Openverse. Check each one before presenting.
import { PrismaClient } from '@prisma/client'
import { writeFile, appendFile, mkdir, access } from 'node:fs/promises'
const db = new PrismaClient(), headers = { 'User-Agent': 'AthleticStudentProject/1.0' }
const words = { Football: 'soccer ball', 'Training Football': 'football ball grass', 'Team Jersey': 'football shirt', 'Football Socks': 'soccer socks',
  'Leather Ball': 'cricket ball', 'Batting Pads': 'cricket pads', Helmet: 'cricket helmet', 'Wicket Set': 'cricket stumps', 'Racket Grip': 'racket handle',
  'Dumbbell Pair': 'dumbbells', 'Gym Gloves': 'weightlifting gloves', 'Court Shoes': 'tennis shoes', 'Football Boots': 'soccer cleats' }
const wait = ms => new Promise(r => setTimeout(r, ms))
async function openverse(term) {
  const q = new URLSearchParams({ q: term, page_size: '6', license_type: 'commercial' })
  const res = await fetch('https://api.openverse.org/v1/images/?' + q, { headers })
  if (!res.ok) return { error: 'search returned ' + res.status, items: [] }
  const data = await res.json()
  return { items: (data.results || []).map(r => ({
    url: r.thumbnail || r.url, creator: r.creator || 'Openverse', license: r.license || 'CC', source: r.foreign_landing_url || r.url })) }
}
async function wikimedia(term) {
  const q = new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: `filetype:bitmap ${term}`,
    gsrnamespace: '6', gsrlimit: '6', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '800', format: 'json', origin: '*' })
  const res = await fetch('https://commons.wikimedia.org/w/api.php?' + q, { headers })
  if (!res.ok) return { error: 'wikimedia returned ' + res.status, items: [] }
  const pages = Object.values((await res.json()).query?.pages || {})
  return { items: pages.flatMap(p => {
    const info = p.imageinfo?.[0], meta = info?.extmetadata || {}
    return info ? [{ url: info.thumburl || info.url, creator: (meta.Artist?.value || 'Wikimedia').replace(/<[^>]+>/g, '').trim(),
      license: meta.LicenseShortName?.value || 'CC', source: info.descriptionurl || info.url }] : []
  }) }
}
await mkdir('public/photos', { recursive: true })
for (const p of await db.product.findMany()) {
  const file = `public/photos/${p.sku}.jpg`
  if (await access(file).then(() => true, () => false)) continue
  let why = 'no search result'
  try {
    const term = words[p.name] || p.name
    let { items, error } = await openverse(term)
    if (!items.length) ({ items, error } = await wikimedia(term))
    if (!items.length && error) throw new Error(error)
    for (const r of items) {
      const img = await fetch(r.url, { headers }).catch(() => null)
      if (!img?.ok || !img.headers.get('content-type')?.startsWith('image')) { why = 'download blocked'; continue }
      await writeFile(file, Buffer.from(await img.arrayBuffer()))
      await appendFile('public/photos/credits.txt', `${p.name}: ${r.creator}, ${r.license}, ${r.source}\n`)
      why = ''
      break
    }
  } catch (e) { why = e.message }
  console.log(why ? `No photo for ${p.name} (${why})` : `Saved ${p.name}`)
  await wait(2000)
}
await db.$disconnect()
