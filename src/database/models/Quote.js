const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Quote = sequelize.define(
    'Quote',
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
      content: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      source: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
    },
    {
      tableName: 'quotes',
      timestamps: false,
    }
  );

  return Quote;
};
