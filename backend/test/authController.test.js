const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const User = require('../src/models/User');
const { updateMe, updatePassword } = require('../src/controllers/authController');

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

function mockUserLookup(t, user) {
  const originalFindById = User.findById;
  User.findById = () => ({ select: async () => user });
  t.after(() => {
    User.findById = originalFindById;
  });
}

test('profile updates ignore email changes and trim the display name', async () => {
  const user = {
    _id: 'user-id',
    name: 'Old name',
    email: 'reader@example.com',
    role: 'user',
    favorite_genres: [],
    async save() {},
  };
  const res = response();

  await updateMe({
    user,
    body: { name: '  New name  ', email: 'changed@example.com', favorite_genres: ['Fantasy'] },
  }, res);

  assert.equal(user.name, 'New name');
  assert.equal(user.email, 'reader@example.com');
  assert.equal(res.body.email, 'reader@example.com');
});

test('password update rejects an incorrect current password', async (t) => {
  const passwordHash = await bcrypt.hash('correct-password', 4);
  let saved = false;
  const user = {
    password_hash: passwordHash,
    async save() {
      saved = true;
    },
  };
  mockUserLookup(t, user);
  const res = response();

  await updatePassword({
    user: { _id: 'user-id' },
    body: { currentPassword: 'wrong-password', newPassword: 'new-password' },
  }, res);

  assert.equal(res.statusCode, 400);
  assert.equal(saved, false);
  assert.equal(user.password_hash, passwordHash);
});

test('password update stores the new password hash after verifying the current one', async (t) => {
  const user = {
    password_hash: await bcrypt.hash('current-password', 4),
    async save() {},
  };
  mockUserLookup(t, user);
  const res = response();

  await updatePassword({
    user: { _id: 'user-id' },
    body: { currentPassword: 'current-password', newPassword: 'new-password' },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(await bcrypt.compare('new-password', user.password_hash), true);
  assert.equal(res.body.message, 'Mật khẩu đã được cập nhật');
});
