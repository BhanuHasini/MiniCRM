const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const cookieParser = require('cookie-parser');
const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const customerRoutes = require('./routes/customerRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const { authenticate, requirePageAuth } = require('./middleware/authMiddleware');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const { securityHeaders, csrfProtection } = require('./middleware/securityMiddleware');

const app = express();
const frontendPath = path.join(__dirname, '..', 'frontend');

app.use(securityHeaders);
app.use(csrfProtection);
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/dashboard', dashboardRoutes);

app.use('/api', authenticate);

app.get('/dashboard.html', requirePageAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.sendFile(path.join(frontendPath, 'dashboard.html'));
});

app.get('/customers.html', requirePageAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.sendFile(path.join(frontendPath, 'customers.html'));
});

app.get('/', (req, res) => {
  res.redirect('/login.html');
});

app.use(express.static(frontendPath));
app.use(notFound);
app.use(errorHandler);

async function startServer() {
  try {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new Error('JWT_SECRET must contain at least 32 characters.');
    }

    await connectDB();

    const port = process.env.PORT || 3000;
    app.listen(port, () => {
      console.log(`ClientTrack server is running at http://localhost:${port}`);
    });
  } catch (error) {
    console.error(
      `Unable to start ClientTrack (${error.name || 'Error'}). Check required configuration and database connectivity.`
    );
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
