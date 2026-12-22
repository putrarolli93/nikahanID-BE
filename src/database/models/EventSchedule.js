const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const EventSchedule = sequelize.define(
    'EventSchedule',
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
      event_name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      event_address: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      google_map_link: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      event_date: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      start_time: {
        type: DataTypes.TIME,
        allowNull: true,
      },
      end_time: {
        type: DataTypes.TIME,
        allowNull: true,
      },
      timezone: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
    },
    {
      tableName: 'event_schedule',
      timestamps: false,
    }
  );

  return EventSchedule;
};
