const customerTableBody = document.querySelector('#customer-table-body');
const customerCount = document.querySelector('#customer-count');
const customerPage = document.querySelector('#customer-page');
const previousPageButton = document.querySelector('#previous-page');
const nextPageButton = document.querySelector('#next-page');
const searchInput = document.querySelector('#customer-search');
const statusFilter = document.querySelector('#status-filter');
const clearFiltersButton = document.querySelector('#clear-filters');
const customerDialog = document.querySelector('#customer-dialog');
const customerForm = document.querySelector('#customer-form');
const customerFormError = document.querySelector('#customer-form-error');
const customerSaveButton = document.querySelector('#save-customer-button');
const detailsDialog = document.querySelector('#details-dialog');
const detailStatus = document.querySelector('#detail-status');
const detailsError = document.querySelector('#details-error');
const notesList = document.querySelector('#notes-list');
const noteDialog = document.querySelector('#note-dialog');
const noteForm = document.querySelector('#note-form');
const noteFormError = document.querySelector('#note-form-error');
const noteSaveButton = document.querySelector('#save-note-button');

const state = {
  customers: [],
  pagination: { page: 1, limit: 25, totalCustomers: 0, totalPages: 0 },
  page: 1,
  activeCustomer: null,
  notes: [],
  editingNoteId: null
};

let searchTimer;

function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function formatDate(value, includeTime = false) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, includeTime
    ? { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { month: 'short', day: 'numeric', year: 'numeric' });
}

