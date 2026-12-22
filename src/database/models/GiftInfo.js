const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const GiftInfo = sequelize.define(
    'GiftInfo',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      wedding_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      title: {
        type: DataTypes.STRING(255),
        allowNull: true,
        defaultValue: 'Titip Hadiah',
      },
      message: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      shipping_address: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      tableName: 'gift_info',
      timestamps: false,
    }
  );

  return GiftInfo;
};
