const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const sign = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

const publicUser = (u) => ({
  id: u._id, name: u.name, email: u.email, role: u.role, favorite_genres: u.favorite_genres,
});

exports.register = async (req, res) => {
  const { name, email, password, favorite_genres } = req.body || {};
  if (!name || !email || !password || password.length < 6)
    return res.status(400).json({ message: 'Thông tin chưa hợp lệ (mật khẩu tối thiểu 6 ký tự)' });
  if (await User.findOne({ email: email.toLowerCase() }))
    return res.status(409).json({ message: 'Email đã được sử dụng' });

  const user = await User.create({
    name,
    email,
    password_hash: await bcrypt.hash(password, 10),
    favorite_genres: Array.isArray(favorite_genres) ? favorite_genres : [],
    role: 'user', // không bao giờ nhận role từ client
  });
  res.status(201).json({ token: sign(user), user: publicUser(user) });
};

exports.login = async (req, res) => {
  const { email = '', password = '' } = req.body || {};
  const user = await User.findOne({ email: String(email).toLowerCase() });
  const ok = user && (await bcrypt.compare(String(password), user.password_hash));
  if (!ok) return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng' });
  if (!user.is_active) return res.status(403).json({ message: 'Tài khoản đã bị khóa' });
  res.json({ token: sign(user), user: publicUser(user) });
};

exports.me = (req, res) => res.json(publicUser(req.user));

exports.updateMe = async (req, res) => {
  const { name, favorite_genres } = req.body || {};
  if (Object.prototype.hasOwnProperty.call(req.body || {}, 'name')) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80)
      return res.status(400).json({ message: 'Họ tên phải có từ 1 đến 80 ký tự' });
    req.user.name = name.trim();
  }
  if (Array.isArray(favorite_genres)) req.user.favorite_genres = favorite_genres;
  await req.user.save();
  res.json(publicUser(req.user));
};

exports.updatePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (
    typeof currentPassword !== 'string'
    || !currentPassword
    || typeof newPassword !== 'string'
    || newPassword.length < 6
  ) {
    return res.status(400).json({ message: 'Mật khẩu mới phải có ít nhất 6 ký tự' });
  }

  const user = await User.findById(req.user._id).select('+password_hash');
  if (!user) return res.status(404).json({ message: 'Không tìm thấy tài khoản' });
  if (!(await bcrypt.compare(currentPassword, user.password_hash)))
    return res.status(400).json({ message: 'Mật khẩu hiện tại không đúng' });
  if (await bcrypt.compare(newPassword, user.password_hash))
    return res.status(400).json({ message: 'Mật khẩu mới phải khác mật khẩu hiện tại' });

  user.password_hash = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.json({ message: 'Mật khẩu đã được cập nhật' });
};
