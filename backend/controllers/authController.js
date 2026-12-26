const jwt = require('jsonwebtoken');
const Employee = require('../models/Employee');

const AUTH_COOKIE_NAME = 'clienttrack_token';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/'
  };
}

function employeeDetails(employee) {
  return {
    id: employee._id,
    name: employee.name,
    email: employee.email
  };
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== 'string' ||
      !EMAIL_PATTERN.test(email.trim()) ||
      typeof password !== 'string' ||
      password.length === 0
    ) {
      return res.status(400).json({
        message: 'Enter a valid email address and password.'
      });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is not configured.');
    }

    const employee = await Employee.findOne({
      email: email.trim().toLowerCase()
    }).select('+password +authVersion');

    if (!employee || !(await employee.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = jwt.sign(
      {
        sub: employee._id.toString(),
        ver: employee.authVersion || 0
      },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.cookie(AUTH_COOKIE_NAME, token, {
      ...getCookieOptions(),
      maxAge: ONE_DAY_MS
    });
    return res.json({ employee: employeeDetails(employee) });
  } catch (error) {
    return next(error);
  }
}

function me(req, res) {
  res.json({ employee: employeeDetails(req.employee) });
}

async function logout(req, res, next) {
  try {
    await Employee.updateOne(
      { _id: req.employee._id },
      { $inc: { authVersion: 1 } }
    );
    res.clearCookie(AUTH_COOKIE_NAME, getCookieOptions());
    return res.json({ message: 'Logged out successfully.' });
  } catch (error) {
    return next(error);
  }
}

module.exports = { login, me, logout, AUTH_COOKIE_NAME };
