const jwt = require('jsonwebtoken');
const { User, Patient, QrCode, AuditLog } = require('../models');
const { validationResult } = require('express-validator');

// Cookie options — httpOnly prevents JS access (XSS protection)
const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'none',                                    // MUST be 'none' for cross-domain requests (Vercel -> Render)
  secure: true,                                        // MUST be true when sameSite is 'none'
  maxAge: 24 * 60 * 60 * 1000,                        // 24 hours in ms
};

/**
 * Generate and set JWT as httpOnly cookie + return sanitized user.
 */
function issueTokenAndRespond(res, user, statusCode = 200, extra = {}) {
  const token = jwt.sign(
    { userId: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );

  res.cookie('token', token, COOKIE_OPTIONS);

  res.status(statusCode).json({
    success: true,
    data: {
      token,
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        role: user.role,
        department: user.department,
        staff_position: user.staff_position || null,
      },
      ...extra,
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/login  — Staff login (email + password)
// ─────────────────────────────────────────────────────────────────────────────
exports.login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    let { email, password } = req.body;
    email = email?.trim()?.toLowerCase();
    password = password?.trim();

    // Map any full surname email variant to the official joy.romero account
    if (email === 'joy.romero-salagubang@pmed-aid.com' || email === 'joy.salagubang@pmed-aid.com') {
      email = 'joy.romero@pmed-aid.com';
    }

    // Map any surname email variant to the official maria.decastro account
    if (email === 'maria.decastro-tebang@pmed-aid.com' || email === 'divina.decastro@pmed-aid.com' || email === 'maria.tebang@pmed-aid.com') {
      email = 'maria.decastro@pmed-aid.com';
    }

    // Fetch user including password field (normally hidden by toJSON)
    const user = await User.scope('withPassword').findOne({ where: { email } });

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'Account has been deactivated.' });
    }

    if (!user.password) {
      return res.status(401).json({
        success: false,
        message: 'This account uses Google Sign-In. Please use the Google button.',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    if (user.role === 'patient') {
      return res.status(403).json({ success: false, message: 'Patient Portal has been removed. Only hospital staff may sign in.' });
    }

    user.last_login = new Date();
    await user.save();
    await AuditLog.create({
      user_id: user.id,
      action: 'login',
      entity_type: 'user',
      entity_id: user.id,
      details: { role: user.role, email: user.email },
      ip_address: req.ip || req.headers['x-forwarded-for'] || '127.0.0.1'
    });
    issueTokenAndRespond(res, user);
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/google  — Google OAuth (patient or staff)
// ─────────────────────────────────────────────────────────────────────────────
exports.googleAuth = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { google_id, email, first_name, last_name } = req.body;

    let user = await User.findOne({ where: { google_id } });

    if (!user) {
      user = await User.findOne({ where: { email } });
      if (user) {
        // Link google_id to existing account
        await user.update({ google_id });
      } else {
        return res.status(403).json({
          success: false,
          message: 'No hospital staff account is associated with this Google email.',
        });
      }
    }

    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'Account has been deactivated.' });
    }

    if (user.role === 'patient') {
      return res.status(403).json({ success: false, message: 'Patient Portal has been removed. Only hospital staff may sign in.' });
    }

    user.last_login = new Date();
    await user.save();
    issueTokenAndRespond(res, user);
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/register  — Create staff user (admin only)
// ─────────────────────────────────────────────────────────────────────────────
exports.register = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { email, password, first_name, last_name, role } = req.body;

    const existing = await User.findOne({ where: { email } });
    if (existing) {
      return res.status(409).json({ success: false, message: 'Email already registered.' });
    }

    const user = await User.create({ email, password, first_name, last_name, role });

    await AuditLog.create({
      user_id: req.user.id,
      action: 'user_registered',
      entity_type: 'user',
      entity_id: user.id,
      details: { role },
      ip_address: req.ip,
    });

    res.status(201).json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/public-register  — Patient self-registration (public)
// ─────────────────────────────────────────────────────────────────────────────
exports.publicRegister = async (req, res) => {
  return res.status(410).json({
    success: false,
    message: 'Patient Portal and self-registration are disabled.',
  });
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/qr-bind  — Disabled (Patient Portal removed)
// ─────────────────────────────────────────────────────────────────────────────
exports.qrBind = async (req, res) => {
  return res.status(410).json({
    success: false,
    message: 'Patient Portal QR binding is disabled.',
  });
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/auth/me  — Return current user from cookie
// ─────────────────────────────────────────────────────────────────────────────
exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.user.id);
    if (!user || user.role === 'patient') {
      return res.status(403).json({ success: false, message: 'Patient Portal has been removed.' });
    }
    res.json({ success: true, data: { user, patientProfile: null } });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/logout  — Clear the httpOnly cookie
// ─────────────────────────────────────────────────────────────────────────────
exports.logout = (req, res) => {
  res.clearCookie('token', {
    httpOnly: true,
    sameSite: 'none',
    secure: true,
  });
  res.json({ success: true, message: 'Logged out successfully.' });
};
