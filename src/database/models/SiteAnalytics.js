const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const SiteAnalytics = sequelize.define(
    'SiteAnalytics',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      page_path: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      visitor_id: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      user_agent: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      ip_address: {
        type: DataTypes.STRING(45),
        allowNull: true,
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
    },
    {
      tableName: 'site_analytics',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
    }
  );

  return SiteAnalytics;
};
