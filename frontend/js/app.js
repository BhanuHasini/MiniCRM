(function () {
  const message = document.querySelector('#app-message');
  const logoutButton = document.querySelector('#logout-button');
  const menuButton = document.querySelector('#menu-button');
  const mobileScrim = document.querySelector('#mobile-scrim');

  function showMessage(text, type = 'error') {
    if (!message) return;
    message.textContent = text;
    message.classList.toggle('success', type === 'success');
    message.hidden = false;
  }

  function closeMobileMenu() {
    document.body.classList.remove('nav-open');
    if (menuButton) menuButton.setAttribute('aria-expanded', 'false');
  }

  async function initialize() {
    try {
      const result = await window.ClientTrackApi.request('/api/auth/me');
      const employee = result.employee;
      const initials = employee.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase();

      document.querySelectorAll('#employee-name').forEach((node) => {
        node.textContent = employee.name;
      });
      document.querySelectorAll('#employee-avatar, #mobile-avatar').forEach((node) => {
        node.textContent = initials || 'E';
      });

      const welcomeName = document.querySelector('#welcome-name');
      if (welcomeName) welcomeName.textContent = employee.name.split(/\s+/)[0];
      return employee;
    } catch (error) {
      showMessage(error.message);
      return null;
    }
  }

  if (menuButton) {
    menuButton.addEventListener('click', () => {
      const isOpen = document.body.classList.toggle('nav-open');
      menuButton.setAttribute('aria-expanded', String(isOpen));
    });
  }

  if (mobileScrim) mobileScrim.addEventListener('click', closeMobileMenu);
  document.querySelectorAll('.nav-link').forEach((link) => {
    link.addEventListener('click', closeMobileMenu);
  });

  if (logoutButton) {
    logoutButton.addEventListener('click', async () => {
      logoutButton.disabled = true;
      try {
        await window.ClientTrackApi.request('/api/auth/logout', {
          method: 'POST'
        });
        window.location.replace('/login.html?loggedOut=1');
      } catch (error) {
        showMessage(error.message);
        logoutButton.disabled = false;
      }
    });
  }

  window.ClientTrackApp = {
    ready: initialize(),
    showMessage
  };
})();
