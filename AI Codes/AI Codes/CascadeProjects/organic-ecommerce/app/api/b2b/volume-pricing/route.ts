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
    
    if (decoded.role !== 'b2b' || !decoded.b2bApproved) {
      return NextResponse.json({ error: 'B2B access required' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const productId = searchParams.get('productId')
    const quantity = parseInt(searchParams.get('quantity') || '1')

    if (productId) {
      // Get pricing for specific product
      const pricing = await query(`
        SELECT 
          p.id,
          p.name,
          p.price as base_price,
          p.stock_quantity,
          COALESCE(vp.discount_percentage, 5.00) as discount_percentage,
          p.price * (1 - COALESCE(vp.discount_percentage, 5.00) / 100) as b2b_price,
          vp.min_quantity,
          vp.max_quantity
        FROM products p
        LEFT JOIN volume_pricing vp ON p.id = vp.product_id 
          AND vp.min_quantity <= ? 
          AND (vp.max_quantity IS NULL OR vp.max_quantity >= ?)
        WHERE p.id = ? AND p.is_active = TRUE
        ORDER BY vp.min_quantity DESC
        LIMIT 1
      `, [quantity, quantity, productId])

      if (!Array.isArray(pricing) || pricing.length === 0) {
        return NextResponse.json({ error: 'Product not found' }, { status: 404 })
      }

      return NextResponse.json({ pricing: pricing[0] })
    } else {
      // Get all volume pricing tiers
      const volumePricing = await query(`
        SELECT 
          vp.*,
          p.name as product_name,
          p.price as base_price,
          c.name as category_name
        FROM volume_pricing vp
        JOIN products p ON vp.product_id = p.id
        JOIN categories c ON p.category_id = c.id
        WHERE p.is_active = TRUE
        ORDER BY p.name, vp.min_quantity
      `)

      return NextResponse.json({ volumePricing })
    }
  } catch (error) {
    console.error('Volume pricing error:', error)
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
    
    if (decoded.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    const body = await request.json()
    const { productId, minQuantity, maxQuantity, discountPercentage, b2bOnly } = body

    if (!productId || !minQuantity || discountPercentage === undefined) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // Validate product exists
    const product = await query('SELECT id FROM products WHERE id = ?', [productId])
    if (!Array.isArray(product) || product.length === 0) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 })
    }

    // Check for overlapping pricing tiers
    const existing = await query(`
      SELECT id FROM volume_pricing 
      WHERE product_id = ? 
        AND ((min_quantity <= ? AND (max_quantity IS NULL OR max_quantity >= ?))
        OR (min_quantity <= ? AND (max_quantity IS NULL OR max_quantity >= ?)))
    `, [productId, minQuantity, minQuantity, maxQuantity || 999999, maxQuantity || 999999])

    if (Array.isArray(existing) && existing.length > 0) {
      return NextResponse.json({ error: 'Pricing tier conflicts with existing tier' }, { status: 400 })
    }

    const result = await query(`
      INSERT INTO volume_pricing (
        product_id, min_quantity, max_quantity, discount_percentage, b2b_only
      ) VALUES (?, ?, ?, ?, ?)
    `, [productId, minQuantity, maxQuantity, discountPercentage, b2bOnly || true])

    return NextResponse.json({
      success: true,
      message: 'Volume pricing tier created',
      pricingId: (result as any).insertId
    })
  } catch (error) {
    console.error('Create volume pricing error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
