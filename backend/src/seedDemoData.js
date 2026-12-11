require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');
const Book = require('./models/Book');
const Review = require('./models/Review');

const demoUsers = [
  { name: 'Độc giả mẫu 01', email: 'demo.reader.01@example.test', favorite_genres: ['Tình cảm - Lãng mạn', 'Tâm lý - Suy ngẫm'] },
  { name: 'Độc giả mẫu 02', email: 'demo.reader.02@example.test', favorite_genres: ['Kiếm hiệp - Tiên hiệp', 'Phiêu lưu - Viễn tưởng'] },
  { name: 'Độc giả mẫu 03', email: 'demo.reader.03@example.test', favorite_genres: ['Trinh thám - Kinh dị', 'Hồi ký - Nhân vật - Biên khảo'] },
  { name: 'Độc giả mẫu 04', email: 'demo.reader.04@example.test', favorite_genres: ['Thiếu nhi - Teen', 'Tình cảm - Lãng mạn'] },
  { name: 'Độc giả mẫu 05', email: 'demo.reader.05@example.test', favorite_genres: ['Lịch sử - Cổ tích - Văn học cổ'] },
  { name: 'Độc giả mẫu 06', email: 'demo.reader.06@example.test', favorite_genres: ['Hài hước', 'Tâm lý - Suy ngẫm'] },
  { name: 'Độc giả mẫu 07', email: 'demo.reader.07@example.test', favorite_genres: ['Kịch - Thơ', 'Hồi ký - Nhân vật - Biên khảo'] },
  { name: 'Độc giả mẫu 08', email: 'demo.reader.08@example.test', favorite_genres: ['Kiến thức', 'Lịch sử - Cổ tích - Văn học cổ'] },
  { name: 'Độc giả mẫu 09', email: 'demo.reader.09@example.test', favorite_genres: ['Phiêu lưu - Viễn tưởng', 'Trinh thám - Kinh dị'] },
  { name: 'Độc giả mẫu 10', email: 'demo.reader.10@example.test', favorite_genres: ['Tình cảm - Lãng mạn', 'Hài hước'] },
];

const demoComments = [
  'Nhịp truyện dễ theo dõi, phù hợp để đọc thư giãn.',
  'Nhân vật được xây dựng thú vị, có nhiều chi tiết đáng nhớ.',
  'Cách kể chuyện lôi cuốn, mình muốn đọc tiếp.',
  'Nội dung gợi nhiều suy nghĩ sau khi đọc.',
  'Một câu chuyện nhẹ nhàng với thông điệp tích cực.',
  'Phần mở đầu hấp dẫn và tạo được không khí riêng.',
  'Có nhiều đoạn giàu cảm xúc, rất hợp gu đọc của mình.',
  'Bố cục rõ ràng, dễ đọc và dễ theo dõi.',
  'Ý tưởng mới mẻ, có vài tình tiết bất ngờ.',
  'Cuốn sách mang lại trải nghiệm đọc thú vị.',
];

function getMongoHosts(uri) {
  const match = uri.match(/^mongodb(?:\+srv)?:\/\/([^/?#]+)/i);
  if (!match) {
    throw new Error('MONGO_URI phải bắt đầu bằng mongodb:// hoặc mongodb+srv://.');
  }

  const authority = match[1];
  const hostList = authority.slice(authority.lastIndexOf('@') + 1);
  const hosts = hostList.split(',').map((hostAndPort) => {
    if (hostAndPort.startsWith('[')) {
      const closingBracket = hostAndPort.indexOf(']');
      return closingBracket > 0
        ? hostAndPort.slice(1, closingBracket).toLowerCase()
        : '';
    }

    return hostAndPort.split(':', 1)[0].toLowerCase();
  });

  if (!hosts.length || hosts.some((host) => !host)) {
    throw new Error('MONGO_URI không chứa hostname hợp lệ.');
  }
  return hosts;
}

function assertSafeToSeed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Không chạy dữ liệu demo khi NODE_ENV=production.');
  }
  if (process.env.SEED_DEMO_DATA !== '1') {
    throw new Error('Đặt SEED_DEMO_DATA=1 để xác nhận chạy seed dữ liệu demo.');
  }
  if (!process.env.MONGO_URI) {
    throw new Error('Thiếu MONGO_URI trong .env.');
  }
  if (!process.env.DEMO_USER_PASSWORD || process.env.DEMO_USER_PASSWORD.length < 12) {
    throw new Error('Đặt DEMO_USER_PASSWORD dài ít nhất 12 ký tự trong .env.');
  }

  const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
  const hosts = getMongoHosts(process.env.MONGO_URI);
  if (hosts.some((host) => !localHosts.has(host)) && process.env.ALLOW_REMOTE_DEMO_SEED !== '1') {
    throw new Error('MONGO_URI trỏ tới máy chủ từ xa. Chỉ bật ALLOW_REMOTE_DEMO_SEED=1 cho cluster dev/test riêng.');
  }
}

function safeErrorMessage(error) {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/(mongodb(?:\+srv)?:\/\/)[^\s@]+@/gi, '$1[credentials-redacted]@');
}

