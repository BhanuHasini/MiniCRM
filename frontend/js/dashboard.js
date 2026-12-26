const statsGrid = document.querySelector('#stats-grid');
const recentCustomersList = document.querySelector('#recent-customers');
const recentFollowUpsList = document.querySelector('#recent-followups');
const followupCount = document.querySelector('#followup-count');
const refreshButton = document.querySelector('#refresh-dashboard');

const statCards = [
  { key: 'totalCustomers', label: 'Total customers', tone: 'blue', mark: 'TC', caption: 'Across your workspace' },
  { key: 'newLeads', label: 'New leads', tone: 'amber', mark: 'NL', caption: 'Ready for first contact' },
  { key: 'contactedLeads', label: 'Contacted', tone: 'cyan', mark: 'CT', caption: 'Conversations started' },
  { key: 'convertedLeads', label: 'Converted', tone: 'green', mark: 'CO', caption: 'Won opportunities' },
  { key: 'lostLeads', label: 'Lost', tone: 'rose', mark: 'LO', caption: 'Closed opportunities' },
  { key: 'conversionRate', label: 'Conversion rate', tone: 'violet', mark: '%', caption: 'Converted customers' }
];

function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function formatDate(value, options = { month: 'short', day: 'numeric', year: 'numeric' }) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, options);
}

function statusClass(status) {
  return `status-${String(status || '').toLowerCase()}`;
}

function initials(name) {
  return String(name || 'Customer')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

function renderStats(stats) {
  const fragment = document.createDocumentFragment();

  statCards.forEach((card) => {
    const value = card.key === 'conversionRate'
      ? `${Number(stats[card.key] || 0).toFixed(2)}%`
      : Number(stats[card.key] || 0).toLocaleString();
    const article = createElement('article', 'stat-card');
    article.dataset.tone = card.tone;
    const top = createElement('div', 'stat-topline');
    top.append(
      createElement('span', 'stat-label', card.label),
      createElement('span', 'stat-mark', card.mark)
    );
    article.append(
      top,
      createElement('div', 'stat-value', value),
      createElement('p', 'stat-caption', card.caption)
    );
    fragment.append(article);
  });

  statsGrid.replaceChildren(fragment);
}

function renderRecentCustomers(customers) {
  if (customers.length === 0) {
    const empty = createElement('div', 'empty-state');
    empty.append(
      createElement('strong', '', 'No customers yet'),
      createElement('span', '', 'New customers will appear here.')
    );
    recentCustomersList.replaceChildren(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  customers.forEach((customer) => {
    const link = createElement('a', 'recent-customer-row');
    link.href = `/customers.html?customer=${encodeURIComponent(customer._id)}`;

    const person = createElement('span', 'recent-customer-person');
    person.append(createElement('span', 'person-initials', initials(customer.name)));
    const copy = createElement('span', 'recent-person-copy');
    copy.append(
      createElement('strong', 'recent-name', customer.name),
      createElement('span', 'recent-company', customer.company || customer.email)
    );
    person.append(copy);

    const badge = createElement('span', `status-badge ${statusClass(customer.status)}`, customer.status);
    const date = createElement('span', 'recent-date', formatDate(customer.createdAt));
    link.append(person, badge, date);
    fragment.append(link);
  });
  recentCustomersList.replaceChildren(fragment);
}

function renderRecentFollowUps(notes) {
  followupCount.textContent = String(notes.length);
  if (notes.length === 0) {
    const empty = createElement('div', 'empty-state');
    empty.append(
      createElement('strong', '', 'No follow-ups yet'),
      createElement('span', '', 'Notes added to customer records will show here.')
    );
    recentFollowUpsList.replaceChildren(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  notes.forEach((note) => {
    const item = createElement('article', 'followup-item');
    const marker = createElement('span', 'followup-marker');
    marker.append(createElement('span', 'followup-dot'));
    const copy = createElement('div', 'followup-copy');
    const customerLink = createElement('a', 'followup-customer-link', note.customerName);
    customerLink.href = `/customers.html?customer=${encodeURIComponent(note.customerId)}`;
    const description = createElement('p', 'followup-description', note.description);
    const dateLabel = note.followUpDate
      ? `Follow-up ${formatDate(note.followUpDate)}`
      : `Added ${formatDate(note.createdAt, { month: 'short', day: 'numeric' })}`;
    copy.append(
      customerLink,
      description,
      createElement('span', 'followup-date', dateLabel)
    );
    item.append(marker, copy);
    fragment.append(item);
  });
  recentFollowUpsList.replaceChildren(fragment);
}

async function loadDashboard() {
  const employee = await window.ClientTrackApp.ready;
  if (!employee) return;

  refreshButton.disabled = true;
  try {
    const result = await window.ClientTrackApi.request('/api/dashboard/stats');
    renderStats(result.stats);
    renderRecentCustomers(result.recentCustomers);
    renderRecentFollowUps(result.recentFollowUps);
  } catch (error) {
    window.ClientTrackApp.showMessage(error.message);
    statsGrid.replaceChildren(createElement('div', 'loading-panel', 'Unable to load customer insights.'));
    recentCustomersList.replaceChildren(createElement('div', 'loading-panel', 'Unable to load recent customers.'));
    recentFollowUpsList.replaceChildren(createElement('div', 'loading-panel', 'Unable to load recent follow-ups.'));
  } finally {
    refreshButton.disabled = false;
  }
}

refreshButton.addEventListener('click', loadDashboard);
loadDashboard();
