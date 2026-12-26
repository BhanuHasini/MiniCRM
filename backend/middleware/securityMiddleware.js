function securityHeaders(req, res, next) {
  res.set({
    'Content-Security-Policy': [
      "default-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data:"
    ].join('; '),
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY'
  });

  if (req.path.startsWith('/api/')) {
    res.set('Cache-Control', 'no-store');
  }

  return next();
}

function csrfProtection(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const origin = req.get('Origin');
  if (!origin) {
    return next();
  }

  try {
    const originUrl = new URL(origin);
    const requestHost = req.get('host');
    if (
      !['http:', 'https:'].includes(originUrl.protocol) ||
      originUrl.host !== requestHost
    ) {
      return res.status(403).json({ message: 'Cross-origin request rejected.' });
    }
  } catch (error) {
    return res.status(403).json({ message: 'Cross-origin request rejected.' });
  }

  return next();
}

module.exports = { securityHeaders, csrfProtection };
