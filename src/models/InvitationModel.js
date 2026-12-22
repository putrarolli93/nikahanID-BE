const { Op } = require('sequelize');
const {
  sequelize,
  WeddingInfo,
  Template,
  BrideGroom,
  Quote,
  Blessing,
  EventSchedule,
  Moment,
  Music,
  GiftInfo,
  BankAccount,
  Guest,
  GuestAttendance,
  LoveStory,
} = require('../database/models');

class InvitationModel {
  static async getById(id) {
    const row = await WeddingInfo.findByPk(id, { raw: true });
    return row || undefined;
  }

  static async getBySlug(slug) {
    const row = await WeddingInfo.findOne({
      where: {
        slug,
        status: { [Op.in]: ['active', 'draft'] },
      },
      include: [
        {
          model: Template,
          as: 'template',
          required: true,
          attributes: [
            'name',
            'slug',
            'preview_url',
            'price',
            'is_premium',
            'is_guestbook_active',
          ],
        },
        { model: BrideGroom, as: 'bride_groom', separate: true },
        { model: Quote, as: 'quotes', separate: true },
        { model: Blessing, as: 'blessings', separate: true },
        { model: EventSchedule, as: 'schedules', separate: true },
        { model: Moment, as: 'moments', separate: true, order: [['id', 'ASC']] },
        { model: Music, as: 'musics', separate: true },
        {
          model: GiftInfo,
          as: 'gifts',
          separate: true,
          include: [{ model: BankAccount, as: 'bank_accounts', separate: true }],
        },
        {
          model: GuestAttendance,
          as: 'comments',
          separate: true,
          order: [['comment_date', 'DESC']],
        },
        {
          model: LoveStory,
          as: 'love_stories',
          separate: true,
          order: [['order_index', 'ASC']],
        },
      ],
    });

    if (!row) return null;

    const plain = row.get({ plain: true });
    const { template, musics, ...rest } = plain;

    return {
      ...rest,
      template_name: template ? template.name : null,
      template_slug: template ? template.slug : null,
      template_preview_url: template ? template.preview_url : null,
      template_price: template ? template.price : null,
      template_is_premium: template ? template.is_premium : null,
      template_is_guestbook_active: template ? template.is_guestbook_active : null,
      music: musics && musics.length > 0 ? musics[0] : null,
    };
  }

  static async getByUserId(userId) {
    const rows = await WeddingInfo.findAll({
      where: { user_id: userId },
      attributes: [
        'id',
        'slug',
        'title',
        'status',
        'created_at',
        'updated_at',
        [
          sequelize.literal('(SELECT COUNT(*) FROM guests WHERE wedding_id = WeddingInfo.id)'),
          'total_guests',
        ],
        [
          sequelize.literal(
            '(SELECT COUNT(*) FROM guests WHERE wedding_id = WeddingInfo.id AND is_checked_in = 1)'
          ),
          'checked_in_guests',
        ],
        [
          sequelize.literal(
            "(SELECT COUNT(*) FROM guest_attendance WHERE wedding_id = WeddingInfo.id AND passcode IS NOT NULL AND passcode <> '')"
          ),
          'total_wishes',
        ],
        [
          sequelize.literal(
            "(SELECT COUNT(*) FROM guest_attendance WHERE wedding_id = WeddingInfo.id AND passcode IS NOT NULL AND passcode <> '' AND photo_selfie_url IS NOT NULL AND photo_selfie_url <> '')"
          ),
          'selfie_wishes',
        ],
      ],
      include: [
        {
          model: Template,
          as: 'template',
          required: false,
          attributes: [
            'name',
            'slug',
            'preview_url',
            'price',
            'is_premium',
            'is_guestbook_active',
          ],
        },
      ],
      order: [['updated_at', 'DESC']],
    });

    return rows.map((row) => {
      const plain = row.get({ plain: true });
      const { template, ...rest } = plain;
      return {
        ...rest,
        template_name: template ? template.name : null,
        template_slug: template ? template.slug : null,
        template_preview_url: template ? template.preview_url : null,
        template_price: template ? template.price : null,
        template_is_premium: template ? template.is_premium : null,
        template_is_guestbook_active: template ? template.is_guestbook_active : null,
        total_guests: Number(rest.total_guests || 0),
        checked_in_guests: Number(rest.checked_in_guests || 0),
        total_wishes: Number(rest.total_wishes || 0),
        selfie_wishes: Number(rest.selfie_wishes || 0),
      };
    });
  }

