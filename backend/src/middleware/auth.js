const jwt = require('jsonwebtoken');
const User = require('../models/User');

const getToken = (req) => {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
};

async function loadUser(token) {
  const { id } = jwt.verify(token, process.env.JWT_SECRET);
  const user = await User.findById(id).select('-password_hash');
  return user && user.is_active ? user : null;
}

// Khách vẫn đi qua; có token hợp lệ thì gắn req.user
async function optionalAuth(req, res, next) {
  const token = getToken(req);
  if (token) {
    try { req.user = await loadUser(token); } catch (_) { /* coi như khách */ }
  }
  next();
}

async function requireAuth(req, res, next) {
  const token = getToken(req);
  if (!token) return res.status(401).json({ message: 'Bạn cần đăng nhập' });
  try {
    const user = await loadUser(token);
    if (!user) return res.status(403).json({ message: 'Tài khoản không khả dụng' });
    req.user = user;
    next();
  } catch (_) {
    res.status(401).json({ message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' });
  }
}

const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role)
    ? next()
    : res.status(403).json({ message: 'Bạn không có quyền thực hiện thao tác này' });

module.exports = { optionalAuth, requireAuth, requireRole };
