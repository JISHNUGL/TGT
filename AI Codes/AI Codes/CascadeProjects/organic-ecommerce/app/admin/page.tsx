'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'

interface DashboardStats {
  totalProducts: number
  totalOrders: number
  totalCustomers: number
  pendingB2BApplications: number
  recentOrders: any[]
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const router = useRouter()

  useEffect(() => {
    checkAdminAccess()
    fetchDashboardStats()
  }, [])

  const checkAdminAccess = () => {
    const token = localStorage.getItem('token')
    const user = JSON.parse(localStorage.getItem('user') || '{}')
    
    if (!token || user.role !== 'admin') {
      router.push('/auth/login')
      return
    }
  }

  const fetchDashboardStats = async () => {
    try {
      const token = localStorage.getItem('token')
      
      const [productsRes, ordersRes, customersRes, b2bRes, recentOrdersRes] = await Promise.all([
        fetch('/api/products', {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch('/api/orders', {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch('/api/admin/customers', {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch('/api/admin/b2b-applications?status=pending', {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch('/api/orders?limit=5', {
          headers: { 'Authorization': `Bearer ${token}` }
        })
      ])

      const productsData = await productsRes.json()
      const ordersData = await ordersRes.json()
      const customersData = await customersRes.json()
      const b2bData = await b2bRes.json()
      const recentOrdersData = await recentOrdersRes.json()

      setStats({
        totalProducts: productsData.pagination?.total || 0,
        totalOrders: ordersData.pagination?.total || 0,
        totalCustomers: customersData.total || 0,
        pendingB2BApplications: b2bData.pagination?.total || 0,
        recentOrders: recentOrdersData.orders || []
      })
    } catch (error) {
      setError('Failed to load dashboard data')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-organic-white flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-organic-primary"></div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-organic-white flex items-center justify-center">
        <div className="text-center">
          <h3 className="text-xl text-red-600 mb-4">{error}</h3>
          <button onClick={fetchDashboardStats} className="btn-primary">
            Retry
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-organic-white">
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-4xl font-bold text-organic-primary mb-8">
          Admin Dashboard
        </h1>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm">Total Products</p>
                <p className="text-3xl font-bold text-organic-primary">{stats?.totalProducts}</p>
              </div>
              <div className="w-12 h-12 bg-organic-accent/20 rounded-full flex items-center justify-center">
                <span className="text-2xl">📦</span>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm">Total Orders</p>
                <p className="text-3xl font-bold text-organic-primary">{stats?.totalOrders}</p>
              </div>
              <div className="w-12 h-12 bg-organic-accent/20 rounded-full flex items-center justify-center">
                <span className="text-2xl">🛒</span>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm">Total Customers</p>
                <p className="text-3xl font-bold text-organic-primary">{stats?.totalCustomers}</p>
              </div>
              <div className="w-12 h-12 bg-organic-accent/20 rounded-full flex items-center justify-center">
                <span className="text-2xl">👥</span>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm">Pending B2B</p>
                <p className="text-3xl font-bold text-organic-primary">{stats?.pendingB2BApplications}</p>
              </div>
              <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center">
                <span className="text-2xl">⏳</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="card">
            <h2 className="text-xl font-semibold text-organic-primary mb-6">
              Quick Actions
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => router.push('/admin/products')}
                className="p-4 bg-organic-accent/20 rounded-lg hover:bg-organic-accent/30 transition-colors text-left"
              >
                <div className="text-2xl mb-2">📦</div>
                <div className="font-semibold text-organic-primary">Manage Products</div>
                <div className="text-sm text-gray-600">Add, edit, remove products</div>
              </button>

              <button
                onClick={() => router.push('/admin/orders')}
                className="p-4 bg-organic-accent/20 rounded-lg hover:bg-organic-accent/30 transition-colors text-left"
              >
                <div className="text-2xl mb-2">🛒</div>
                <div className="font-semibold text-organic-primary">Manage Orders</div>
                <div className="text-sm text-gray-600">View and update orders</div>
              </button>

              <button
                onClick={() => router.push('/admin/customers')}
                className="p-4 bg-organic-accent/20 rounded-lg hover:bg-organic-accent/30 transition-colors text-left"
              >
                <div className="text-2xl mb-2">👥</div>
                <div className="font-semibold text-organic-primary">Manage Customers</div>
                <div className="text-sm text-gray-600">View customer data</div>
              </button>

              <button
                onClick={() => router.push('/admin/b2b-applications')}
                className="p-4 bg-orange-100 rounded-lg hover:bg-orange-200 transition-colors text-left"
              >
                <div className="text-2xl mb-2">⏳</div>
                <div className="font-semibold text-organic-primary">B2B Applications</div>
                <div className="text-sm text-gray-600">Review business applications</div>
              </button>
            </div>
          </div>

          <div className="card">
            <h2 className="text-xl font-semibold text-organic-primary mb-6">
              Recent Orders
            </h2>
            <div className="space-y-3">
              {stats?.recentOrders?.length === 0 ? (
                <p className="text-gray-600 text-center py-4">No recent orders</p>
              ) : (
                stats?.recentOrders?.map((order: any) => (
                  <div key={order.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div>
                      <p className="font-semibold text-organic-primary">{order.order_number}</p>
                      <p className="text-sm text-gray-600">{order.first_name} {order.last_name}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-organic-primary">${order.total_amount}</p>
                      <p className="text-sm text-gray-600">{order.status}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            
            {stats?.recentOrders?.length > 0 && (
              <button
                onClick={() => router.push('/admin/orders')}
                className="w-full mt-4 text-organic-primary hover:text-organic-secondary transition-colors"
              >
                View All Orders →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
