const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Music = sequelize.define(
    'Music',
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
      },
      artist: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      url: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      autoplay: {
        type: DataTypes.TINYINT,
        allowNull: true,
        defaultValue: 1,
      },
    },
    {
      tableName: 'music',
      timestamps: false,
    }
  );

  return Music;
};
