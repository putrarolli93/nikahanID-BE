const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const LoveStory = sequelize.define(
    'LoveStory',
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
        allowNull: false,
      },
      story_date: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      photo_url: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      order_index: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0,
      },
    },
    {
      tableName: 'love_stories',
      timestamps: false,
    }
  );

  return LoveStory;
};
