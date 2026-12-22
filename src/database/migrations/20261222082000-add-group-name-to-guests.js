'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('guests', 'group_name', {
      type: Sequelize.STRING(100),
      allowNull: true,
      defaultValue: null,
      after: 'phone_number',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('guests', 'group_name');
  },
};
