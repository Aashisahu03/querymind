/**
 * prisma/seed.ts
 * Run: npm run db:seed
 * Seeds the database with sample ecommerce data for testing.
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Seeding database...')

  // Users
  const users = await Promise.all([
    prisma.user.create({ data: { email: 'alice@example.com', name: 'Alice Kumar', country: 'India' } }),
    prisma.user.create({ data: { email: 'bob@example.com', name: 'Bob Chen', country: 'Singapore' } }),
    prisma.user.create({ data: { email: 'carol@example.com', name: 'Carol Smith', country: 'USA' } }),
    prisma.user.create({ data: { email: 'david@example.com', name: 'David Nair', country: 'India' } }),
    prisma.user.create({ data: { email: 'eva@example.com', name: 'Eva Müller', country: 'Germany' } }),
  ])

  // Products
  const products = await Promise.all([
    prisma.product.create({ data: { name: 'Wireless Headphones', price: 2999.00, category: 'Electronics', stock: 50 } }),
    prisma.product.create({ data: { name: 'Mechanical Keyboard', price: 4499.00, category: 'Electronics', stock: 30 } }),
    prisma.product.create({ data: { name: 'Cotton T-Shirt', price: 499.00, category: 'Clothing', stock: 200 } }),
    prisma.product.create({ data: { name: 'Running Shoes', price: 3499.00, category: 'Sports', stock: 75 } }),
    prisma.product.create({ data: { name: 'Yoga Mat', price: 899.00, category: 'Sports', stock: 100 } }),
  ])

  // Orders + order items
  const orderData = [
    { userId: users[0].id, total: 7498.00, status: 'completed', items: [{ pid: products[0].id, qty: 1, price: 2999 }, { pid: products[1].id, qty: 1, price: 4499 }] },
    { userId: users[0].id, total: 998.00, status: 'completed', items: [{ pid: products[2].id, qty: 2, price: 499 }] },
    { userId: users[1].id, total: 3499.00, status: 'shipped', items: [{ pid: products[3].id, qty: 1, price: 3499 }] },
    { userId: users[2].id, total: 2999.00, status: 'pending', items: [{ pid: products[0].id, qty: 1, price: 2999 }] },
    { userId: users[3].id, total: 4398.00, status: 'completed', items: [{ pid: products[3].id, qty: 1, price: 3499 }, { pid: products[4].id, qty: 1, price: 899 }] },
    { userId: users[3].id, total: 899.00, status: 'completed', items: [{ pid: products[4].id, qty: 1, price: 899 }] },
  ]

  for (const od of orderData) {
    const order = await prisma.order.create({
      data: { userId: od.userId, totalAmount: od.total, status: od.status }
    })
    for (const item of od.items) {
      await prisma.orderItem.create({
        data: { orderId: order.id, productId: item.pid, quantity: item.qty, unitPrice: item.price }
      })
    }
  }

  console.log('✅ Seeded:', users.length, 'users,', products.length, 'products, 6 orders')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
