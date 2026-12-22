const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Commission = sequelize.define(
    'Commission',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      reseller_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      wedding_title: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      template_price: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
      },
      amount: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
      status: {
        type: DataTypes.ENUM('ongoing', 'completed'),
        allowNull: true,
        defaultValue: 'ongoing',
      },
      withdrawal_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
    },
    {
      tableName: 'commissions',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
    }
  );

  return Commission;
};
