const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const WeddingInfo = sequelize.define(
    'WeddingInfo',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      user_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      template_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      slug: {
        type: DataTypes.STRING(100),
        allowNull: true,
        unique: true,
      },
      title: {
        type: DataTypes.STRING(255),
        allowNull: false,
        defaultValue: 'The Wedding of',
      },
      opening_text: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      closing_text: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      status: {
        type: DataTypes.ENUM('draft', 'active', 'expired'),
        allowNull: true,
        defaultValue: 'draft',
      },
      is_premium: {
        type: DataTypes.TINYINT,
        allowNull: true,
        defaultValue: 0,
      },
      view_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0,
      },
      published_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      expires_at: {
        type: DataTypes.DATE,
        allowNull: true,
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
      custom_wa_msg: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      tableName: 'wedding_info',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return WeddingInfo;
};
