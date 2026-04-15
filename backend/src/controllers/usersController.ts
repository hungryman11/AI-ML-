import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/db';
import { AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const createUserSchema = z.object({
  email: z.string().email(),
  full_name: z.string().min(2),
  role: z.enum(['admin', 'compliance_officer', 'analyst', 'auditor']),
  department: z.string().optional(),
  phone: z.string().optional(),
  password: z.string().min(8),
});

export const getUsers = async (req: AuthRequest, res: Response) => {
  try {
    const { role, status, search, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let whereClause = 'WHERE 1=1';
    const params: any[] = [];
    let paramCount = 1;

    if (role) { whereClause += ` AND role = $${paramCount++}`; params.push(role); }
    if (status) { whereClause += ` AND status = $${paramCount++}`; params.push(status); }
    if (search) {
      whereClause += ` AND (full_name ILIKE $${paramCount} OR email ILIKE $${paramCount})`;
      params.push(`%${search}%`); paramCount++;
    }

    const countResult = await query(`SELECT COUNT(*) FROM users ${whereClause}`, params);
    const usersResult = await query(
      `SELECT id, email, full_name, role, status, department, phone, last_login_at, created_at
       FROM users ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${paramCount} OFFSET $${paramCount + 1}`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      data: usersResult.rows,
      pagination: {
        total: parseInt(countResult.rows[0].count),
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(parseInt(countResult.rows[0].count) / Number(limit)),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch users' });
  }
};

export const createUser = async (req: AuthRequest, res: Response) => {
  try {
    const data = createUserSchema.parse(req.body);

    const existing = await query('SELECT id FROM users WHERE email = $1', [data.email]);
    if (existing.rows.length) {
      return res.status(409).json({ success: false, message: 'Email already exists' });
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const result = await query(
      `INSERT INTO users (id, email, full_name, role, department, phone, password_hash, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')
       RETURNING id, email, full_name, role, status, department, created_at`,
      [uuidv4(), data.email, data.full_name, data.role, data.department || null, data.phone || null, passwordHash]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ success: false, errors: error.errors });
    }
    res.status(500).json({ success: false, message: 'Failed to create user' });
  }
};

export const updateUserStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (id === req.user!.id) {
      return res.status(400).json({ success: false, message: 'Cannot modify your own status' });
    }

    const result = await query(
      `UPDATE users SET status = $1, updated_at = NOW() WHERE id = $2
       RETURNING id, email, full_name, role, status`,
      [status, id]
    );

    if (!result.rows.length) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update user' });
  }
};
