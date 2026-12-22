const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const DefaultBlessing = sequelize.define(
    'DefaultBlessing',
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
      created_at: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
    },
    {
      tableName: 'default_blessings',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
    }
  );

  return DefaultBlessing;
};
