const router = require('express').Router();
const multer = require('multer');
const c = require('../controllers/adminController');
const { requireAuth, requireRole } = require('../middleware/auth');

const uploadBookText = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 10, fieldSize: 1024 * 1024 },
});

function handleBookTextUpload(req, res, next) {
  uploadBookText.single('contentFile')(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? 'Tệp nội dung không được vượt quá 10 MB'
        : 'Chỉ tải lên một tệp nội dung .txt';
      return res.status(status).json({ message });
    }
    return next(error);
  });
}

router.use(requireAuth, requireRole('admin'));

router.get('/stats', c.stats);
router.get('/users', c.listUsers);
router.get('/books', c.listBooks);
router.patch('/users/:id/active', c.setActive);
router.post('/books', handleBookTextUpload, c.createBook);
router.patch('/books/:id', c.updateBook);
router.delete('/books/:id', c.deleteBook);
router.get('/reviews', c.listReviews);

module.exports = router;
