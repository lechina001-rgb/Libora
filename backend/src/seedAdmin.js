require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');

(async () => {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    console.error('Thiếu ADMIN_EMAIL hoặc ADMIN_PASSWORD trong .env');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGO_URI);
  const email = process.env.ADMIN_EMAIL.toLowerCase();
  if (await User.findOne({ email })) {
    console.log('Admin đã tồn tại:', email);
  } else {
    await User.create({
      name: 'Quản trị viên',
      email,
      password_hash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10),
      role: 'admin',
    });
    console.log('Đã tạo admin:', email);
  }
  process.exit(0);
})();
