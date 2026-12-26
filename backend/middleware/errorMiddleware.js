function notFound(req, res, next) {
  res.status(404);
  next(new Error(`Route not found: ${req.method} ${req.originalUrl}`));
}

function errorHandler(err, req, res, next) {
  const statusCode =
    err.statusCode ||
    err.status ||
    (res.statusCode >= 400 ? res.statusCode : 500);

  res.status(statusCode).json({
    message:
      statusCode >= 500
        ? 'An unexpected server error occurred.'
        : err.message || 'The request could not be completed.'
  });

  if (statusCode >= 500) {
    console.error(
      JSON.stringify({
        event: 'request_error',
        method: req.method,
        path: req.path,
        statusCode,
        errorName: err.name || 'Error',
        ...(typeof err.code === 'string' || typeof err.code === 'number'
          ? { errorCode: err.code }
          : {})
      })
    );
  }
}

module.exports = { notFound, errorHandler };
