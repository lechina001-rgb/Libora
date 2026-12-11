const router = require('express').Router();
const c = require('../controllers/bookController');
const { optionalAuth } = require('../middleware/auth');

router.get('/', c.list);
router.get('/meta/genres', c.genres);            // phải đặt trước '/:id'
router.get('/:id', c.detail);
router.get('/:id/chapters', c.listChapters);
router.get('/:id/chapters/:n', optionalAuth, c.readChapter);
router.get('/:id/pages/:n', optionalAuth, c.readPage);
router.get('/:id/similar', c.similar);

module.exports = router;
