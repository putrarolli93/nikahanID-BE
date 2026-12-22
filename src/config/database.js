const { Sequelize } = require('sequelize');
const allConfig = require('./sequelize.config');

const env = process.env.NODE_ENV || 'development';
const config = allConfig[env] || allConfig.development;

const sequelize = new Sequelize(
  config.database,
  config.username,
  config.password,
  {
    host: config.host,
    port: config.port,
    dialect: config.dialect,
    logging: config.logging,
    pool: config.pool,
    dialectOptions: config.dialectOptions,
  }
);

const testConnection = async () => {
  try {
    await sequelize.authenticate();
    console.log('✅ Database connected successfully (Sequelize)');
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    process.exit(1);
  }
};

if (process.env.SKIP_DB_AUTOCONNECT !== 'true') {
  testConnection();
}

module.exports = sequelize;
