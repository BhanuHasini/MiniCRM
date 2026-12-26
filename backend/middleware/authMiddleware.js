const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Employee = require('../models/Employee');

async function getAuthenticatedEmployee(req) {
  const token = req.cookies && req.cookies.clienttrack_token;

  if (!token || !process.env.JWT_SECRET) {
    return null;
  }

  let payload;

  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return null;
    }
    throw error;
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.sub !== 'string' ||
    !mongoose.Types.ObjectId.isValid(payload.sub)
  ) {
    return null;
  }

  const employee = await Employee.findById(payload.sub)
    .select('_id name email +authVersion');

  if (!employee || (payload.ver ?? 0) !== employee.authVersion) {
    return null;
  }

  return employee;
}

async function authenticate(req, res, next) {
  try {
    const employee = await getAuthenticatedEmployee(req);

    if (!employee) {
      return res.status(401).json({ message: 'Authentication required.' });
    }

    req.employee = employee;
    return next();
  } catch (error) {
    return next(error);
  }
}

async function requirePageAuth(req, res, next) {
  try {
    const employee = await getAuthenticatedEmployee(req);

    if (!employee) {
      return res.redirect('/login.html');
    }

    req.employee = employee;
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = { authenticate, requirePageAuth };
