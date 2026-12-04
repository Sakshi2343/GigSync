const { User, StudentProfile, EmployerProfile } = require('../models');
const { signToken } = require('../middleware/auth');
const { ROLES } = require('../config/constants');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/response');

async function register(req, res) {
  const { name, email, password, role, companyName } = req.body;

  const exists = await User.exists({ email });
  if (exists) throw ApiError.conflict('An account with this email already exists.');

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({ name, email, passwordHash, role });

  // Every user gets exactly one profile matching their role.
  try {
    if (role === ROLES.STUDENT) {
      await StudentProfile.create({ user: user._id });
    } else {
      await EmployerProfile.create({ user: user._id, companyName });
    }
  } catch (err) {
    await User.deleteOne({ _id: user._id }); // keep data consistent if profile creation fails
    throw err;
  }

  return created(res, { token: signToken(user), user: user.toPublic() });
}

async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');

  // Same message for "no such user" and "wrong password" so attackers cannot
  // discover which emails are registered.
  const valid = user && user.isActive && (await user.comparePassword(password));
  if (!valid) throw ApiError.unauthorized('Invalid email or password.');

  user.lastLoginAt = new Date();
  await user.save();
  return ok(res, { token: signToken(user), user: user.toPublic() });
}

async function me(req, res) {
  const user = await User.findById(req.user.id);
  if (!user) throw ApiError.notFound('User not found.');
  return ok(res, { user: user.toPublic() });
}

async function changePassword(req, res) {
  const user = await User.findById(req.user.id).select('+passwordHash');
  if (!(await user.comparePassword(req.body.currentPassword))) {
    throw ApiError.badRequest('Current password is incorrect.');
  }
  user.passwordHash = await User.hashPassword(req.body.newPassword);
  await user.save();
  return ok(res, { message: 'Password updated.' });
}

module.exports = { register, login, me, changePassword };
