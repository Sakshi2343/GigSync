/**
 * Authentication & role-based authorisation.
 *
 * authenticate: reads "Authorization: Bearer <jwt>", verifies it and loads the user.
 * authorize(...roles): allows the request only if req.user.role is in the list.
 */
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');

function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

async function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw ApiError.unauthorized('Please log in to continue.');
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw ApiError.unauthorized('Your session has expired or is invalid. Please log in again.');
  }

  // Always re-load the user so a deleted/deactivated account cannot keep using an old token.
  const user = await User.findById(payload.sub).select('name email role isActive').lean();
  if (!user || !user.isActive) {
    throw ApiError.unauthorized('Account not found or disabled.');
  }

  req.user = { id: String(user._id), name: user.name, email: user.email, role: user.role };
  next();
}

function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden(`This action is only available to ${roles.join(' / ')} accounts.`));
    }
    return next();
  };
}

module.exports = { authenticate, authorize, signToken };
