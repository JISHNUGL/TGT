import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const category = searchParams.get('category')
    const search = searchParams.get('search')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '12')
    const offset = (page - 1) * limit

    let whereClause = 'WHERE p.is_active = 1'
    let params: any[] = []

    if (category) {
      whereClause += ' AND c.slug = ?'
      params.push(category)
    }

    if (search) {
      whereClause += ' AND (p.name LIKE ? OR p.description LIKE ?)'
      params.push(`%${search}%`, `%${search}%`)
    }

    const productsQuery = `
      SELECT p.*, c.name as category_name, c.slug as category_slug
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      ${whereClause}
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `
    params.push(limit, offset)

    const products = await query(productsQuery, params)

    const countQuery = `
      SELECT COUNT(*) as total
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      ${whereClause}
    `
    const countParams = params.slice(0, -2)
    const countResult = await query(countQuery, countParams)
    const total = (countResult as any[])[0]?.total || 0

    return NextResponse.json({
      products,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    })

  } catch (error) {
    console.error('Products fetch error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { name, slug, description, price, stockQuantity, categoryId, imageUrl, isOrganic } = body

    const result = await query(
      `INSERT INTO products (name, slug, description, price, stock_quantity, category_id, image_url, is_organic) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, slug, description, price, stockQuantity, categoryId, imageUrl, isOrganic]
    )

    return NextResponse.json({
      message: 'Product created successfully',
      productId: result.insertId
    })

  } catch (error) {
    console.error('Product creation error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
