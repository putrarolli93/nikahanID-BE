const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const DefaultGiftMessage = sequelize.define(
    'DefaultGiftMessage',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      message: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
    },
    {
      tableName: 'default_gift_messages',
      timestamps: false,
    }
  );

  return DefaultGiftMessage;
};
