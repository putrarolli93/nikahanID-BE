const crypto = require('crypto');
const { sequelize, Guest, WeddingInfo } = require('../database/models');

class GuestModel {
  static generatePasscode() {
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  static async getByWeddingId(weddingId) {
    return Guest.findAll({
      where: { wedding_id: weddingId },
      attributes: [
        'id',
        'name',
        'phone_number',
        'group_name',
        'passcode',
        'is_checked_in',
        'checked_in_at',
        'is_sent',
        'created_at',
        'updated_at',
      ],
      order: [['created_at', 'DESC']],
      raw: true,
    });
  }

  static async addGuest(weddingId, data) {
    const { name, phone_number, group_name } = data;

    // Generate unique passcode
    let unique = false;
    let passcode = '';
    while (!unique) {
      passcode = this.generatePasscode();
      const exists = await Guest.findOne({
        where: { passcode },
        attributes: ['id'],
        raw: true,
      });
      if (!exists) unique = true;
    }

    const created = await Guest.create({
      wedding_id: weddingId,
      name,
      phone_number: phone_number || null,
      group_name: group_name || null,
      passcode,
      is_sent: 0,
      is_checked_in: 0,
    });

    return { insertId: created.id, passcode };
  }

  static async getByPasscode(passcode) {
    const row = await Guest.findOne({
      where: { passcode },
      attributes: [
        'id',
        'wedding_id',
        'name',
        'phone_number',
        'group_name',
        'passcode',
        'is_checked_in',
        'checked_in_at',
      ],
      raw: true,
    });
    return row || null;
  }

  static async checkIn(passcode) {
    const [affected] = await Guest.update(
      {
        is_checked_in: 1,
        checked_in_at: sequelize.fn('NOW'),
      },
      { where: { passcode } }
    );
    return affected > 0;
  }

  static async markAsSent(guestId, weddingId) {
    const existing = await Guest.findOne({
      where: { id: guestId, wedding_id: weddingId },
      attributes: ['id'],
    });
    if (!existing) return false;

    await Guest.update(
      { is_sent: 1 },
      { where: { id: guestId, wedding_id: weddingId } }
    );
    return true;
  }

  static async deleteGuest(guestId, weddingId) {
    const deleted = await Guest.destroy({
      where: { id: guestId, wedding_id: weddingId },
    });
    return deleted > 0;
  }

  static async updateCustomMessage(weddingId, customMessage) {
    const existing = await WeddingInfo.findByPk(weddingId, { attributes: ['id'] });
    if (!existing) return false;

    await WeddingInfo.update(
      { custom_wa_msg: customMessage },
      { where: { id: weddingId } }
    );
    return true;
  }
}

module.exports = GuestModel;