  static async touchUpdatedAt(weddingId, transaction = undefined) {
    if (!weddingId) return;
    await WeddingInfo.update(
      { updated_at: sequelize.fn('NOW') },
      { where: { id: weddingId }, silent: true, transaction }
    );
  }

  static async addMoments(weddingId, photoPaths, type = 'gallery') {
    return sequelize.transaction(async (t) => {
      const inserted = [];
      for (const photoPath of photoPaths) {
        const created = await Moment.create(
          {
            wedding_id: weddingId,
            photo_url: photoPath,
            type,
          },
          { transaction: t }
        );
        inserted.push({
          id: created.id,
          wedding_id: Number(weddingId),
          photo_url: photoPath,
          type,
        });
      }
      await this.touchUpdatedAt(weddingId, t);
      return inserted;
    });
  }

  static async deleteMoment(weddingId, momentId) {
    const existing = await Moment.findOne({
      where: { id: momentId, wedding_id: weddingId },
      attributes: ['id', 'photo_url', 'type'],
      raw: true,
    });
    if (!existing) return null;

    const deleted = await Moment.destroy({
      where: { id: momentId, wedding_id: weddingId },
    });
    if (deleted > 0) {
      await this.touchUpdatedAt(weddingId);
      return existing;
    }
    return null;
  }

  static async upsertBrideGroom(weddingId, type, data) {
    const allowedFields = [
      'full_name',
      'nickname',
      'description',
      'mother_name',
      'father_name',
      'address',
      'instagram_username',
      'photo_url',
    ];

    const filteredData = {};
    for (const key of Object.keys(data)) {
      if (allowedFields.includes(key)) {
        filteredData[key] = data[key];
      }
    }

    if (Object.keys(filteredData).length === 0) return false;

    const existing = await BrideGroom.findOne({
      where: { wedding_id: weddingId, type },
      attributes: ['id'],
    });

    if (existing) {
      await BrideGroom.update(filteredData, {
        where: { wedding_id: weddingId, type },
      });
    } else {
      await BrideGroom.create({
        wedding_id: weddingId,
        type,
        full_name: '',
        ...filteredData,
      });
    }

    await this.touchUpdatedAt(weddingId);
    return true;
  }

  static async addLoveStory(weddingId, data) {
    const { title, story_date, description, photo_url, order_index = 0 } = data;
    const created = await LoveStory.create({
      wedding_id: weddingId,
      title,
      story_date,
      description,
      photo_url,
      order_index,
    });
    await this.touchUpdatedAt(weddingId);
    return created.id;
  }

  static async updateLoveStory(id, data) {
    const allowedFields = ['title', 'story_date', 'description', 'photo_url', 'order_index'];
    const filteredData = {};
    for (const key of Object.keys(data)) {
      if (allowedFields.includes(key)) {
        filteredData[key] = data[key];
      }
    }

    if (Object.keys(filteredData).length === 0) return false;

    const existing = await LoveStory.findByPk(id, {
      attributes: ['id', 'wedding_id'],
      raw: true,
    });
    if (!existing) return false;

    await LoveStory.update(filteredData, { where: { id } });
    if (existing.wedding_id) {
      await this.touchUpdatedAt(existing.wedding_id);
    }
    return true;
  }

  static async deleteLoveStory(id) {
    const existing = await LoveStory.findByPk(id, {
      attributes: ['id', 'wedding_id'],
      raw: true,
    });
    const deleted = await LoveStory.destroy({ where: { id } });
    if (deleted > 0 && existing?.wedding_id) {
      await this.touchUpdatedAt(existing.wedding_id);
    }
    return deleted > 0;
  }

