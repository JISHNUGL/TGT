import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'

export async function POST(request: NextRequest) {
  try {
    const { token } = await request.json()

    if (!token) {
      return NextResponse.json({ 
        error: 'Token is required' 
      }, { status: 400 })
    }

    const user = verifyToken(token)
    
    if (!user) {
      return NextResponse.json({ 
        error: 'Invalid token' 
      }, { status: 401 })
    }
    
    if (user.role !== 'admin') {
      return NextResponse.json({ 
        error: 'Admin access required' 
      }, { status: 403 })
    }
    
    return NextResponse.json({
      valid: true,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName
      }
    })
    
  } catch (error) {
    console.error('Admin verify error:', error)
    return NextResponse.json({ error: 'Token verification failed' }, { status: 500 })
  }
}
