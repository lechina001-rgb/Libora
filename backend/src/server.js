require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.use('/api/covers', express.static(require('path').join(__dirname, '../public/covers')));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/books', require('./routes/bookRoutes'));
app.use('/api/me', require('./routes/meRoutes'));
app.use('/api/reviews', require('./routes/reviewRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));

app.use((req, res) => res.status(404).json({ message: 'Không tìm thấy đường dẫn' }));

app.use((err, req, res, next) => {
  if (err.name === 'CastError') return res.status(400).json({ message: 'Dữ liệu không hợp lệ' });
  if (err.code === 11000) return res.status(409).json({ message: 'Dữ liệu đã tồn tại' });
  console.error(err);
  res.status(500).json({ message: 'Lỗi máy chủ' });
});

const PORT = process.env.PORT || 5000;
connectDB()
  .then(() => app.listen(PORT, () => console.log(`API chạy ở http://localhost:${PORT}`)))
  .catch((e) => { console.error('Không kết nối được DB:', e.message); process.exit(1); });
