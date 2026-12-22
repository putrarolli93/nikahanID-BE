const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const GuestAttendance = sequelize.define(
    'GuestAttendance',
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
      guest_name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      phone: {
        type: DataTypes.STRING(20),
        allowNull: true,
      },
      comment_date: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
      message: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      will_attend: {
        type: DataTypes.TINYINT,
        allowNull: true,
      },
      jumlah_tamu: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 1,
      },
      photo_selfie_url: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      passcode: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
    },
    {
      tableName: 'guest_attendance',
      timestamps: false,
    }
  );

  return GuestAttendance;
};