function getInitials(name) {
  return String(name || 'Customer')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

function setInlineMessage(element, text) {
  element.textContent = text;
  element.hidden = !text;
}

function makeStatusSelect(customer) {
  const select = createElement('select', 'status-select');
  select.dataset.action = 'status';
  select.dataset.id = customer._id;
  select.setAttribute('aria-label', `Lead status for ${customer.name}`);

  ['New', 'Contacted', 'Converted', 'Lost'].forEach((status) => {
    const option = createElement('option', '', status);
    option.value = status;
    select.append(option);
  });
  select.value = customer.status;
  return select;
}

function makeActionButton(action, label, symbol, extraClass = '', id = '') {
  const button = createElement('button', `row-action ${extraClass}`.trim(), symbol);
  button.type = 'button';
  button.dataset.action = action;
  if (id) button.dataset.id = id;
  button.title = label;
  button.setAttribute('aria-label', label);
  return button;
}

function renderCustomers(customers, pagination) {
  customerCount.textContent = `${pagination.totalCustomers} ${pagination.totalCustomers === 1 ? 'customer' : 'customers'}`;
  const pageCount = Math.max(pagination.totalPages, 1);
  customerPage.textContent = `Page ${pagination.page} of ${pageCount}`;
  previousPageButton.disabled = pagination.page <= 1;
  nextPageButton.disabled = pagination.page >= pagination.totalPages;
  previousPageButton.closest('.table-pagination').hidden = pagination.totalPages <= 1;
  clearFiltersButton.hidden = !searchInput.value.trim() && !statusFilter.value;
  customerTableBody.replaceChildren();

  if (customers.length === 0) {
    const row = createElement('tr');
    const cell = createElement(
      'td',
      'table-state',
      searchInput.value.trim() || statusFilter.value
        ? 'No customers match these filters.'
        : 'No customers yet. Add your first customer to get started.'
    );
    cell.colSpan = 6;
    row.append(cell);
    customerTableBody.append(row);
    return;
  }

  const fragment = document.createDocumentFragment();
  customers.forEach((customer) => {
    const row = createElement('tr');
    row.dataset.id = customer._id;

    const personCell = createElement('td');
    const person = createElement('div', 'table-customer');
    person.append(createElement('span', 'person-initials', getInitials(customer.name)));
    const personCopy = createElement('span', 'table-customer-copy');
    personCopy.append(
      createElement('strong', 'table-customer-name', customer.name),
      createElement('span', 'table-customer-email', customer.email)
    );
    person.append(personCopy);
    personCell.append(person);

    const companyCell = createElement('td', '', customer.company || '—');
    const serviceCell = createElement('td', '', customer.service || '—');
    const statusCell = createElement('td');
    statusCell.append(makeStatusSelect(customer));
    const createdCell = createElement('td', '', formatDate(customer.createdAt));
    const actionsCell = createElement('td');
    const actions = createElement('div', 'row-actions');
    actions.append(
      makeActionButton('view', 'View details', '↗', '', customer._id),
      makeActionButton('edit', 'Edit customer', '✎', '', customer._id),
      makeActionButton('delete', 'Delete customer', '×', 'delete', customer._id)
    );
    actionsCell.append(actions);
    row.append(personCell, companyCell, serviceCell, statusCell, createdCell, actionsCell);
    fragment.append(row);
  });

  customerTableBody.append(fragment);
}

async function loadCustomers() {
  customerCount.textContent = 'Loading customers…';
  const row = createElement('tr');
  const cell = createElement('td', 'table-state', 'Loading customers…');
  cell.colSpan = 6;
  row.append(cell);
  customerTableBody.replaceChildren(row);

  const query = new URLSearchParams();
  if (searchInput.value.trim()) query.set('search', searchInput.value.trim());
  if (statusFilter.value) query.set('status', statusFilter.value);
  query.set('page', String(state.page));
  query.set('limit', String(state.pagination.limit));
  const suffix = query.size ? `?${query.toString()}` : '';

  try {
    const result = await window.ClientTrackApi.request(`/api/customers${suffix}`);
    state.customers = result.customers;
    state.pagination = result.pagination;
    state.page = result.pagination.page;
    renderCustomers(state.customers, state.pagination);
  } catch (error) {
    customerCount.textContent = 'Customers unavailable';
    customerTableBody.replaceChildren();
    const errorRow = createElement('tr');
    const errorCell = createElement('td', 'table-state', 'Unable to load customers.');
    errorCell.colSpan = 6;
    errorRow.append(errorCell);
    customerTableBody.append(errorRow);
    window.ClientTrackApp.showMessage(error.message);
  }
}

function openCustomerForm(customer = null) {
  customerForm.reset();
  customerFormError.hidden = true;
  document.querySelector('#customer-id').value = customer ? customer._id : '';
  document.querySelector('#customer-name').value = customer ? customer.name : '';
  document.querySelector('#customer-email').value = customer ? customer.email : '';
  document.querySelector('#customer-phone').value = customer ? customer.phone : '';
  document.querySelector('#customer-company').value = customer ? customer.company : '';
  document.querySelector('#customer-service').value = customer ? customer.service : '';
  document.querySelector('#customer-status').value = customer ? customer.status : 'New';
  document.querySelector('#customer-dialog-title').textContent = customer
    ? 'Edit customer'
    : 'Add customer';
  customerSaveButton.textContent = customer ? 'Save changes' : 'Save customer';
  customerDialog.showModal();
}

async function saveCustomer(event) {
  event.preventDefault();
  if (customerSaveButton.disabled) return;

  customerFormError.hidden = true;
  customerSaveButton.disabled = true;

  const form = new FormData(customerForm);
  const customerId = form.get('id');
  const body = {
    name: form.get('name'),
    email: form.get('email'),
    phone: form.get('phone'),
    company: form.get('company'),
    service: form.get('service'),
    status: form.get('status')
  };

  try {
    await window.ClientTrackApi.request(
      customerId ? `/api/customers/${customerId}` : '/api/customers',
      {
        method: customerId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }
    );
    if (!customerId) state.page = 1;
    customerDialog.close();
    window.ClientTrackApp.showMessage(
      customerId ? 'Customer changes saved.' : 'Customer added.',
      'success'
    );
    await loadCustomers();
  } catch (error) {
    setInlineMessage(customerFormError, error.message);
  } finally {
    customerSaveButton.disabled = false;
  }
}

async function openCustomerDetails(customerId) {
  detailsError.hidden = true;
  notesList.replaceChildren(createElement('div', 'loading-panel', 'Loading customer details…'));
  detailsDialog.showModal();

  try {
    const [customerResult, notesResult] = await Promise.all([
      window.ClientTrackApi.request(`/api/customers/${customerId}`),
      window.ClientTrackApi.request(`/api/customers/${customerId}/notes`)
    ]);
    state.activeCustomer = customerResult.customer;
    state.notes = notesResult.notes;
    renderCustomerDetails();
  } catch (error) {
    detailsDialog.close();
    window.ClientTrackApp.showMessage(error.message);
  }
}

function renderCustomerDetails() {
  const customer = state.activeCustomer;
  if (!customer) return;

  document.querySelector('#detail-name').textContent = customer.name;
  document.querySelector('#detail-email').textContent = customer.email;
  document.querySelector('#detail-phone').textContent = customer.phone;
  document.querySelector('#detail-company').textContent = customer.company || '—';
  document.querySelector('#detail-service').textContent = customer.service || '—';
  document.querySelector('#detail-created').textContent = formatDate(customer.createdAt);
  detailStatus.value = customer.status;
  renderNotes();
}

function renderNotes() {
  notesList.replaceChildren();
  if (state.notes.length === 0) {
    notesList.append(createElement('div', 'note-empty', 'No follow-up notes yet. Add the first conversation note.'));
    return;
  }

  const fragment = document.createDocumentFragment();
  state.notes.forEach((note) => {
    const card = createElement('article', 'note-card');
    const header = createElement('div', 'note-card-header');
    const description = createElement('p', 'note-description', note.description || '—');
    const actions = createElement('div', 'note-actions');
    const editButton = makeActionButton('edit-note', 'Edit note', '✎');
    editButton.dataset.noteId = note._id;
    const deleteButton = makeActionButton('delete-note', 'Delete note', '×', 'delete');
    deleteButton.dataset.noteId = note._id;
    actions.append(editButton, deleteButton);
    header.append(description, actions);

    const meta = createElement('div', 'note-meta');
    meta.append(createElement('span', '', `Added ${formatDate(note.createdAt, true)}`));
    if (note.followUpDate) {
      meta.append(createElement('span', '', `Follow-up ${formatDate(note.followUpDate)}`));
    }
    card.append(header, meta);
    fragment.append(card);
  });
  notesList.append(fragment);
}

async function updateCustomerStatus(customerId, status, previousStatus, select) {
  select.disabled = true;
  detailsError.hidden = true;
  try {
    const result = await window.ClientTrackApi.request(`/api/customers/${customerId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (state.activeCustomer && state.activeCustomer._id === customerId) {
      state.activeCustomer = result.customer;
      detailStatus.value = result.customer.status;
    }
    window.ClientTrackApp.showMessage('Lead status updated.', 'success');
    await loadCustomers();
  } catch (error) {
    select.value = previousStatus;
    if (state.activeCustomer && state.activeCustomer._id === customerId) {
      detailStatus.value = previousStatus;
      setInlineMessage(detailsError, error.message);
    } else {
      window.ClientTrackApp.showMessage(error.message);
    }
  } finally {
    select.disabled = false;
  }
}

function openNoteForm(note = null) {
  noteForm.reset();
  noteFormError.hidden = true;
  state.editingNoteId = note ? note._id : null;
  document.querySelector('#note-dialog-title').textContent = note
    ? 'Edit follow-up note'
    : 'Add follow-up note';
  document.querySelector('#note-description').value = note ? note.description : '';
  document.querySelector('#note-follow-up-date').value = note && note.followUpDate
    ? new Date(note.followUpDate).toISOString().slice(0, 10)
    : '';
  noteSaveButton.textContent = note ? 'Save changes' : 'Save note';
  noteDialog.showModal();
}

async function saveNote(event) {
  event.preventDefault();
  if (!state.activeCustomer) return;
  if (noteSaveButton.disabled) return;

  noteFormError.hidden = true;
  noteSaveButton.disabled = true;

  const description = document.querySelector('#note-description').value.trim();
  const followUpDate = document.querySelector('#note-follow-up-date').value;
  const body = { description, followUpDate: followUpDate || null };
  const editing = Boolean(state.editingNoteId);
  const endpoint = editing
    ? `/api/customers/${state.activeCustomer._id}/notes/${state.editingNoteId}`
    : `/api/customers/${state.activeCustomer._id}/notes`;

  try {
    await window.ClientTrackApi.request(endpoint, {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    await reloadNotes();
    noteDialog.close();
    window.ClientTrackApp.showMessage(
      editing ? 'Follow-up note updated.' : 'Follow-up note added.',
      'success'
    );
  } catch (error) {
    setInlineMessage(noteFormError, error.message);
  } finally {
    noteSaveButton.disabled = false;
  }
}

async function reloadNotes() {
  if (!state.activeCustomer) return;
  const result = await window.ClientTrackApi.request(
    `/api/customers/${state.activeCustomer._id}/notes`
  );
  state.notes = result.notes;
  renderNotes();
}

async function deleteNote(noteId) {
  if (!state.activeCustomer) return;
  const note = state.notes.find((item) => item._id === noteId);
  if (!note || !window.confirm('Delete this follow-up note? This cannot be undone.')) return;

  try {
    await window.ClientTrackApi.request(
      `/api/customers/${state.activeCustomer._id}/notes/${noteId}`,
      { method: 'DELETE' }
    );
    await reloadNotes();
    window.ClientTrackApp.showMessage('Follow-up note deleted.', 'success');
  } catch (error) {
    setInlineMessage(detailsError, error.message);
  }
}

async function deleteCustomer(customer) {
  if (!window.confirm(`Delete ${customer.name}? This customer record cannot be restored.`)) return;

  try {
    await window.ClientTrackApi.request(`/api/customers/${customer._id}`, {
      method: 'DELETE'
    });
    if (state.activeCustomer && state.activeCustomer._id === customer._id) {
      detailsDialog.close();
      state.activeCustomer = null;
    }
    window.ClientTrackApp.showMessage('Customer deleted.', 'success');
    await loadCustomers();
  } catch (error) {
    window.ClientTrackApp.showMessage(error.message);
  }
}

document.querySelector('#add-customer-button').addEventListener('click', () => {
  openCustomerForm();
});
customerForm.addEventListener('submit', saveCustomer);
noteForm.addEventListener('submit', saveNote);
document.querySelector('#add-note-button').addEventListener('click', () => {
  openNoteForm();
});
detailStatus.addEventListener('change', () => {
  if (!state.activeCustomer) return;
  const previousStatus = state.activeCustomer.status;
  updateCustomerStatus(state.activeCustomer._id, detailStatus.value, previousStatus, detailStatus);
});

customerTableBody.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const customer = state.customers.find((item) => item._id === button.dataset.id);
  if (!customer) return;

  if (button.dataset.action === 'view') openCustomerDetails(customer._id);
  if (button.dataset.action === 'edit') openCustomerForm(customer);
  if (button.dataset.action === 'delete') deleteCustomer(customer);
});

customerTableBody.addEventListener('change', (event) => {
  const select = event.target.closest('select[data-action="status"]');
  if (!select) return;
  const customer = state.customers.find((item) => item._id === select.dataset.id);
  if (customer && customer.status !== select.value) {
    updateCustomerStatus(customer._id, select.value, customer.status, select);
  }
});

notesList.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-note-id]');
  if (!button) return;
  const note = state.notes.find((item) => item._id === button.dataset.noteId);
  if (!note) return;
  if (button.dataset.action === 'edit-note') openNoteForm(note);
  if (button.dataset.action === 'delete-note') deleteNote(note._id);
});

document.querySelectorAll('[data-close-dialog]').forEach((button) => {
  button.addEventListener('click', () => button.closest('dialog').close());
});

searchInput.addEventListener('input', () => {
  window.clearTimeout(searchTimer);
  state.page = 1;
  searchTimer = window.setTimeout(loadCustomers, 250);
});
statusFilter.addEventListener('change', () => {
  state.page = 1;
  loadCustomers();
});
clearFiltersButton.addEventListener('click', () => {
  searchInput.value = '';
  statusFilter.value = '';
  state.page = 1;
  loadCustomers();
});
previousPageButton.addEventListener('click', () => {
  if (state.page > 1) {
    state.page -= 1;
    loadCustomers();
  }
});
nextPageButton.addEventListener('click', () => {
  if (state.page < state.pagination.totalPages) {
    state.page += 1;
    loadCustomers();
  }
});

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    searchInput.focus();
  }
});

window.ClientTrackApp.ready.then(async (employee) => {
  if (!employee) return;
  await loadCustomers();
  const customerId = new URLSearchParams(window.location.search).get('customer');
  if (customerId) await openCustomerDetails(customerId);
});
