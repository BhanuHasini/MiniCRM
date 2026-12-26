const path = require('path');
const { randomBytes, randomUUID } = require('crypto');
const { after, before, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Customer = require('../models/Customer');
const Employee = require('../models/Employee');
const { app } = require('../server');

const testDatabaseName = `clienttrack_test_${Date.now()}_${process.pid}`;
const createdCustomerIds = [];

let server;
let baseUrl;
let authCookie;
let testEmployeeId;
let testEmployeeEmail;
let testEmployeePassword;
let customerId;
let customerName;
let customerEmail;
let firstNoteId;

async function request(
  route,
  { method = 'GET', body, authenticated = true, cookie, origin } = {}
) {
  const headers = {};

  if (cookie !== undefined) {
    headers.Cookie = cookie;
  } else if (authenticated && authCookie) {
    headers.Cookie = authCookie;
  }
  if (origin) headers.Origin = origin;

  const options = { method, headers, redirect: 'manual' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  return fetch(`${baseUrl}${route}`, options);
}

async function responseJson(response) {
  return response.json();
}

describe('Customer API integration tests', { concurrency: false }, () => {
  before(async () => {
    if (!process.env.JWT_SECRET) {
      throw new Error('Set JWT_SECRET in backend/.env before running API tests.');
    }

    await connectDB({ dbName: testDatabaseName });

    if (mongoose.connection.db.databaseName !== testDatabaseName) {
      throw new Error('Test database isolation check failed.');
    }

    server = await new Promise((resolve, reject) => {
      const testServer = app.listen(0, '127.0.0.1', () => resolve(testServer));
      testServer.once('error', reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    testEmployeePassword = randomBytes(18).toString('hex');
    testEmployeeEmail = `api-test-${randomUUID()}@example.invalid`;
    const employee = await Employee.create({
      name: 'ClientTrack API Test Employee',
      email: testEmployeeEmail,
      password: testEmployeePassword
    });
    testEmployeeId = employee._id;

    const loginResponse = await request(
      '/api/auth/login',
      {
        method: 'POST',
        body: {
          email: employee.email,
          password: testEmployeePassword
        },
        authenticated: false
      }
    );

    assert.equal(loginResponse.status, 200);
    authCookie = (loginResponse.headers.get('set-cookie') || '').split(';')[0];
    assert.match(authCookie, /^clienttrack_token=/);
  });

  after(async () => {
    try {
      if (createdCustomerIds.length > 0) {
        await Customer.deleteMany({ _id: { $in: createdCustomerIds } });
      }

      if (testEmployeeId) {
        await Employee.deleteOne({ _id: testEmployeeId });
      }
    } finally {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }

      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
    }
  });

  it('rejects customer requests without authentication', async () => {
    const listResponse = await request('/api/customers', {
      authenticated: false
    });
    assert.equal(listResponse.status, 401);

    const createResponse = await request('/api/customers', {
      method: 'POST',
      body: {},
      authenticated: false
    });
    assert.equal(createResponse.status, 401);

    const notesResponse = await request('/api/customers/not-an-id/notes', {
      authenticated: false
    });
    assert.equal(notesResponse.status, 401);

    const dashboardResponse = await request('/api/dashboard/stats', {
      authenticated: false
    });
    assert.equal(dashboardResponse.status, 401);

    const meResponse = await request('/api/auth/me', { authenticated: false });
    assert.equal(meResponse.status, 401);
  });

  it('rejects invalid credentials, expired tokens, and cross-origin writes', async () => {
    const wrongPasswordResponse = await request('/api/auth/login', {
      method: 'POST',
      body: {
        email: `api-test@example.invalid`,
        password: 'incorrect-password'
      },
      authenticated: false
    });
    assert.equal(wrongPasswordResponse.status, 401);

    const missingEmployeeResponse = await request('/api/auth/login', {
      method: 'POST',
      body: {
        email: `missing-${randomUUID()}@example.invalid`,
        password: testEmployeePassword
      },
      authenticated: false
    });
    assert.equal(missingEmployeeResponse.status, 401);

    const expiredToken = jwt.sign(
      { sub: testEmployeeId.toString(), ver: 0 },
      process.env.JWT_SECRET,
      { expiresIn: -1 }
    );
    const expiredResponse = await request('/api/auth/me', {
      cookie: `clienttrack_token=${expiredToken}`
    });
    assert.equal(expiredResponse.status, 401);

    const crossOriginResponse = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'employee@example.invalid', password: 'not-a-real-password' },
      authenticated: false,
      origin: 'https://attacker.example'
    });
    assert.equal(crossOriginResponse.status, 403);
  });

  it('sets security headers and protects responses from caching', async () => {
    const response = await request('/api/health', { authenticated: false });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  });

  it('sets HttpOnly and SameSite cookie flags and Secure in production', async () => {
    const developmentCookie = (
      await request('/api/auth/login', {
        method: 'POST',
        body: {
          email: testEmployeeEmail,
          password: testEmployeePassword
        },
        authenticated: false
      })
    ).headers.get('set-cookie');

    assert.match(developmentCookie, /HttpOnly/i);
    assert.match(developmentCookie, /SameSite=Lax/i);
    assert.doesNotMatch(developmentCookie, /;\s*Secure/i);

    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const productionResponse = await request('/api/auth/login', {
        method: 'POST',
        body: {
          email: testEmployeeEmail,
          password: testEmployeePassword
        },
        authenticated: false
      });
      assert.match(productionResponse.headers.get('set-cookie'), /;\s*Secure/i);
    } finally {
      if (previousNodeEnv === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousNodeEnv;
      }
    }
  });

  it('returns zero counts and empty recent lists for an empty database', async () => {
    const response = await request('/api/dashboard/stats');
    const result = await responseJson(response);

    assert.equal(response.status, 200);
    assert.deepEqual(result.stats, {
      totalCustomers: 0,
      newLeads: 0,
      contactedLeads: 0,
      convertedLeads: 0,
      lostLeads: 0,
      conversionRate: 0
    });
    assert.deepEqual(result.recentCustomers, []);
    assert.deepEqual(result.recentFollowUps, []);
  });

  it('creates a customer with the default New status', async () => {
    const marker = randomUUID();
    customerName = `ClientTrack API Test ${marker}`;
    customerEmail = `customer-${marker}@example.invalid`;

    const response = await request('/api/customers', {
      method: 'POST',
      body: {
        name: customerName,
        email: customerEmail,
        phone: '+1 (415) 555-0134',
        company: 'Automated Test Company'
      }
    });
    const result = await responseJson(response);

    assert.equal(response.status, 201);
    assert.equal(result.customer.name, customerName);
    assert.equal(result.customer.status, 'New');
    assert.ok(result.customer.createdAt);
    assert.ok(result.customer.updatedAt);

    customerId = result.customer._id;
    createdCustomerIds.push(customerId);
  });

  it('retrieves all customers and retrieves one customer by ID', async () => {
    const listResponse = await request('/api/customers');
    const listResult = await responseJson(listResponse);
    assert.equal(listResponse.status, 200);
    assert.ok(listResult.customers.some((customer) => customer._id === customerId));

    const detailResponse = await request(`/api/customers/${customerId}`);
    const detailResult = await responseJson(detailResponse);
    assert.equal(detailResponse.status, 200);
    assert.equal(detailResult.customer._id, customerId);
  });

  it('updates customer details and lead status', async () => {
    const updatedName = `${customerName} Updated`;
    const detailsResponse = await request(`/api/customers/${customerId}`, {
      method: 'PUT',
      body: { name: updatedName, company: 'Updated Test Company' }
    });
    const detailsResult = await responseJson(detailsResponse);
    assert.equal(detailsResponse.status, 200);
    assert.equal(detailsResult.customer.name, updatedName);
    assert.equal(detailsResult.customer.company, 'Updated Test Company');

    const statusResponse = await request(`/api/customers/${customerId}`, {
      method: 'PUT',
      body: { status: 'Contacted' }
    });
    const statusResult = await responseJson(statusResponse);
    assert.equal(statusResponse.status, 200);
    assert.equal(statusResult.customer.status, 'Contacted');
    customerName = updatedName;
  });

  it('creates and retrieves multiple follow-up notes', async () => {
    const followUpDate = '2027-01-10';
    const firstResponse = await request(`/api/customers/${customerId}/notes`, {
      method: 'POST',
      body: {
        description: 'Discussed the initial proposal.',
        followUpDate
      }
    });
    const firstResult = await responseJson(firstResponse);

    assert.equal(firstResponse.status, 201);
    assert.equal(firstResult.customerId, customerId);
    assert.equal(firstResult.note.description, 'Discussed the initial proposal.');
    assert.match(firstResult.note.followUpDate, /^2027-01-10T/);
    assert.ok(firstResult.note.createdAt);
    firstNoteId = firstResult.note._id;

    const secondResponse = await request(`/api/customers/${customerId}/notes`, {
      method: 'POST',
      body: { description: 'Follow-up date is not required.' }
    });
    const secondResult = await responseJson(secondResponse);
    assert.equal(secondResponse.status, 201);
    assert.equal(secondResult.note.followUpDate, null);

    const listResponse = await request(`/api/customers/${customerId}/notes`);
    const listResult = await responseJson(listResponse);
    assert.equal(listResponse.status, 200);
    assert.equal(listResult.notes.length, 2);
    assert.equal(listResult.notes[0]._id, firstNoteId);
  });

  it('updates and deletes an individual follow-up note', async () => {
    const updateResponse = await request(
      `/api/customers/${customerId}/notes/${firstNoteId}`,
      {
        method: 'PUT',
        body: {
          description: 'Proposal follow-up scheduled.',
          followUpDate: '2027-02-14T10:30:00.000Z'
        }
      }
    );
    const updateResult = await responseJson(updateResponse);
    assert.equal(updateResponse.status, 200);
    assert.equal(updateResult.note.description, 'Proposal follow-up scheduled.');
    assert.equal(updateResult.note.followUpDate, '2027-02-14T10:30:00.000Z');

    const deleteResponse = await request(
      `/api/customers/${customerId}/notes/${firstNoteId}`,
      { method: 'DELETE' }
    );
    assert.equal(deleteResponse.status, 200);

    const listResponse = await request(`/api/customers/${customerId}/notes`);
    const listResult = await responseJson(listResponse);
    assert.equal(listResult.notes.length, 1);
    assert.ok(listResult.notes.every((note) => note._id !== firstNoteId));
  });

  it('searches by name and filters by status', async () => {
    const searchResponse = await request(
      `/api/customers?search=${encodeURIComponent(customerName)}`
    );
    const searchResult = await responseJson(searchResponse);
    assert.equal(searchResponse.status, 200);
    assert.ok(searchResult.customers.some((customer) => customer._id === customerId));

    const emailSearchResponse = await request(
      `/api/customers?search=${encodeURIComponent(customerEmail)}`
    );
    const emailSearchResult = await responseJson(emailSearchResponse);
    assert.ok(
      emailSearchResult.customers.some((customer) => customer._id === customerId)
    );

    const companySearchResponse = await request(
      `/api/customers?search=${encodeURIComponent('Updated Test Company')}`
    );
    const companySearchResult = await responseJson(companySearchResponse);
    assert.ok(
      companySearchResult.customers.some((customer) => customer._id === customerId)
    );

    const filterResponse = await request('/api/customers?status=Contacted');
    const filterResult = await responseJson(filterResponse);
    assert.equal(filterResponse.status, 200);
    assert.ok(filterResult.customers.some((customer) => customer._id === customerId));

    const combinedResponse = await request(
      `/api/customers?search=${encodeURIComponent(customerName)}&status=Contacted`
    );
    const combinedResult = await responseJson(combinedResponse);
    assert.equal(combinedResponse.status, 200);
    assert.deepEqual(
      combinedResult.customers.map((customer) => customer._id),
      [customerId]
    );
  });

  it('paginates customer results and validates pagination parameters', async () => {
    const marker = randomUUID();
    const fixtureIds = [];

    try {
      for (let index = 0; index < 27; index += 1) {
        const response = await request('/api/customers', {
          method: 'POST',
          body: {
            name: `Pagination ${marker} ${index}`,
            email: `pagination-${marker}-${index}@example.invalid`,
            phone: `415555${String(index).padStart(4, '0')}`,
            status: index % 3 === 0 ? 'Lost' : 'New'
          }
        });
        assert.equal(response.status, 201);
        fixtureIds.push((await responseJson(response)).customer._id);
      }

      const firstPageResponse = await request('/api/customers?page=1&limit=10');
      const firstPage = await responseJson(firstPageResponse);
      assert.equal(firstPageResponse.status, 200);
      assert.equal(firstPage.customers.length, 10);
      assert.equal(firstPage.pagination.page, 1);
      assert.equal(firstPage.pagination.limit, 10);
      assert.equal(firstPage.pagination.totalCustomers, 28);
      assert.equal(firstPage.pagination.totalPages, 3);

      const lastPageResponse = await request('/api/customers?page=99&limit=10');
      const lastPage = await responseJson(lastPageResponse);
      assert.equal(lastPage.pagination.page, 3);
      assert.equal(lastPage.customers.length, 8);

      const filteredResponse = await request(
        `/api/customers?search=${encodeURIComponent(`Pagination ${marker}`)}&status=Lost&page=1&limit=5`
      );
      const filtered = await responseJson(filteredResponse);
      assert.equal(filtered.pagination.totalCustomers, 9);
      assert.equal(filtered.customers.length, 5);
      assert.ok(filtered.customers.every((customer) => customer.status === 'Lost'));

      for (const invalidQuery of ['?page=0', '?page=abc', '?limit=101', '?limit=1.5']) {
        const invalidResponse = await request(`/api/customers${invalidQuery}`);
        assert.equal(invalidResponse.status, 400);
      }
    } finally {
      if (fixtureIds.length > 0) {
        await Customer.deleteMany({ _id: { $in: fixtureIds } });
      }
    }
  });

  it('returns live lead statistics and the five most recent customers and follow-ups', async () => {
    const marker = randomUUID();
    const fixtureCustomers = [
      { name: `Dashboard ${marker} 1`, status: 'New' },
      { name: `Dashboard ${marker} 2`, status: 'Contacted' },
      { name: `Dashboard ${marker} 3`, status: 'Converted' },
      { name: `Dashboard ${marker} 4`, status: 'Lost' },
      { name: `Dashboard ${marker} 5`, status: 'New' },
      { name: `Dashboard ${marker} 6`, status: 'Converted' }
    ];
    const createdFixtureIds = [];
    const createdNoteIds = [];

    for (let index = 0; index < fixtureCustomers.length; index += 1) {
      const fixture = fixtureCustomers[index];
      const createResponse = await request('/api/customers', {
        method: 'POST',
        body: {
          ...fixture,
          email: `dashboard-${marker}-${index}@example.invalid`,
          phone: `41555501${String(index).padStart(2, '0')}`
        }
      });
      const createResult = await responseJson(createResponse);
      assert.equal(createResponse.status, 201);

      const fixtureId = createResult.customer._id;
      createdFixtureIds.push(fixtureId);
      createdCustomerIds.push(fixtureId);

      const noteResponse = await request(`/api/customers/${fixtureId}/notes`, {
        method: 'POST',
        body: {
          description: `Dashboard follow-up ${index + 1}`,
          ...(index % 2 === 1 ? { followUpDate: '2027-03-10' } : {})
        }
      });
      const noteResult = await responseJson(noteResponse);
      assert.equal(noteResponse.status, 201);
      createdNoteIds.push(noteResult.note._id);
    }

    const response = await request('/api/dashboard/stats');
    const result = await responseJson(response);

    assert.equal(response.status, 200);
    assert.deepEqual(result.stats, {
      totalCustomers: 7,
      newLeads: 2,
      contactedLeads: 2,
      convertedLeads: 2,
      lostLeads: 1,
      conversionRate: 28.57
    });
    assert.equal(result.recentCustomers.length, 5);
    assert.ok(
      result.recentCustomers.every((customer) =>
        createdFixtureIds.slice(1).includes(customer._id)
      )
    );
    assert.equal(result.recentFollowUps.length, 5);
    assert.deepEqual(
      result.recentFollowUps.map((note) => note._id),
      createdNoteIds.slice(1).reverse()
    );
    assert.equal(result.recentFollowUps[0].customerName, fixtureCustomers[5].name);
    assert.ok(result.recentFollowUps[0].customerId);
    assert.ok(result.recentFollowUps[0].createdAt);
    assert.equal(typeof result.recentFollowUps[0].followUpDate, 'string');
    assert.equal(result.recentFollowUps[1].followUpDate, null);
  });

  it('rejects invalid customer input', async () => {
    const invalidCustomers = [
      { name: 'Missing phone', email: 'missing@example.invalid' },
      { name: 'Invalid email', email: 'not-an-email', phone: '415-555-0100' },
      { name: 'Invalid phone', email: 'phone@example.invalid', phone: 'not-a-phone' },
      {
        name: 'Invalid status',
        email: 'status@example.invalid',
        phone: '415-555-0100',
        status: 'Pending'
      },
      {
        name: 'Unexpected field',
        email: 'extra@example.invalid',
        phone: '415-555-0100',
        notes: []
      }
    ];

    for (const customer of invalidCustomers) {
      const response = await request('/api/customers', {
        method: 'POST',
        body: customer
      });
      assert.equal(response.status, 400);
    }

    const invalidUpdate = await request(`/api/customers/${customerId}`, {
      method: 'PUT',
      body: { status: 'Pending' }
    });
    assert.equal(invalidUpdate.status, 400);
  });

  it('rejects invalid follow-up note input', async () => {
    const missingDescription = await request(
      `/api/customers/${customerId}/notes`,
      { method: 'POST', body: {} }
    );
    assert.equal(missingDescription.status, 400);

    const invalidDate = await request(`/api/customers/${customerId}/notes`, {
      method: 'POST',
      body: { description: 'Invalid date test.', followUpDate: 'not-a-date' }
    });
    assert.equal(invalidDate.status, 400);

    const unexpectedField = await request(
      `/api/customers/${customerId}/notes`,
      { method: 'POST', body: { description: 'Unexpected field.', employeeId: '123' } }
    );
    assert.equal(unexpectedField.status, 400);

    const invalidNoteId = await request(
      `/api/customers/${customerId}/notes/not-a-note`,
      { method: 'PUT', body: { description: 'Rejected.' } }
    );
    assert.equal(invalidNoteId.status, 400);
  });

  it('rejects invalid and missing customer IDs', async () => {
    const invalidIdResponse = await request('/api/customers/not-an-id');
    assert.equal(invalidIdResponse.status, 400);

    const missingId = new mongoose.Types.ObjectId().toString();
    const missingResponse = await request(`/api/customers/${missingId}`);
    assert.equal(missingResponse.status, 404);
  });

  it('deletes the customer', async () => {
    const deleteResponse = await request(`/api/customers/${customerId}`, {
      method: 'DELETE'
    });
    const deleteResult = await responseJson(deleteResponse);
    assert.equal(deleteResponse.status, 200);
    assert.equal(deleteResult.customerId, customerId);

    const missingResponse = await request(`/api/customers/${customerId}`);
    assert.equal(missingResponse.status, 404);
  });

  it('revokes the active JWT on logout and rejects replayed cookies', async () => {
    const logoutResponse = await request('/api/auth/logout', { method: 'POST' });
    assert.equal(logoutResponse.status, 200);
    assert.match(logoutResponse.headers.get('set-cookie'), /clienttrack_token=;/i);
    assert.match(logoutResponse.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/i);

    const replayResponse = await request('/api/auth/me', { cookie: authCookie });
    assert.equal(replayResponse.status, 401);
    const privateApiResponse = await request('/api/customers', {
      cookie: authCookie
    });
    assert.equal(privateApiResponse.status, 401);

    const loginAgainResponse = await request('/api/auth/login', {
      method: 'POST',
      body: { email: testEmployeeEmail, password: testEmployeePassword },
      authenticated: false
    });
    assert.equal(loginAgainResponse.status, 200);
    const newCookie = (loginAgainResponse.headers.get('set-cookie') || '').split(';')[0];
    const meResponse = await request('/api/auth/me', { cookie: newCookie });
    assert.equal(meResponse.status, 200);
  });
});
