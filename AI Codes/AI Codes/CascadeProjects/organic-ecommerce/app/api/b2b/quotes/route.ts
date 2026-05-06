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
    const status = searchParams.get('status')
    
    let whereClause = 'qr.user_id = ?'
    let params = [decoded.userId]
    
    if (decoded.role === 'admin') {
      whereClause = '1=1'
      params = []
    }
    
    if (status) {
      whereClause += ' AND qr.status = ?'
      params.push(status)
    }

    const quotes = await query(`
      SELECT 
        qr.*,
        u.first_name,
        u.last_name,
        u.email as user_email,
        COUNT(qi.id) as item_count,
        COALESCE(SUM(qi.total_price), 0) as total_amount
      FROM quote_requests qr
      LEFT JOIN users u ON qr.user_id = u.id
      LEFT JOIN quote_items qi ON qr.id = qi.quote_request_id
      WHERE ${whereClause}
      GROUP BY qr.id
      ORDER BY qr.created_at DESC
    `, params)

    return NextResponse.json({ quotes })
  } catch (error) {
    console.error('Get quotes error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('authorization')?.replace('Bearer ', '')
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    
    if (decoded.role !== 'b2b' || !decoded.b2bApproved) {
      return NextResponse.json({ error: 'B2B access required' }, { status: 403 })
    }

    const body = await request.json()
    const {
      businessName,
      contactPerson,
      email,
      phone,
      items,
      shippingAddress,
      notes
    } = body

    if (!businessName || !contactPerson || !email || !items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // Validate items
    for (const item of items) {
      if (!item.productId || !item.quantity || item.quantity <= 0) {
        return NextResponse.json({ error: 'Invalid item data' }, { status: 400 })
      }
    }

    // Create quote request
    const quoteResult = await query(`
      INSERT INTO quote_requests (
        user_id, business_name, contact_person, email, phone, 
        shipping_address, notes, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
    `, [
      decoded.userId,
      businessName,
      contactPerson,
      email,
      phone || null,
      shippingAddress ? JSON.stringify(shippingAddress) : null,
      notes || null
    ])

    const quoteId = (quoteResult as any).insertId

    // Add quote items
    for (const item of items) {
      const product = await query('SELECT price FROM products WHERE id = ?', [item.productId])
      if (!Array.isArray(product) || product.length === 0) {
        continue // Skip invalid products
      }

      const unitPrice = (product as any)[0].price
      const totalPrice = unitPrice * item.quantity

      await query(`
        INSERT INTO quote_items (
          quote_request_id, product_id, quantity, unit_price, total_price, notes
        ) VALUES (?, ?, ?, ?, ?, ?)
      `, [
        quoteId,
        item.productId,
        item.quantity,
        unitPrice,
        totalPrice,
        item.notes || null
      ])
    }

    return NextResponse.json({
      success: true,
      message: 'Quote request submitted successfully',
      quoteId
    })
  } catch (error) {
    console.error('Create quote error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const token = request.headers.get('authorization')?.replace('Bearer ', '')
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    
    if (decoded.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    const body = await request.json()
    const { quoteId, status, quotedAmount, adminNotes } = body

    if (!quoteId || !status) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const validStatuses = ['quoted', 'approved', 'rejected', 'expired']
    if (!validStatuses.includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
    }

    // Update quote
    await query(`
      UPDATE quote_requests 
      SET status = ?, 
          quoted_amount = ?,
          admin_notes = ?,
          valid_until = CASE 
            WHEN ? = 'quoted' THEN DATE_ADD(NOW(), INTERVAL 30 DAY)
            WHEN ? = 'approved' THEN DATE_ADD(NOW(), INTERVAL 30 DAY)
            ELSE valid_until 
          END,
          updated_at = NOW()
      WHERE id = ?
    `, [
      status,
      quotedAmount || null,
      adminNotes || null,
      status,
      status,
      quoteId
    ])

    // Send email notification (would be implemented with nodemailer)
    // await sendQuoteStatusEmail(quoteId, status)

    return NextResponse.json({
      success: true,
      message: `Quote ${status} successfully`
    })
  } catch (error) {
    console.error('Update quote error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
