import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { verifyToken } from '@/lib/auth'

export async function GET(request: NextRequest) {
  try {
    const token = request.headers.get('authorization')?.replace('Bearer ', '')
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '10')
    const offset = (page - 1) * limit

    let whereClause = decoded.role === 'admin' ? '' : 'WHERE o.user_id = ?'
    let params: any[] = decoded.role === 'admin' ? [] : [decoded.userId]

    const ordersQuery = `
      SELECT o.*, u.first_name, u.last_name, u.email,
             COUNT(oi.id) as item_count
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      LEFT JOIN order_items oi ON o.id = oi.order_id
      ${whereClause}
      GROUP BY o.id
      ORDER BY o.created_at DESC
      LIMIT ? OFFSET ?
    `
    params.push(limit, offset)

    const orders = await query(ordersQuery, params)

    const countQuery = `
      SELECT COUNT(*) as total FROM orders o ${whereClause}
    `
    const countParams = decoded.role === 'admin' ? [] : [decoded.userId]
    const countResult = await query(countQuery, countParams)
    const total = (countResult as any[])[0]?.total || 0

    return NextResponse.json({
      orders,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    })

  } catch (error) {
    console.error('Orders fetch error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('authorization')?.replace('Bearer ', '')
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    const body = await request.json()
    const { items, shippingAddress, billingAddress, notes } = body

    if (!items || items.length === 0) {
      return NextResponse.json(
        { error: 'No items in order' },
        { status: 400 }
      )
    }

    const orderNumber = `ORD-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`
    
    const totalAmount = items.reduce((sum: number, item: any) => sum + (item.quantity * item.unitPrice), 0)

    const result = await query(
      `INSERT INTO orders (user_id, order_number, total_amount, shipping_address, billing_address, notes) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [decoded.userId, orderNumber, totalAmount, shippingAddress, billingAddress || shippingAddress, notes]
    )

    const orderId = result.insertId

    for (const item of items) {
      await query(
        `INSERT INTO order_items (order_id, product_id, quantity, unit_price, total_price) 
         VALUES (?, ?, ?, ?, ?)`,
        [orderId, item.productId, item.quantity, item.unitPrice, item.quantity * item.unitPrice]
      )

      await query(
        'UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?',
        [item.quantity, item.productId]
      )
    }

    return NextResponse.json({
      message: 'Order created successfully',
      order: {
        id: orderId,
        orderNumber,
        totalAmount,
        status: 'pending'
      }
    })

  } catch (error) {
    console.error('Order creation error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