  static async createDraft(
    userId,
    templateId,
    slug,
    groomName,
    brideName,
    akadDate,
    akadTime,
    hasResepsi,
    resepsiDate,
    resepsiTime,
    akadEndTime = null,
    resepsiEndTime = null,
    category = 'wedding'
  ) {
    return sequelize.transaction(async (t) => {
      const isAqiqah = category === 'aqiqah';
      const isKhitan = category === 'khitan';
      const isChildEvent = isAqiqah || isKhitan;

      const title = isAqiqah
        ? `Tasyakuran Aqiqah ${groomName}`
        : isKhitan
          ? `Tasyakuran Khitanan ${groomName}`
          : `The Wedding of ${groomName} & ${brideName}`;

      const wedding = await WeddingInfo.create(
        {
          user_id: userId,
          template_id: templateId,
          slug,
          title,
          status: 'draft',
        },
        { transaction: t }
      );
      const weddingId = wedding.id;

      if (isChildEvent) {
        await BrideGroom.create(
          {
            wedding_id: weddingId,
            type: 'groom',
            full_name: groomName,
            nickname: brideName || groomName.split(' ')[0],
          },
          { transaction: t }
        );
      } else {
        await BrideGroom.bulkCreate(
          [
            { wedding_id: weddingId, type: 'groom', full_name: groomName },
            { wedding_id: weddingId, type: 'bride', full_name: brideName },
          ],
          { transaction: t }
        );
      }

      const mainEventName = isAqiqah
        ? 'Tasyakuran & Aqiqah'
        : isKhitan
          ? 'Tasyakuran Khitanan'
          : 'Akad Nikah';

      await EventSchedule.create(
        {
          wedding_id: weddingId,
          event_name: mainEventName,
          event_date: akadDate,
          start_time: akadTime,
          end_time: akadEndTime || null,
        },
        { transaction: t }
      );

      if (!isChildEvent && hasResepsi && resepsiDate && resepsiTime) {
        await EventSchedule.create(
          {
            wedding_id: weddingId,
            event_name: 'Resepsi',
            event_date: resepsiDate,
            start_time: resepsiTime,
            end_time: resepsiEndTime || null,
          },
          { transaction: t }
        );
      }

      return { id: weddingId, slug };
    });
  }

  static async upsertEventSchedule(weddingId, schedules) {
    return sequelize.transaction(async (t) => {
      for (const schedule of schedules) {
        const {
          event_name,
          event_address,
          google_map_link,
          event_date,
          start_time,
          end_time,
        } = schedule;

        const existing = await EventSchedule.findOne({
          where: { wedding_id: weddingId, event_name },
          attributes: ['id'],
          transaction: t,
        });

        const payload = {
          event_address: event_address || null,
          google_map_link: google_map_link || null,
          event_date: event_date || null,
          start_time: start_time || null,
          end_time: end_time || null,
        };

        if (existing) {
          await EventSchedule.update(payload, {
            where: { wedding_id: weddingId, event_name },
            transaction: t,
          });
        } else {
          await EventSchedule.create(
            {
              wedding_id: weddingId,
              event_name,
              ...payload,
            },
            { transaction: t }
          );
        }
      }

      await this.touchUpdatedAt(weddingId, t);
      return true;
    });
  }

  static async upsertQuotes(weddingId, data) {
    const { content, source } = data;
    const existing = await Quote.findOne({
      where: { wedding_id: weddingId },
      attributes: ['id'],
    });

    if (existing) {
      await Quote.update(
        { content, source: source || null },
        { where: { wedding_id: weddingId } }
      );
    } else {
      await Quote.create({
        wedding_id: weddingId,
        content,
        source: source || null,
      });
    }

    await this.touchUpdatedAt(weddingId);
    return true;
  }

  static async upsertBlessings(weddingId, blessings) {
    return sequelize.transaction(async (t) => {
      for (const blessing of blessings) {
        const { type, content } = blessing;
        const existing = await Blessing.findOne({
          where: { wedding_id: weddingId, type },
          attributes: ['id'],
          transaction: t,
        });

        if (existing) {
          await Blessing.update(
            { content },
            { where: { wedding_id: weddingId, type }, transaction: t }
          );
        } else {
          await Blessing.create(
            { wedding_id: weddingId, type, content },
            { transaction: t }
          );
        }
      }

      await this.touchUpdatedAt(weddingId, t);
      return true;
    });
  }

  static async upsertMusic(weddingId, data) {
    const { title, artist, url, autoplay = true } = data;
    const existing = await Music.findOne({
      where: { wedding_id: weddingId },
      attributes: ['id'],
    });

    const payload = {
      title: title || null,
      artist: artist || null,
      url: url || null,
      autoplay: autoplay ? 1 : 0,
    };

    if (existing) {
      await Music.update(payload, { where: { wedding_id: weddingId } });
    } else {
      await Music.create({ wedding_id: weddingId, ...payload });
    }

    await this.touchUpdatedAt(weddingId);
    return true;
  }