async function seedDemoUsers() {
  const emails = demoUsers.map((user) => user.email);
  const existingUsers = await User.find({ email: { $in: emails } });
  const usersByEmail = new Map(existingUsers.map((user) => [user.email, user]));
  const passwordHash = await bcrypt.hash(process.env.DEMO_USER_PASSWORD, 10);
  const seededUsers = [];

  for (const demoUser of demoUsers) {
    const existingUser = usersByEmail.get(demoUser.email);
    if (existingUser) {
      existingUser.name = demoUser.name;
      existingUser.favorite_genres = demoUser.favorite_genres;
      existingUser.role = 'user';
      existingUser.is_active = true;
      await existingUser.save();
      seededUsers.push(existingUser);
    } else {
      const createdUser = await User.create({
        ...demoUser,
        password_hash: passwordHash,
        role: 'user',
      });
      seededUsers.push(createdUser);
    }
  }

  return seededUsers;
}

async function updateBookRatings(bookIds) {
  const aggregates = await Review.aggregate([
    { $match: { book_id: { $in: bookIds }, is_hidden: false } },
    { $group: { _id: '$book_id', average: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  const ratingsByBookId = new Map(aggregates.map((item) => [String(item._id), item]));

  await Promise.all(bookIds.map((bookId) => {
    const aggregate = ratingsByBookId.get(String(bookId));
    return Book.updateOne(
      { _id: bookId },
      {
        rating_avg: aggregate ? Math.round(aggregate.average * 10) / 10 : 0,
        rating_count: aggregate ? aggregate.count : 0,
      },
    );
  }));
}

async function seedDemoReviews(users, books) {
  const targetBooks = books.slice(0, 10);
  const reviewCount = Math.min(30, users.length * targetBooks.length);
  const reviewsPerBook = Math.ceil(reviewCount / targetBooks.length);
  const ratings = [5, 4, 5, 4, 3, 5, 4, 4, 5, 3];
  const affectedBookIds = new Set();
  let createdOrUpdated = 0;

  for (let bookIndex = 0; bookIndex < targetBooks.length && createdOrUpdated < reviewCount; bookIndex += 1) {
    const book = targetBooks[bookIndex];
    for (let offset = 0; offset < reviewsPerBook && createdOrUpdated < reviewCount; offset += 1) {
      const userIndex = (bookIndex * reviewsPerBook + offset) % users.length;
      const user = users[userIndex];
      await Review.updateOne(
        { user_id: user._id, book_id: book._id },
        {
          rating: ratings[createdOrUpdated % ratings.length],
          comment: `[Đánh giá mẫu] ${demoComments[createdOrUpdated % demoComments.length]}`,
          is_hidden: false,
        },
        { upsert: true, runValidators: true },
      );
      affectedBookIds.add(book._id);
      createdOrUpdated += 1;
    }
  }

  const bookIds = [...affectedBookIds];
  await updateBookRatings(bookIds);
  return createdOrUpdated;
}

async function main() {
  assertSafeToSeed();
  await mongoose.connect(process.env.MONGO_URI);

  try {
    const books = await Book.find().sort({ createdAt: 1, _id: 1 }).select('_id').lean();
    if (!books.length) {
      throw new Error('Chưa có sách trong database; hãy thêm sách trước khi tạo đánh giá mẫu.');
    }

    const users = await seedDemoUsers();
    const reviewCount = await seedDemoReviews(users, books);
    console.log(`Đã tạo/cập nhật ${users.length} tài khoản demo và ${reviewCount} đánh giá mẫu.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error('Không thể tạo dữ liệu demo:', safeErrorMessage(error));
  process.exitCode = 1;
});
