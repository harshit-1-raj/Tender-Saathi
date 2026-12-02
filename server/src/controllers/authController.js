import jwt from 'jsonwebtoken';
import User from '../models/User.js';

function userResponse(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function setAuthCookie(res, token) {
  res.cookie('access_token', token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' },
  );
}

export async function register(req, res) {
  const existing = await User.findOne({ email: req.body.email });
  if (existing) {
    return res.status(409).json({ status: 'error', message: 'Email is already registered' });
  }

  const user = await User.create({
    name: req.body.name,
    email: req.body.email,
    password: req.body.password,
  });
  const token = signToken(user);
  setAuthCookie(res, token);

  return res.status(201).json({
    status: 'success',
    token,
    user: userResponse(user),
  });
}

export async function login(req, res) {
  const user = await User.findOne({ email: req.body.email }).select('+password');

  if (!user || !user.isActive || !(await user.comparePassword(req.body.password))) {
    return res.status(401).json({ status: 'error', message: 'Invalid email or password' });
  }

  const token = signToken(user);
  setAuthCookie(res, token);

  return res.json({
    status: 'success',
    token,
    user: userResponse(user),
  });
}

export function logout(req, res) {
  res.clearCookie('access_token', {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
  });
  return res.json({ status: 'success', message: 'Logged out successfully' });
}

export function me(req, res) {
  return res.json({
    status: 'success',
    user: userResponse(req.user),
  });
}

export function adminCheck(req, res) {
  return res.json({
    status: 'success',
    message: 'Admin access granted',
    user: userResponse(req.user),
  });
}
