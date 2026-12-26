const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { errorHandler } = require('../middleware/errorMiddleware');

describe('Central error logging', () => {
  it('returns a generic server error and does not log the raw error message', () => {
    const sensitiveMessage = 'database credential should not be logged';
    let loggedMessage;
    const originalConsoleError = console.error;
    const response = {
      statusCode: 200,
      status(statusCode) {
        this.statusCode = statusCode;
        return this;
      },
      json(payload) {
        this.payload = payload;
        return this;
      }
    };

    console.error = (message) => {
      loggedMessage = message;
    };

    try {
      errorHandler(
        Object.assign(new Error(sensitiveMessage), { code: 'E_TEST' }),
        { method: 'GET', path: '/api/customers' },
        response,
        () => {}
      );
    } finally {
      console.error = originalConsoleError;
    }

    assert.equal(response.statusCode, 500);
    assert.deepEqual(response.payload, {
      message: 'An unexpected server error occurred.'
    });
    assert.doesNotMatch(loggedMessage, new RegExp(sensitiveMessage));
    assert.deepEqual(JSON.parse(loggedMessage), {
      event: 'request_error',
      method: 'GET',
      path: '/api/customers',
      statusCode: 500,
      errorName: 'Error',
      errorCode: 'E_TEST'
    });
  });
});
