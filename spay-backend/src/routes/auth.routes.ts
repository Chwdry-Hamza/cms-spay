import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';

import { env } from '../config/env';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';
import { validate } from '../middleware/validate.middleware';
import { authRequired, type JwtPayload } from '../middleware/auth.middleware';
import { User } from '../models/User';

export const authRoutes = Router();

/*
 * Two limits on login, both counting FAILED attempts only (a correct login
 * never uses one up):
 *  - per IP: 10 wrong tries per 15 minutes, against one machine guessing;
 *  - per email: 20 wrong tries per hour from all IPs together, against a
 *    botnet spreading its guesses over many addresses.
 * The answer is the same in both cases, so it does not reveal whether the
 * email exists.
 */
const TOO_MANY = { error: { message: 'Too many login attempts. Try again later.' } };

const loginIpLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: TOO_MANY,
});

const loginEmailLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `email:${String(req.body?.email ?? '').trim().toLowerCase().slice(0, 200)}`,
  message: TOO_MANY,
});

/*
 * Compared against when the email is unknown, so a wrong email takes as long
 * as a wrong password. Without it the reply time tells an attacker which
 * emails exist (no bcrypt = fast = no such user). A hash of a random value
 * that is never stored, so nothing can match it.
 */
const DUMMY_HASH = bcrypt.hashSync(Math.random().toString(36) + Date.now(), 10);

const loginSchema = z.object({
  email: z.string().email().toLowerCase(),
  password: z.string().min(1).max(200),
});

/**
 * POST /api/auth/login
 * Body: { email, password }
 * Compares against env ADMIN_EMAIL/ADMIN_PASSWORD_HASH OR a User document in DB.
 */
authRoutes.post(
  '/login',
  loginIpLimiter,
  loginEmailLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;

    // 1. Try DB user first
    const dbUser = await User.findOne({ email }).select('+passwordHash');

    let userId: string;
    let userName = '';
    let role = 'owner';
    let passwordHash: string;

    if (dbUser) {
      userId = String(dbUser._id);
      userName = dbUser.name ?? '';
      role = dbUser.role ?? 'owner';
      passwordHash = dbUser.passwordHash;
    } else if (email === env.ADMIN_EMAIL.toLowerCase()) {
      // 2. Fallback to env single-user
      userId = 'env-admin';
      userName = 'Admin';
      passwordHash = env.ADMIN_PASSWORD_HASH;
    } else {
      // Same work and same answer as a wrong password (see DUMMY_HASH).
      await bcrypt.compare(password, DUMMY_HASH);
      throw ApiError.unauthorized('Invalid email or password');
    }

    const ok = await bcrypt.compare(password, passwordHash);
    if (!ok) throw ApiError.unauthorized('Invalid email or password');

    const payload: JwtPayload = { sub: userId, email, role };
    const token = jwt.sign(payload, env.JWT_SECRET, {
      expiresIn: env.JWT_EXPIRES_IN as any,
    });

    if (dbUser) {
      dbUser.lastLoginAt = new Date();
      await dbUser.save();
    }

    // Set httpOnly cookie + return token for SPA Bearer use
    res.cookie('spay_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.IS_PROD,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      user: { id: userId, email, name: userName, role },
      token,
    });
  })
);

authRoutes.post('/logout', (_req, res) => {
  res.clearCookie('spay_token');
  res.json({ ok: true });
});

authRoutes.get(
  '/me',
  authRequired,
  asyncHandler(async (req, res) => {
    res.json({ user: req.user });
  })
);
