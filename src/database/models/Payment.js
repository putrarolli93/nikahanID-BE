const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Payment = sequelize.define(
    'Payment',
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
      wedding_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      package: {
        type: DataTypes.ENUM('standar', 'pro'),
        allowNull: false,
      },
      amount: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM('pending', 'paid', 'failed', 'expired'),
        allowNull: true,
        defaultValue: 'pending',
      },
      payment_method: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      payment_proof_url: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      external_id: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      paid_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      expired_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
    },
    {
      tableName: 'payments',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
    }
  );

  return Payment;
};
