const loginForm = document.querySelector('#login-form');
const loginButton = document.querySelector('#login-button');
const loginMessage = document.querySelector('#login-message');
const searchParams = new URLSearchParams(window.location.search);

document.querySelector('#current-year').textContent = new Date().getFullYear();

if (searchParams.get('session') === 'expired') {
  loginMessage.textContent = 'Your session expired. Please sign in again.';
  loginMessage.hidden = false;
} else if (searchParams.get('loggedOut') === '1') {
  loginMessage.textContent = 'You have been signed out.';
  loginMessage.classList.add('success');
  loginMessage.hidden = false;
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (loginButton.disabled) return;

  loginMessage.hidden = true;
  loginMessage.textContent = '';
  loginMessage.classList.remove('success');
  loginButton.disabled = true;
  loginButton.querySelector('span').textContent = 'Signing in…';

  const formData = new FormData(loginForm);

  try {
    await window.ClientTrackApi.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: formData.get('email'),
        password: formData.get('password')
      })
    });
    window.location.assign('/dashboard.html');
  } catch (error) {
    loginMessage.textContent = error.message;
    loginMessage.hidden = false;
  } finally {
    loginButton.disabled = false;
    loginButton.querySelector('span').textContent = 'Sign in to ClientTrack';
  }
});
