const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Guest = sequelize.define(
    'Guest',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      wedding_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      phone_number: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      group_name: {
        type: DataTypes.STRING(100),
        allowNull: true,
        defaultValue: null,
      },
      is_sent: {
        type: DataTypes.TINYINT,
        allowNull: true,
        defaultValue: 0,
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
      updated_at: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
      passcode: {
        type: DataTypes.STRING(50),
        allowNull: true,
        unique: true,
      },
      is_checked_in: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0,
      },
      checked_in_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: 'guests',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return Guest;
};
