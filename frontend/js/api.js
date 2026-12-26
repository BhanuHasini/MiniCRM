(function () {
  async function request(url, options = {}) {
    const headers = new Headers(options.headers || {});

    try {
      const response = await fetch(url, {
        ...options,
        headers,
        credentials: 'same-origin'
      });
      const contentType = response.headers.get('content-type') || '';
      const result = contentType.includes('application/json')
        ? await response.json()
        : {};

      if (response.status === 401 && url !== '/api/auth/login') {
        window.location.replace('/login.html?session=expired');
        throw new Error('Your session expired. Redirecting to sign in.');
      }

      if (!response.ok) {
        throw new Error(result.message || 'The request could not be completed.');
      }

      return result;
    } catch (error) {
      if (error instanceof TypeError) {
        throw new Error('Unable to reach ClientTrack. Check that the server is running.');
      }
      throw error;
    }
  }

  window.ClientTrackApi = { request };
})();
