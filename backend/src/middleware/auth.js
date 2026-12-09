import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'library-lending-dev-secret-change-in-production';

// Tracks logged-out JWTs in memory so logout invalidates the active session token.
const revokedTokens = new Set();

export function revokeToken(token) {
  if (token) {
    revokedTokens.add(token);
  }
}

export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const token = authHeader.slice(7);
  if (revokedTokens.has(token)) {
    return res.status(401).json({ error: 'Session ended. Please log in again.' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    req.token = token;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }
    next();
  };
}
