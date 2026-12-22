const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const DefaultBank = sequelize.define(
    'DefaultBank',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      name: {
        type: DataTypes.STRING(100),
        allowNull: false,
        unique: true,
      },
      logo_url: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
    },
    {
      tableName: 'default_banks',
      timestamps: false,
    }
  );

  return DefaultBank;
};
