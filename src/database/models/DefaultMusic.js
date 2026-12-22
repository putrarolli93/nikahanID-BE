const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const DefaultMusic = sequelize.define(
    'DefaultMusic',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      title: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      artist: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      category: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: 'wedding',
      },
      url: {
        type: DataTypes.STRING(500),
        allowNull: false,
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
    },
    {
      tableName: 'default_music',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
    }
  );

  return DefaultMusic;
};
