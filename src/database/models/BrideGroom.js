const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const BrideGroom = sequelize.define(
    'BrideGroom',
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
      type: {
        type: DataTypes.ENUM('bride', 'groom'),
        allowNull: false,
      },
      full_name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      nickname: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      mother_name: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      father_name: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      address: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      instagram_username: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      photo_url: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
    },
    {
      tableName: 'bride_groom',
      timestamps: false,
    }
  );

  return BrideGroom;
};