  static async upsertGifts(weddingId, giftData) {
    return sequelize.transaction(async (t) => {
      const {
        title = 'Titip Hadiah',
        message,
        shipping_address,
        bank_accounts = [],
      } = giftData;

      let giftId;
      const existingGift = await GiftInfo.findOne({
        where: { wedding_id: weddingId },
        attributes: ['id'],
        transaction: t,
      });

      if (existingGift) {
        giftId = existingGift.id;
        await GiftInfo.update(
          {
            title,
            message: message || null,
            shipping_address: shipping_address || null,
          },
          { where: { id: giftId }, transaction: t }
        );
      } else {
        const createdGift = await GiftInfo.create(
          {
            wedding_id: weddingId,
            title,
            message: message || null,
            shipping_address: shipping_address || null,
          },
          { transaction: t }
        );
        giftId = createdGift.id;
      }

      await BankAccount.destroy({ where: { gift_id: giftId }, transaction: t });

      if (bank_accounts.length > 0) {
        await BankAccount.bulkCreate(
          bank_accounts.map((acc) => ({
            gift_id: giftId,
            bank_name: acc.bank_name,
            account_number: acc.account_number,
            account_holder: acc.account_holder,
            notes: acc.notes || null,
          })),
          { transaction: t }
        );
      }

      await this.touchUpdatedAt(weddingId, t);
      return true;
    });
  }

  static async deleteDraft(weddingId) {
    const t = await sequelize.transaction();
    try {
      const [bgRows, momentRows, storyRows, musicRows, selfieRows] = await Promise.all([
        BrideGroom.findAll({ where: { wedding_id: weddingId }, attributes: ['photo_url'], raw: true, transaction: t }),
        Moment.findAll({ where: { wedding_id: weddingId }, attributes: ['photo_url'], raw: true, transaction: t }),
        LoveStory.findAll({ where: { wedding_id: weddingId }, attributes: ['photo_url'], raw: true, transaction: t }),
        Music.findAll({ where: { wedding_id: weddingId }, attributes: ['url'], raw: true, transaction: t }),
        GuestAttendance.findAll({ where: { wedding_id: weddingId }, attributes: ['photo_selfie_url'], raw: true, transaction: t }),
      ]);

      const filesToCleanup = {
        profiles: bgRows.map((r) => r.photo_url).filter(Boolean),
        moments: momentRows.map((r) => r.photo_url).filter(Boolean),
        stories: storyRows.map((r) => r.photo_url).filter(Boolean),
        music: musicRows.map((r) => r.url).filter(Boolean),
        selfies: selfieRows.map((r) => r.photo_selfie_url).filter(Boolean),
      };

      const giftRows = await GiftInfo.findAll({
        where: { wedding_id: weddingId },
        attributes: ['id'],
        raw: true,
        transaction: t,
      });

      if (giftRows.length > 0) {
        const giftIds = giftRows.map((g) => g.id);
        await BankAccount.destroy({
          where: { gift_id: { [Op.in]: giftIds } },
          transaction: t,
        });
      }

      await GiftInfo.destroy({ where: { wedding_id: weddingId }, transaction: t });
      await BrideGroom.destroy({ where: { wedding_id: weddingId }, transaction: t });
      await Quote.destroy({ where: { wedding_id: weddingId }, transaction: t });
      await Blessing.destroy({ where: { wedding_id: weddingId }, transaction: t });
      await EventSchedule.destroy({ where: { wedding_id: weddingId }, transaction: t });
      await Moment.destroy({ where: { wedding_id: weddingId }, transaction: t });
      await Music.destroy({ where: { wedding_id: weddingId }, transaction: t });
      await LoveStory.destroy({ where: { wedding_id: weddingId }, transaction: t });
      await Guest.destroy({ where: { wedding_id: weddingId }, transaction: t });
      await GuestAttendance.destroy({ where: { wedding_id: weddingId }, transaction: t });

      const deletedCount = await WeddingInfo.destroy({
        where: { id: weddingId, status: 'draft' },
        transaction: t,
      });

      if (deletedCount === 0) {
        await t.rollback();
        return { deleted: false, filesToCleanup: null };
      }

      await t.commit();
      return { deleted: true, filesToCleanup };
    } catch (error) {
      await t.rollback();
      throw error;
    }
  }
}

module.exports = InvitationModel;
