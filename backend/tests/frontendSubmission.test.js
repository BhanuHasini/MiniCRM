const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const frontendPath = path.join(__dirname, '..', '..', 'frontend', 'js');

class FakeElement {
  constructor() {
    this.handlers = {};
    this.disabled = false;
    this.hidden = false;
    this.value = '';
    this.classList = { add() {}, remove() {}, toggle() {} };
  }

  addEventListener(eventName, handler) {
    this.handlers[eventName] = handler;
  }

  querySelector() {
    return new FakeElement();
  }

  querySelectorAll() {
    return [];
  }

  closest() {
    return new FakeElement();
  }

  append() {}

  replaceChildren() {}

  setAttribute() {}

  showModal() {}

  close() {}
}

function createDocument() {
  const elements = new Map();
  return {
    querySelector(selector) {
      if (!elements.has(selector)) {
        elements.set(selector, new FakeElement());
      }
      return elements.get(selector);
    },
    querySelectorAll() {
      return [];
    },
    createElement() {
      return new FakeElement();
    },
    createDocumentFragment() {
      return new FakeElement();
    },
    addEventListener() {},
    getElement(selector) {
      return this.querySelector(selector);
    }
  };
}

describe('Frontend duplicate-submission guards', () => {
  it('sends only one login request while the first submission is pending', async () => {
    const document = createDocument();
    const loginButton = document.getElement('#login-button');
    let resolveLogin;
    let requests = 0;
    const window = {
      location: { search: '', assign() {} },
      ClientTrackApi: {
        request() {
          requests += 1;
          return new Promise((resolve) => {
            resolveLogin = resolve;
          });
        }
      }
    };

    class FormDataStub {
      get(name) {
        return name === 'email' ? 'employee@example.invalid' : 'valid-password';
      }
    }

    const context = {
      document,
      window,
      FormData: FormDataStub,
      URLSearchParams,
      Date
    };
    vm.runInNewContext(
      fs.readFileSync(path.join(frontendPath, 'login.js'), 'utf8'),
      context
    );

    const submit = document.getElement('#login-form').handlers.submit;
    const event = { preventDefault() {} };
    const firstSubmission = submit(event);
    await submit(event);

    assert.equal(requests, 1);
    assert.equal(loginButton.disabled, true);
    resolveLogin({});
    await firstSubmission;
  });

  it('sends only one customer creation while the first submission is pending', async () => {
    const document = createDocument();
    const saveButton = document.getElement('#save-customer-button');
    let resolveCreate;
    let createRequests = 0;
    const window = {
      setTimeout,
      clearTimeout,
      confirm() { return true; },
      ClientTrackApp: {
        ready: new Promise(() => {}),
        showMessage() {}
      },
      ClientTrackApi: {
        request(url, options = {}) {
          if (options.method === 'POST') {
            createRequests += 1;
            return new Promise((resolve) => {
              resolveCreate = resolve;
            });
          }
          return Promise.resolve({
            customers: [],
            pagination: {
              page: 1,
              limit: 25,
              totalCustomers: 0,
              totalPages: 0
            }
          });
        }
      }
    };

    class FormDataStub {
      get(name) {
        const values = {
          id: '',
          name: 'Test Customer',
          email: 'test@example.invalid',
          phone: '4155550100',
          company: '',
          service: '',
          status: 'New'
        };
        return values[name];
      }
    }

    vm.runInNewContext(
      fs.readFileSync(path.join(frontendPath, 'customers.js'), 'utf8'),
      { document, window, FormData: FormDataStub, URLSearchParams, Date }
    );

    const submit = document.getElement('#customer-form').handlers.submit;
    const event = { preventDefault() {} };
    const firstSubmission = submit(event);
    await submit(event);

    assert.equal(createRequests, 1);
    assert.equal(saveButton.disabled, true);
    resolveCreate({});
    await firstSubmission;
  });
});
