require('dotenv').config();

const commonConfig = {
  username: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '5elamanya',
  database: process.env.DB_NAME || 'wedding_invitation',
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  dialect: 'mysql',
  logging: false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
  dialectOptions: {
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
  },
};

module.exports = {
  development: {
    ...commonConfig,
  },
  test: {
    ...commonConfig,
  },
  production: {
    ...commonConfig,
  },
};
