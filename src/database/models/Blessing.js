const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Blessing = sequelize.define(
    'Blessing',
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
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      content: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
    },
    {
      tableName: 'blessings',
      timestamps: false,
    }
  );

  return Blessing;
};
