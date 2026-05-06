import { NextRequest, NextResponse } from 'next/server'
import { getConnection } from '@/lib/db'
import { verifyToken } from '@/lib/auth'

export async function GET(request: NextRequest) {
  try {
    const token = request.headers.get('Authorization')?.replace('Bearer ', '')
    const user = verifyToken(token)
    
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const period = searchParams.get('period') || '7days' // 7days, 30days, 90days, 1year
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')
    
    const connection = await getConnection()
    
    // Calculate date range
    let dateCondition = ''
    let params = []
    
    if (startDate && endDate) {
      dateCondition = 'AND DATE(o.created_at) BETWEEN ? AND ?'
      params = [startDate, endDate]
    } else {
      const days = period === '7days' ? 7 : period === '30days' ? 30 : period === '90days' ? 90 : 365
      dateCondition = 'AND o.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)'
      params = [days]
    }
    
    // Get overview metrics
    const [overview] = await connection.execute(`
      SELECT 
        COUNT(DISTINCT o.id) as total_orders,
        COUNT(DISTINCT o.user_id) as unique_customers,
        COALESCE(SUM(o.total_amount), 0) as total_revenue,
        COALESCE(AVG(o.total_amount), 0) as average_order_value,
        COUNT(DISTINCT CASE WHEN u.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN u.id END) as new_customers_week,
        COUNT(DISTINCT CASE WHEN u.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY) THEN u.id END) as new_customers_month
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      WHERE o.status != 'cancelled' ${dateCondition}
    `, params)
    
    // Get daily sales data
    const [dailySales] = await connection.execute(`
      SELECT 
        DATE(o.created_at) as date,
        COUNT(DISTINCT o.id) as orders,
        COALESCE(SUM(o.total_amount), 0) as revenue,
        COUNT(DISTINCT o.user_id) as customers
      FROM orders o
      WHERE o.status != 'cancelled' ${dateCondition}
      GROUP BY DATE(o.created_at)
      ORDER BY date ASC
    `, params)
    
    // Get top products
    const [topProducts] = await connection.execute(`
      SELECT 
        p.id,
        p.name,
        p.image_url,
        SUM(oi.quantity) as total_sold,
        COALESCE(SUM(oi.total_price), 0) as total_revenue,
        COUNT(DISTINCT oi.order_id) as order_count
      FROM products p
      INNER JOIN order_items oi ON p.id = oi.product_id
      INNER JOIN orders o ON oi.order_id = o.id
      WHERE o.status != 'cancelled' ${dateCondition}
      GROUP BY p.id, p.name, p.image_url
      ORDER BY total_sold DESC
      LIMIT 10
    `, params)
    
    // Get top categories
    const [topCategories] = await connection.execute(`
      SELECT 
        c.id,
        c.name,
        COUNT(DISTINCT p.id) as product_count,
        SUM(oi.quantity) as total_sold,
        COALESCE(SUM(oi.total_price), 0) as total_revenue
      FROM categories c
      INNER JOIN products p ON c.id = p.category_id
      INNER JOIN order_items oi ON p.id = oi.product_id
      INNER JOIN orders o ON oi.order_id = o.id
      WHERE o.status != 'cancelled' ${dateCondition}
      GROUP BY c.id, c.name
      ORDER BY total_revenue DESC
      LIMIT 10
    `, params)
    
    // Get customer segments
    const [customerSegments] = await connection.execute(`
      SELECT 
        CASE 
          WHEN total_orders >= 10 THEN 'Loyal (10+ orders)'
          WHEN total_orders >= 5 THEN 'Regular (5-9 orders)'
          WHEN total_orders >= 2 THEN 'Occasional (2-4 orders)'
          ELSE 'New (1 order)'
        END as segment,
        COUNT(*) as customer_count,
        COALESCE(SUM(total_spent), 0) as total_revenue,
        COALESCE(AVG(total_spent), 0) as avg_customer_value
      FROM (
        SELECT 
          o.user_id,
          COUNT(DISTINCT o.id) as total_orders,
          SUM(o.total_amount) as total_spent
        FROM orders o
        WHERE o.status != 'cancelled' ${dateCondition}
        GROUP BY o.user_id
      ) customer_data
      GROUP BY segment
      ORDER BY total_revenue DESC
    `, params)
    
    // Get order status breakdown
    const [orderStatus] = await connection.execute(`
      SELECT 
        status,
        COUNT(*) as count,
        COALESCE(SUM(total_amount), 0) as total_value
      FROM orders
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      GROUP BY status
      ORDER BY count DESC
    `)
    
    // Get payment method breakdown
    const [paymentMethods] = await connection.execute(`
      SELECT 
        payment_method,
        COUNT(*) as count,
        COALESCE(SUM(total_amount), 0) as total_value,
        ROUND(COUNT(*) * 100.0 / (SELECT COUNT(*) FROM orders WHERE status != 'cancelled' ${dateCondition}), 2) as percentage
      FROM orders
      WHERE status != 'cancelled' ${dateCondition}
      GROUP BY payment_method
      ORDER BY count DESC
    `, params)
    
    // Get recent activity
    const [recentActivity] = await connection.execute(`
      SELECT 
        'order' as type,
        o.id as reference_id,
        o.total_amount as amount,
        o.status,
        o.created_at,
        u.first_name,
        u.last_name,
        u.email
      FROM orders o
      INNER JOIN users u ON o.user_id = u.id
      ORDER BY o.created_at DESC
      LIMIT 10
    `)
    
    // Get conversion metrics
    const [conversionMetrics] = await connection.execute(`
      SELECT 
        COUNT(DISTINCT u.id) as total_visitors, -- Simplified: using all users as visitors
        COUNT(DISTINCT o.user_id) as converted_customers,
        ROUND(COUNT(DISTINCT o.user_id) * 100.0 / COUNT(DISTINCT u.id), 2) as conversion_rate
      FROM users u
      LEFT JOIN orders o ON u.id = o.user_id AND o.status != 'cancelled' ${dateCondition}
    `, params)
    
    await connection.end()
    
    const overviewData = (overview as any)[0]
    
    return NextResponse.json({
      overview: {
        totalOrders: overviewData.total_orders,
        totalRevenue: parseFloat(overviewData.total_revenue),
        averageOrderValue: parseFloat(overviewData.average_order_value),
        uniqueCustomers: overviewData.unique_customers,
        newCustomersWeek: overviewData.new_customers_week,
        newCustomersMonth: overviewData.new_customers_month,
        conversionRate: parseFloat((conversionMetrics as any)[0].conversion_rate)
      },
      dailySales,
      topProducts,
      topCategories,
      customerSegments,
      orderStatus,
      paymentMethods,
      recentActivity,
      period
    })
    
  } catch (error) {
    console.error('Analytics error:', error)
    return NextResponse.json({ error: 'Failed to fetch analytics data' }, { status: 500 })
  }
}
