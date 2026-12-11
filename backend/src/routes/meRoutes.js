const router = require('express').Router();
const c = require('../controllers/meController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/favorites', c.listFavorites);
router.get('/favorites/ids', c.favoriteIds);
router.post('/favorites/:bookId', c.addFavorite);
router.delete('/favorites/:bookId', c.removeFavorite);

router.get('/progress', c.listProgress);
router.get('/progress/:bookId', c.getProgress);
router.put('/progress/:bookId', c.saveProgress);
router.delete('/progress/:bookId', c.removeProgress);

router.get('/highlights/:bookId/:locationType/:locationNumber', c.listHighlights);
router.post('/highlights', c.createHighlight);
router.delete('/highlights/:highlightId', c.removeHighlight);

router.get('/recommendations', c.recommendations);

module.exports = router;
