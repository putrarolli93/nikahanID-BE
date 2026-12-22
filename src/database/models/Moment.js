const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Moment = sequelize.define(
    'Moment',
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
      photo_url: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      type: {
        type: DataTypes.ENUM('slider', 'gallery'),
        allowNull: true,
        defaultValue: 'gallery',
      },
      caption: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      tableName: 'moments',
      timestamps: false,
    }
  );

  return Moment;
};
