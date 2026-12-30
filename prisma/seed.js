import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
const db = new PrismaClient()
await db.user.upsert({ where: { email: 'owner@shop.com' }, update: {},
  create: { name: 'Owner', email: 'owner@shop.com', role: 'OWNER', password: await bcrypt.hash('owner123', 10) } })
const catalog = {
  Football: 'Football:2500,Training Football:1800,Goalkeeper Gloves:2200,Shin Guards:900,Team Jersey:1500,Football Socks:400',
  Cricket: 'Cricket Bat:6500,Leather Ball:1200,Batting Gloves:2500,Batting Pads:4000,Helmet:5500,Wicket Set:3000',
  Badminton: 'Badminton Racket:3500,Shuttlecocks:900,Badminton Net:1600,Racket Grip:250',
  Tennis: 'Tennis Racket:9000,Tennis Balls:1100,Wrist Bands:350,Tennis Bag:4500',
  Fitness: 'Yoga Mat:1800,Dumbbell Pair:5000,Skipping Rope:500,Resistance Bands:1200,Water Bottle:600,Gym Gloves:900',
  Shoes: 'Running Shoes:8000,Football Boots:7500,Cricket Shoes:7000,Court Shoes:6800' }
const old = { Football: 'FB01', 'Cricket Bat': 'CB01', 'Running Shoes': 'SH01' }
for (const [category, list] of Object.entries(catalog))
  for (const [name, price] of list.split(',').map(x => x.split(':'))) {
    const sku = old[name] || name.toUpperCase().replaceAll(' ', '-')
    await db.product.upsert({ where: { sku }, update: {}, create: { name, sku, category, brand: 'Athletic', price: +price, cost: Math.round(price * 0.7), stock: 25 } })
  }
await db.$disconnect()
