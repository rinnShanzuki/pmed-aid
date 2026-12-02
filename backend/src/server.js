require('dotenv').config();
const app = require('./app');
const { sequelize } = require('./models');
const { startMonitor } = require('./cron/adherenceMonitor');
const PORT = process.env.PORT || 5000;

const http = require('http');
const socket = require('./socket');

function startServer() {
  const server = http.createServer(app);
  socket.init(server);

  server.listen(PORT, () => {
    console.log(`🚀 Server running → http://localhost:${PORT}`);
    console.log(`📡 Environment: ${process.env.NODE_ENV || 'development'}`);
  });

  (async () => {
    try {
      await sequelize.authenticate();
      console.log('✅ MySQL database connected');

      await sequelize.sync();
      console.log('✅ Database models synced');

      startMonitor();
    } catch (error) {
      console.error('❌ Database initialization warning:', error.message);
    }
  })();
}

startServer();
