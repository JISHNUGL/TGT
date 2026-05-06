import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { verifyToken } from '@/lib/auth'
import nodemailer from 'nodemailer'

const transporter = nodemailer.createTransporter({
  host: process.env.EMAIL_HOST,
  port: parseInt(process.env.EMAIL_PORT || '587'),
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
})

async function sendB2BStatusEmail(email: string, status: string, businessName: string, adminNotes?: string) {
  const subject = status === 'approved' 
    ? 'B2B Application Approved - Organic E-commerce'
    : 'B2B Application Update - Organic E-commerce'

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1D6B0C;">B2B Application ${status.charAt(0).toUpperCase() + status.slice(1)}</h2>
      <p>Dear ${businessName},</p>
      <p>Your B2B application has been <strong>${status}</strong>.</p>
      ${adminNotes ? `<p><strong>Admin Notes:</strong> ${adminNotes}</p>` : ''}
      ${status === 'approved' 
        ? '<p>You can now access B2B features and bulk pricing. <a href="http://localhost:3000/login">Login to your account</a>.</p>'
        : '<p>If you have questions, please contact our support team.</p>'
      }
      <p>Best regards,<br>Organic E-commerce Team</p>
    </div>
  `

  await transporter.sendMail({
    from: process.env.EMAIL_USER,
    to: email,
    subject,
    html,
  })
}

export async function GET(request: NextRequest) {
  try {
    const token = request.headers.get('authorization')?.replace('Bearer ', '')
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    if (decoded.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '10')
    const offset = (page - 1) * limit

    let whereClause = ''
    let params: any[] = []

    if (status && ['pending', 'approved', 'rejected'].includes(status)) {
      whereClause = 'WHERE ba.status = ?'
      params.push(status)
    }

    const applicationsQuery = `
      SELECT ba.*, u.first_name, u.last_name, u.email, u.phone
      FROM b2b_applications ba
      LEFT JOIN users u ON ba.user_id = u.id
      ${whereClause}
      ORDER BY ba.created_at DESC
      LIMIT ? OFFSET ?
    `
    params.push(limit, offset)

    const applications = await query(applicationsQuery, params)

    const countQuery = `SELECT COUNT(*) as total FROM b2b_applications ba ${whereClause}`
    const countParams = status ? [status] : []
    const countResult = await query(countQuery, countParams)
    const total = (countResult as any[])[0]?.total || 0

    return NextResponse.json({
      applications,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    })

  } catch (error) {
    console.error('B2B applications fetch error:', error)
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
    if (decoded.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    const body = await request.json()
    const { applicationId, status, adminNotes } = body

    if (!['approved', 'rejected'].includes(status)) {
      return NextResponse.json(
        { error: 'Invalid status' },
        { status: 400 }
      )
    }

    const application = await query(
      'SELECT ba.*, u.email FROM b2b_applications ba LEFT JOIN users u ON ba.user_id = u.id WHERE ba.id = ?',
      [applicationId]
    )

    if (!Array.isArray(application) || application.length === 0) {
      return NextResponse.json(
        { error: 'Application not found' },
        { status: 404 }
      )
    }

    const appData = application[0] as any

    await query(
      'UPDATE b2b_applications SET status = ?, admin_notes = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?',
      [status, adminNotes, decoded.userId, applicationId]
    )

    await query(
      'UPDATE users SET b2b_approved = ? WHERE id = ?',
      [status === 'approved' ? 1 : 0, appData.user_id]
    )

    await sendB2BStatusEmail(appData.email, status, appData.business_name, adminNotes)

    return NextResponse.json({
      message: `Application ${status} successfully`,
      applicationId,
      status
    })

  } catch (error) {
    console.error('B2B application update error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
