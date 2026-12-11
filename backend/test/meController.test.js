const test = require('node:test');
const assert = require('node:assert/strict');
const ReadingProgress = require('../src/models/ReadingProgress');
const { removeProgress } = require('../src/controllers/meController');

function response() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('removes only the authenticated user progress for the selected book', async (t) => {
  const originalDeleteOne = ReadingProgress.deleteOne;
  let filter;
  ReadingProgress.deleteOne = async (value) => {
    filter = value;
    return { deletedCount: 1 };
  };
  t.after(() => {
    ReadingProgress.deleteOne = originalDeleteOne;
  });
  const res = response();

  await removeProgress({
    params: { bookId: '507f1f77bcf86cd799439011' },
    user: { _id: 'reader-id' },
  }, res);

  assert.deepEqual(filter, {
    user_id: 'reader-id',
    book_id: '507f1f77bcf86cd799439011',
  });
  assert.equal(res.body.removed, true);
});
