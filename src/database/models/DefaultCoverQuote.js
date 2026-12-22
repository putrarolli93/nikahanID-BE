const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const DefaultCoverQuote = sequelize.define(
    'DefaultCoverQuote',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      content: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      source: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
    },
    {
      tableName: 'default_cover_quotes',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
    }
  );

  return DefaultCoverQuote;
};
