import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/db';
import { AuthRequest } from '../middleware/auth';
import { z } from 'zod';

/**
 * =========================
 * ENV CONFIG (STABILIZED)
 * =========================
 */
const JWT_SECRET = process.env.JWT_SECRET as string;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET as string;

const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN || '15m') as SignOptions['expiresIn'];
const JWT_REFRESH_EXPIRES_IN = (process.env.JWT_REFRESH_EXPIRES_IN || '7d') as SignOptions['expiresIn'];

if (!JWT_SECRET || !JWT_REFRESH_SECRET) {
  throw new Error('JWT secrets are not defined');
}

/**
 * =========================
 * VALIDATION
 * =========================
 */
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

/**
 * =========================
 * TOKEN GENERATION
 * =========================
 */
const generateTokens = (userId: string) => {
  const accessToken = jwt.sign(
    { userId },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );

  const refreshToken = jwt.sign(
    { userId },
    JWT_REFRESH_SECRET,
    { expiresIn: JWT_REFRESH_EXPIRES_IN }
  );

  return { accessToken, refreshToken };
};

/**
 * =========================
 * LOGIN
 * =========================
 */
export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = loginSchema.parse(req.body);

    const result = await query(
      `SELECT id, email, full_name, role, status, password_hash, mfa_enabled 
       FROM users WHERE email = $1`,
      [email.toLowerCase()]
    );

    if (!result.rows.length) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const user = result.rows[0];

    if (user.status === 'suspended') {
      return res.status(403).json({
        success: false,
        message: 'Account has been suspended. Contact admin.',
      });
    }

    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const { accessToken, refreshToken } = generateTokens(user.id);

    /**
     * 🔒 SECURITY FIX: HASH REFRESH TOKEN BEFORE STORAGE
     */
    const hashedToken = await bcrypt.hash(refreshToken, 10);

    await query(
      `INSERT INTO sessions (id, user_id, token_hash, ip_address, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '7 days')`,
      [uuidv4(), user.id, hashedToken, req.ip, req.headers['user-agent']]
    );

    await query(
      'UPDATE users SET last_login_at = NOW() WHERE id = $1',
      [user.id]
    );

    res.json({
      success: true,
      data: {
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          full_name: user.full_name,
          role: user.role,
          mfa_enabled: user.mfa_enabled,
        },
      },
    });

  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: error.errors,
      });
    }

    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

/**
 * =========================
 * REFRESH TOKEN
 * =========================
 */
export const refreshToken = async (req: Request, res: Response) => {
  try {
    const { refreshToken: token } = req.body;
    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'Refresh token required',
      });
    }

    const decoded = jwt.verify(
      token,
      JWT_REFRESH_SECRET
    ) as { userId: string };

    const sessionResult = await query(
      `SELECT id, token_hash FROM sessions 
       WHERE user_id = $1 AND expires_at > NOW()`,
      [decoded.userId]
    );

    if (!sessionResult.rows.length) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired refresh token',
      });
    }

    /**
     * 🔒 Compare hashed tokens
     */
    const session = sessionResult.rows[0];
    const isMatch = await bcrypt.compare(token, session.token_hash);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid refresh token',
      });
    }

    const { accessToken, refreshToken: newRefreshToken } =
      generateTokens(decoded.userId);

    const newHashedToken = await bcrypt.hash(newRefreshToken, 10);

    await query(
      `UPDATE sessions 
       SET token_hash = $1, expires_at = NOW() + INTERVAL '7 days' 
       WHERE id = $2`,
      [newHashedToken, session.id]
    );

    res.json({
      success: true,
      data: {
        accessToken,
        refreshToken: newRefreshToken,
      },
    });

  } catch (error) {
    res.status(401).json({
      success: false,
      message: 'Invalid refresh token',
    });
  }
};

/**
 * =========================
 * LOGOUT
 * =========================
 */
export const logout = async (req: AuthRequest, res: Response) => {
  try {
    const { refreshToken } = req.body;

    if (refreshToken) {
      const sessions = await query(
        'SELECT id, token_hash FROM sessions WHERE user_id = $1',
        [req.user!.id]
      );

      for (const session of sessions.rows) {
        const match = await bcrypt.compare(refreshToken, session.token_hash);
        if (match) {
          await query('DELETE FROM sessions WHERE id = $1', [session.id]);
        }
      }
    }

    res.json({
      success: true,
      message: 'Logged out successfully',
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Logout failed',
    });
  }
};

/**
 * =========================
 * PROFILE
 * =========================
 */
export const getProfile = async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      `SELECT id, email, full_name, role, department, phone, avatar_url,
              last_login_at, mfa_enabled, created_at
       FROM users WHERE id = $1`,
      [req.user!.id]
    );

    res.json({ success: true, data: result.rows[0] });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch profile',
    });
  }
};

/**
 * =========================
 * CHANGE PASSWORD
 * =========================
 */
export const changePassword = async (req: AuthRequest, res: Response) => {
  try {
    const { current_password, new_password } = req.body;

    if (!new_password || new_password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters',
      });
    }

    const result = await query(
      'SELECT password_hash FROM users WHERE id = $1',
      [req.user!.id]
    );

    const isValid = await bcrypt.compare(
      current_password,
      result.rows[0].password_hash
    );

    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }

    const hash = await bcrypt.hash(new_password, 12);

    await query(
      'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
      [hash, req.user!.id]
    );

    // Invalidate all sessions
    await query(
      'DELETE FROM sessions WHERE user_id = $1',
      [req.user!.id]
    );

    res.json({
      success: true,
      message: 'Password changed successfully. Please log in again.',
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to change password',
    });
  }
};