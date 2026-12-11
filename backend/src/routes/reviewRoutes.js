const router = require('express').Router();
const c = require('../controllers/reviewController');
const { optionalAuth, requireAuth, requireRole } = require('../middleware/auth');

router.get('/book/:bookId', optionalAuth, c.listByBook);
router.post('/book/:bookId', requireAuth, c.createOrUpdate);
router.delete('/:id', requireAuth, c.remove);
router.patch('/:id/hide', requireAuth, requireRole('admin'), c.hide);

module.exports = router;
