import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export async function protect(req, res, next) {
  try {
    const bearerToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : null;
    const token = req.cookies?.access_token || bearerToken;

    if (!token) {
      return res.status(401).json({ status: 'error', message: 'Authentication required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.sub).select('+password');

    if (!user || !user.isActive) {
      return res.status(401).json({ status: 'error', message: 'Account unavailable' });
    }

    req.user = user;
    return next();
  } catch (error) {
    return res.status(401).json({ status: 'error', message: 'Invalid or expired session' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ status: 'error', message: 'Insufficient permissions' });
    }
    return next();
  };
}
