const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const DefaultAvatar = sequelize.define(
    'DefaultAvatar',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      name: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      gender: {
        type: DataTypes.ENUM('groom', 'bride'),
        allowNull: false,
      },
      photo_url: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
    },
    {
      tableName: 'default_avatars',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
    }
  );

  return DefaultAvatar;
};
