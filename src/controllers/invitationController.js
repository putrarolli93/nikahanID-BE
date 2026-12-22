const path = require('path');
const { Op } = require('sequelize');
const InvitationModel = require('../models/InvitationModel');
const TemplateModel = require('../models/TemplateModel');
const {
  sequelize,
  User,
  Template,
  WeddingInfo,
  BrideGroom,
  EventSchedule,
  Moment,
  Music,
  GuestAttendance,
  LoveStory,
  Commission,
  DefaultAvatar,
  DefaultMusic,
  DefaultBlessing,
  DefaultQuote,
  DefaultCoverQuote,
} = require('../database/models');
const storageService = require('../services/storageService');
const { successResponse, errorResponse } = require('../utils/responseHelper');

async function deleteCustomMusicFile(musicUrl) {
  if (!musicUrl || typeof musicUrl !== 'string') return;

  const cleanUrl = musicUrl.replace(/^https?:\/\/[^/]+/, '');
  const isCustomFolder = cleanUrl.startsWith('/uploads/custom_music/');
  const isLegacyMusicFolder = cleanUrl.startsWith('/uploads/music/');
  if (!isCustomFolder && !isLegacyMusicFolder) return;

  try {
    // Never delete if it belongs to default_music
    const defaultRow = await DefaultMusic.findOne({
      where: { url: cleanUrl },
      attributes: ['id'],
      raw: true,
    });
    if (defaultRow) return;

    // Never delete if still referenced by any invitation
    const usedRow = await Music.findOne({
      where: { url: cleanUrl },
      attributes: ['id'],
      raw: true,
    });
    if (usedRow) return;

    await storageService.deleteFile(cleanUrl);
  } catch (err) {
    console.error('Failed to delete old custom music file:', err.message);
  }
}

const MAX_GALLERY_PHOTOS = 8;

async function deleteMomentFile(photoUrl) {
  if (!photoUrl || typeof photoUrl !== 'string') return;
  const cleanUrl = photoUrl.replace(/^https?:\/\/[^/]+/, '');
  if (!cleanUrl.startsWith('/uploads/moments/')) return;

  try {
    const usedRow = await Moment.findOne({
      where: { photo_url: cleanUrl },
      attributes: ['id'],
      raw: true,
    });
    if (usedRow) return;

    await storageService.deleteFile(cleanUrl);
  } catch (err) {
    console.error('Failed to delete moment file:', err.message);
  }
}

async function deleteStoryFile(photoUrl) {
  if (!photoUrl || typeof photoUrl !== 'string') return;
  const cleanUrl = photoUrl.replace(/^https?:\/\/[^/]+/, '');
  if (!cleanUrl.startsWith('/uploads/stories/')) return;

  try {
    const usedRow = await LoveStory.findOne({
      where: { photo_url: cleanUrl },
      attributes: ['id'],
      raw: true,
    });
    if (usedRow) return;

    await storageService.deleteFile(cleanUrl);
  } catch (err) {
    console.error('Failed to delete story file:', err.message);
  }
}

class InvitationController {
  // Check slug availability
  async checkSlug(req, res, next) {
    try {
      const { slug } = req.params;
      if (!slug) return errorResponse(res, 'Slug wajib diisi', 400);

      const existing = await WeddingInfo.findOne({
        where: { slug },
        attributes: ['id'],
        raw: true,
      });

      if (existing) {
        return errorResponse(res, 'URL sudah digunakan', 400);
      }

      successResponse(res, { message: 'URL tersedia' });
    } catch (error) {
      next(error);
    }
  }

  // Step 1: Create initial draft (Schedules & Groom/Bride Names)
  async createDraft(req, res, next) {
    try {
      const userId = req.user.id;
      const {
        templateSlug,
        category,
        slug: requestedSlug,
        groomName,
        brideName,
        akadDate,
        akadTime,
        akadEndTime,
        hasResepsi,
        resepsiDate,
        resepsiTime,
        resepsiEndTime,
      } = req.body;

      const isAqiqah = category === 'aqiqah' || templateSlug?.includes('aqiqah');
      const isKhitan = category === 'khitan' || templateSlug?.includes('khitan');
      const isChildEvent = isAqiqah || isKhitan;
      const resolvedCategory = isAqiqah ? 'aqiqah' : isKhitan ? 'khitan' : 'wedding';
      const effectiveBrideName = isChildEvent
        ? brideName && brideName.trim()
          ? brideName.trim()
          : groomName
            ? groomName.trim().split(' ')[0]
            : ''
        : brideName;

      if (
        !templateSlug ||
        !groomName ||
        (!isChildEvent && !effectiveBrideName) ||
        !akadDate ||
        !akadTime ||
        !requestedSlug
      ) {
        return errorResponse(res, 'Semua data wajib termasuk URL harus diisi.', 400);
      }

      // Look up template_id
      const template = await TemplateModel.getBySlug(templateSlug);
      const templateId = template ? template.id : 1; // Fallback to 1 (Amore)

      const existingSlug = await WeddingInfo.findOne({
        where: { slug: requestedSlug },
        attributes: ['id'],
        raw: true,
      });
      if (existingSlug) {
        return errorResponse(res, 'URL sudah digunakan, silakan pilih URL lain', 400);
      }

      const result = await InvitationModel.createDraft(
        userId,
        templateId,
        requestedSlug,
        groomName,
        effectiveBrideName,
        akadDate,
        akadTime,
        isChildEvent ? false : hasResepsi,
        resepsiDate,
        resepsiTime,
        akadEndTime || null,
        resepsiEndTime || null,
        resolvedCategory
      );

      successResponse(
        res,
        {
          message: 'Draft undangan berhasil dibuat',
          data: result,
        },
        201
      );
    } catch (error) {
      next(error);
    }
  }

  async updateSchedules(req, res, next) {
    try {
      const { weddingId } = req.params;
      const { schedules } = req.body;

      if (!schedules || !Array.isArray(schedules)) {
        return errorResponse(res, 'Format data jadwal tidak valid', 400);
      }

      // Delete schedules that are NOT in the incoming list
      const incomingNames = schedules.map((s) => s.event_name).filter(Boolean);
      if (incomingNames.length > 0) {
        await EventSchedule.destroy({
          where: {
            wedding_id: weddingId,
            event_name: { [Op.notIn]: incomingNames },
          },
        });
      }

      await InvitationModel.upsertEventSchedule(weddingId, schedules);
      successResponse(res, { message: 'Jadwal acara berhasil diperbarui' });
    } catch (error) {
      next(error);
    }
  }

  async updateQuotes(req, res, next) {
    try {
      const { weddingId } = req.params;
      const { content, source } = req.body;

      if (!content) {
        return errorResponse(res, 'Konten kutipan harus diisi', 400);
      }

      await InvitationModel.upsertQuotes(weddingId, { content, source });
      successResponse(res, { message: 'Kutipan berhasil diperbarui' });
    } catch (error) {
      next(error);
    }
  }

  async updateBlessings(req, res, next) {
    try {
      const { weddingId } = req.params;
      const { blessings } = req.body;

      if (!blessings || !Array.isArray(blessings)) {
        return errorResponse(res, 'Format ucapan/doa tidak valid', 400);
      }

      await InvitationModel.upsertBlessings(weddingId, blessings);
      successResponse(res, { message: 'Ucapan & doa berhasil diperbarui' });
    } catch (error) {
      next(error);
    }
  }

  async updateMusic(req, res, next) {
    const cleanupUploadedFile = async () => {
      if (req.file) {
        try {
          await storageService.cleanupMulterFile(req.file);
        } catch (e) {
          console.error('Failed to cleanup uploaded music file:', e.message);
        }
      }
    };

    try {
      const { weddingId } = req.params;

      const wedding = await WeddingInfo.findByPk(weddingId, {
        attributes: ['id', 'user_id'],
        raw: true,
      });
      if (!wedding) {
        await cleanupUploadedFile();
        return errorResponse(res, 'Undangan tidak ditemukan', 404);
      }
      if (wedding.user_id !== req.user.id && req.user.role !== 'admin') {
        await cleanupUploadedFile();
        return errorResponse(res, 'Akses tidak sah', 403);
      }

      const existingMusic = await Music.findOne({
        where: { wedding_id: weddingId },
        attributes: ['url'],
        raw: true,
      });
      const previousDbUrl = existingMusic?.url || null;

      let title;
      let artist;
      let url;
      let autoplay;

      if (req.file) {
        url = `/uploads/custom_music/${req.file.filename}`;
        const originalTitle = path.basename(
          req.file.originalname,
          path.extname(req.file.originalname)
        );
        title = (req.body.title && req.body.title.trim()) || originalTitle;
        artist = (req.body.artist && req.body.artist.trim()) || 'Custom Audio';
        autoplay = req.body.autoplay === 'false' || req.body.autoplay === false ? false : true;
      } else {
        url = req.body.url || null;
        title = url ? req.body.title || null : null;
        artist = url ? req.body.artist || null : null;
        autoplay = url
          ? req.body.autoplay === 'false' || req.body.autoplay === false
            ? false
            : true
          : false;
      }

      await InvitationModel.upsertMusic(weddingId, { title, artist, url, autoplay });

      if (previousDbUrl && previousDbUrl !== url) {
        await deleteCustomMusicFile(previousDbUrl);
      }

      successResponse(res, {
        message: 'Musik latar berhasil diperbarui',
        data: { title, artist, url, autoplay },
      });
    } catch (error) {
      await cleanupUploadedFile();
      next(error);
    }
  }

  async updateGifts(req, res, next) {
    try {
      const { weddingId } = req.params;
      const { title, message, shipping_address, bank_accounts } = req.body;

      await InvitationModel.upsertGifts(weddingId, {
        title,
        message,
        shipping_address,
        bank_accounts,
      });
      successResponse(res, { message: 'Informasi hadiah berhasil diperbarui' });
    } catch (error) {
      next(error);
    }
  }

  async getMyInvitations(req, res, next) {
    try {
      const userId = req.user.id;
      const invitations = await InvitationModel.getByUserId(userId);
      successResponse(res, { data: invitations });
    } catch (error) {
      next(error);
    }
  }

  async activateFree(req, res, next) {
    try {
      const { id } = req.params;
      const invitation = await InvitationModel.getById(id);

      if (!invitation || invitation.user_id !== req.user.id) {
        return errorResponse(res, 'Unauthorized', 403);
      }

      await WeddingInfo.update({ status: 'active' }, { where: { id } });

      successResponse(res, { message: 'Undangan gratis berhasil diaktifkan!' });
    } catch (error) {
      next(error);
    }
  }

  async activatePremium(req, res, next) {
    try {
      const { id } = req.params;
      const { promo_code } = req.body;

      const wedding = await WeddingInfo.findByPk(id, {
        attributes: ['id', 'title'],
        include: [
          {
            model: Template,
            as: 'template',
            required: false,
            attributes: ['price'],
          },
        ],
      });

      if (!wedding) {
        return errorResponse(res, 'Undangan tidak ditemukan.', 404);
      }

      const templatePrice = parseFloat(wedding.template?.price) || 0;
      let commissionProcessed = false;
      let resellerName = null;
      let commissionAmount = 0;

      await sequelize.transaction(async (t) => {
        await WeddingInfo.update(
          { status: 'active' },
          { where: { id }, transaction: t }
        );

        if (promo_code && promo_code.trim() !== '') {
          const reseller = await User.findOne({
            where: { referral_code: promo_code },
            attributes: ['id', 'name'],
            raw: true,
            transaction: t,
          });

          if (reseller) {
            commissionAmount = templatePrice * 0.15;

            if (commissionAmount > 0) {
              await User.increment('commission_balance', {
                by: commissionAmount,
                where: { id: reseller.id },
                transaction: t,
              });

              await Commission.create(
                {
                  reseller_id: reseller.id,
                  wedding_title: wedding.title,
                  template_price: templatePrice,
                  amount: commissionAmount,
                },
                { transaction: t }
              );

              commissionProcessed = true;
              resellerName = reseller.name;
            }
          }
        }
      });

      successResponse(res, {
        message: 'Undangan Premium berhasil diaktifkan.',
        data: {
          wedding_id: id,
          status: 'active',
          commission_processed: commissionProcessed,
          reseller: resellerName,
          commission_amount: commissionAmount,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getBySlug(req, res, next) {
    try {
      const { slug } = req.params;
      const invitation = await InvitationModel.getBySlug(slug);

      if (!invitation) return errorResponse(res, 'Undangan tidak ditemukan', 404);

      successResponse(res, { data: invitation });
    } catch (error) {
      next(error);
    }
  }

  async uploadMoments(req, res, next) {
    const cleanupUploadedFiles = async () => {
      if (Array.isArray(req.files)) {
        try {
          await storageService.cleanupMulterFiles(req.files);
        } catch (e) {}
      }
    };

    try {
      const { weddingId } = req.params;
      const { type = 'gallery' } = req.body;

      if (!req.files || req.files.length === 0) {
        return errorResponse(res, 'Tidak ada file yang diunggah', 400);
      }

      const wedding = await WeddingInfo.findByPk(weddingId, {
        attributes: ['id', 'user_id'],
        raw: true,
      });
      if (!wedding) {
        await cleanupUploadedFiles();
        return errorResponse(res, 'Undangan tidak ditemukan', 404);
      }
      if (req.user && wedding.user_id !== req.user.id && req.user.role !== 'admin') {
        await cleanupUploadedFiles();
        return errorResponse(res, 'Akses tidak sah', 403);
      }

      const currentTotal = await Moment.count({ where: { wedding_id: weddingId } });
      if (currentTotal + req.files.length > MAX_GALLERY_PHOTOS) {
        await cleanupUploadedFiles();
        const remaining = Math.max(0, MAX_GALLERY_PHOTOS - currentTotal);
        return errorResponse(
          res,
          remaining === 0
            ? `Maksimal ${MAX_GALLERY_PHOTOS} foto galeri sudah tercapai.`
            : `Maksimal ${MAX_GALLERY_PHOTOS} foto galeri per undangan (tersisa ${remaining} slot).`,
          400
        );
      }

      const photoPaths = req.files.map((file) => `/uploads/moments/${file.filename}`);
      const insertedMoments = await InvitationModel.addMoments(weddingId, photoPaths, type);

      successResponse(
        res,
        {
          message: `Foto berhasil ditambahkan ke ${type}`,
          data: photoPaths,
          moments: insertedMoments,
        },
        201
      );
    } catch (error) {
      await cleanupUploadedFiles();
      next(error);
    }
  }

  async deleteMoment(req, res, next) {
    try {
      const { weddingId, momentId } = req.params;

      const wedding = await WeddingInfo.findByPk(weddingId, {
        attributes: ['id', 'user_id'],
        raw: true,
      });
      if (!wedding) {
        return errorResponse(res, 'Undangan tidak ditemukan', 404);
      }
      if (wedding.user_id !== req.user.id && req.user.role !== 'admin') {
        return errorResponse(res, 'Akses tidak sah', 403);
      }

      const deleted = await InvitationModel.deleteMoment(weddingId, momentId);
      if (!deleted) {
        return errorResponse(res, 'Foto tidak ditemukan', 404);
      }

      await deleteMomentFile(deleted.photo_url);

      successResponse(res, {
        message: 'Foto galeri berhasil dihapus',
        data: deleted,
      });
    } catch (error) {
      next(error);
    }
  }

  async upsertBrideGroom(req, res, next) {
    const cleanupUploadedFile = async () => {
      if (req.file) {
        try {
          await storageService.cleanupMulterFile(req.file);
        } catch (e) {}
      }
    };

    try {
      const { weddingId, type } = req.params;
      const data = { ...req.body };

      const existingRow = await BrideGroom.findOne({
        where: { wedding_id: weddingId, type },
        attributes: ['photo_url'],
        raw: true,
      });
      const previousPhotoUrl = existingRow?.photo_url || null;

      if (req.file) {
        data.photo_url = `/uploads/profiles/${req.file.filename}`;
      } else if (data.photo_url === '') {
        data.photo_url = null;
      }

      const result = await InvitationModel.upsertBrideGroom(weddingId, type, data);
      if (!result) {
        await cleanupUploadedFile();
        return errorResponse(res, 'Tidak ada data untuk disimpan atau diperbarui', 400);
      }

      if (
        previousPhotoUrl &&
        data.photo_url !== undefined &&
        previousPhotoUrl !== data.photo_url
      ) {
        const cleanPrev = previousPhotoUrl.replace(/^https?:\/\/[^/]+/, '');
        if (cleanPrev.startsWith('/uploads/profiles/')) {
          try {
            const used = await BrideGroom.findOne({
              where: { photo_url: cleanPrev },
              attributes: ['id'],
              raw: true,
            });
            if (!used) {
              await storageService.deleteFile(cleanPrev);
            }
          } catch (err) {
            console.error('Failed to delete old profile photo:', err.message);
          }
        }
      }

      successResponse(res, {
        message: `Data mempelai ${type} berhasil disimpan/diperbarui`,
        data,
      });
    } catch (error) {
      await cleanupUploadedFile();
      next(error);
    }
  }

  async uploadStoryPhoto(req, res, next) {
    const cleanupUploadedFile = async () => {
      if (req.file) {
        try {
          await storageService.cleanupMulterFile(req.file);
        } catch (e) {}
      }
    };

    try {
      const { weddingId } = req.params;
      if (!req.file) {
        return errorResponse(res, 'File foto cerita harus diunggah.', 400);
      }

      const wedding = await WeddingInfo.findByPk(weddingId, {
        attributes: ['id', 'user_id'],
        raw: true,
      });
      if (!wedding) {
        await cleanupUploadedFile();
        return errorResponse(res, 'Undangan tidak ditemukan', 404);
      }
      if (wedding.user_id !== req.user.id && req.user.role !== 'admin') {
        await cleanupUploadedFile();
        return errorResponse(res, 'Akses tidak sah', 403);
      }

      const photoUrl = `/uploads/stories/${req.file.filename}`;

      if (req.body.previous_url && req.body.previous_url !== photoUrl) {
        await deleteStoryFile(req.body.previous_url);
      }

      successResponse(
        res,
        {
          message: 'Foto cerita berhasil diunggah',
          data: { photo_url: photoUrl },
        },
        201
      );
    } catch (error) {
      await cleanupUploadedFile();
      next(error);
    }
  }

  async deleteStoryPhoto(req, res, next) {
    try {
      const { weddingId } = req.params;
      const { photo_url } = req.body || {};

      const wedding = await WeddingInfo.findByPk(weddingId, {
        attributes: ['id', 'user_id'],
        raw: true,
      });
      if (!wedding) {
        return errorResponse(res, 'Undangan tidak ditemukan', 404);
      }
      if (wedding.user_id !== req.user.id && req.user.role !== 'admin') {
        return errorResponse(res, 'Akses tidak sah', 403);
      }

      if (photo_url) {
        await deleteStoryFile(photo_url);
      }

      successResponse(res, { message: 'Foto cerita berhasil dihapus' });
    } catch (error) {
      next(error);
    }
  }

  async addLoveStory(req, res, next) {
    try {
      const { weddingId } = req.params;
      const { title, story_date, description, order_index, photo_url } = req.body;

      if (!title || !description) {
        return errorResponse(res, 'Judul (title) dan keterangan (description) harus diisi', 400);
      }

      const data = {
        title,
        story_date: story_date || '',
        description,
        order_index: order_index ? parseInt(order_index) : 0,
        photo_url: req.file ? `/uploads/stories/${req.file.filename}` : photo_url || null,
      };

      const insertId = await InvitationModel.addLoveStory(weddingId, data);

      successResponse(
        res,
        {
          message: 'Cerita perjalanan cinta berhasil ditambahkan',
          data: { id: insertId, ...data },
        },
        201
      );
    } catch (error) {
      next(error);
    }
  }

  async updateLoveStory(req, res, next) {
    try {
      const { id } = req.params;
      const { title, story_date, description, order_index, photo_url } = req.body;

      const existingRow = await LoveStory.findByPk(id, {
        attributes: ['id', 'photo_url'],
        raw: true,
      });
      if (!existingRow) {
        return errorResponse(res, 'Cerita tidak ditemukan', 404);
      }
      const previousPhotoUrl = existingRow.photo_url || null;

      const data = {};
      if (title !== undefined) data.title = title;
      if (story_date !== undefined) data.story_date = story_date;
      if (description !== undefined) data.description = description;
      if (order_index !== undefined) data.order_index = parseInt(order_index);
      if (req.file) {
        data.photo_url = `/uploads/stories/${req.file.filename}`;
      } else if (photo_url !== undefined) {
        data.photo_url = photo_url || null;
      }

      const result = await InvitationModel.updateLoveStory(id, data);
      if (!result) {
        return errorResponse(res, 'Cerita tidak ditemukan atau tidak ada data yang diperbarui', 404);
      }

      if (previousPhotoUrl && data.photo_url !== undefined && previousPhotoUrl !== data.photo_url) {
        await deleteStoryFile(previousPhotoUrl);
      }

      successResponse(res, {
        message: 'Cerita perjalanan cinta berhasil diperbarui',
        data: { id: Number(id), ...data },
      });
    } catch (error) {
      next(error);
    }
  }

  async addComment(req, res, next) {
    try {
      const { weddingId } = req.params;
      const { guest_name, will_attend, jumlah_tamu, message } = req.body;

      if (!guest_name) {
        return errorResponse(res, 'Nama tamu wajib diisi', 400);
      }

      const normalizedAttend =
        will_attend === undefined || will_attend === null
          ? null
          : typeof will_attend === 'boolean'
            ? will_attend
              ? 1
              : 0
            : Number(will_attend);

      await GuestAttendance.create({
        wedding_id: weddingId,
        guest_name,
        will_attend: normalizedAttend,
        jumlah_tamu: jumlah_tamu !== undefined ? parseInt(jumlah_tamu) : 1,
        message: message || null,
      });

      successResponse(res, { message: 'Komentar/kehadiran berhasil dikirim' }, 201);
    } catch (error) {
      next(error);
    }
  }

  async addCommentWithSelfie(req, res, next) {
    try {
      const { weddingId } = req.params;
      const { guest_name, will_attend, jumlah_tamu, message, passcode } = req.body;

      if (!guest_name) {
        return errorResponse(res, 'Nama tamu wajib diisi', 400);
      }

      let photoSelfieUrl = null;
      if (req.file) {
        photoSelfieUrl = `/uploads/selfies/${req.file.filename}`;
      }

      await GuestAttendance.create({
        wedding_id: weddingId,
        guest_name,
        will_attend:
          will_attend !== undefined && will_attend !== 'null' && will_attend !== ''
            ? parseInt(will_attend)
            : null,
        jumlah_tamu: jumlah_tamu !== undefined ? parseInt(jumlah_tamu) : 1,
        message: message || null,
        photo_selfie_url: photoSelfieUrl,
        passcode: passcode || null,
      });

      successResponse(
        res,
        { message: 'Ucapan & selfie berhasil dikirim', photo_selfie_url: photoSelfieUrl },
        201
      );
    } catch (error) {
      next(error);
    }
  }

  async getLiveFeed(req, res, next) {
    try {
      const { weddingId } = req.params;
      const rows = await GuestAttendance.findAll({
        where: {
          wedding_id: weddingId,
          photo_selfie_url: { [Op.ne]: null },
        },
        attributes: ['id', 'guest_name', 'message', 'photo_selfie_url', 'comment_date'],
        order: [['comment_date', 'DESC']],
        raw: true,
      });
      successResponse(res, { data: rows });
    } catch (error) {
      next(error);
    }
  }

  async deleteLoveStory(req, res, next) {
    try {
      const { id } = req.params;
      const existingRow = await LoveStory.findByPk(id, {
        attributes: ['photo_url'],
        raw: true,
      });
      const oldPhotoUrl = existingRow?.photo_url || null;

      const result = await InvitationModel.deleteLoveStory(id);

      if (!result) {
        return errorResponse(res, 'Cerita tidak ditemukan', 404);
      }

      if (oldPhotoUrl) {
        await deleteStoryFile(oldPhotoUrl);
      }

      successResponse(res, { message: 'Cerita perjalanan cinta berhasil dihapus' });
    } catch (error) {
      next(error);
    }
  }

  async getDefaultAvatars(req, res, next) {
    try {
      const rows = await DefaultAvatar.findAll({
        order: [['id', 'ASC']],
        raw: true,
      });
      successResponse(res, {
        message: 'Avatars fetched successfully',
        data: rows,
      });
    } catch (error) {
      next(error);
    }
  }

  async uploadDefaultAvatar(req, res, next) {
    try {
      const { name, gender } = req.body;
      if (!name || !gender) {
        return errorResponse(res, 'Nama avatar dan gender harus diisi.', 400);
      }
      if (!['groom', 'bride'].includes(gender)) {
        return errorResponse(res, 'Gender harus berupa "groom" atau "bride".', 400);
      }
      if (!req.file) {
        return errorResponse(res, 'File foto avatar harus diunggah.', 400);
      }

      const photoUrl = `/uploads/default_avatars/${req.file.filename}`;
      const created = await DefaultAvatar.create({
        name,
        gender,
        photo_url: photoUrl,
      });

      successResponse(
        res,
        {
          message: 'Avatar default berhasil ditambahkan',
          data: {
            id: created.id,
            name,
            gender,
            photo_url: photoUrl,
          },
        },
        201
      );
    } catch (error) {
      next(error);
    }
  }

  async getDefaultMusic(req, res, next) {
    try {
      const { category, type } = req.query;
      const targetCategory = category || type;

      const where = {};
      if (targetCategory && targetCategory !== 'all') {
        where.category = targetCategory;
      }

      const rows = await DefaultMusic.findAll({
        where,
        order: [['id', 'ASC']],
        raw: true,
      });
      successResponse(res, {
        message: 'Daftar lagu default berhasil diambil',
        data: rows,
      });
    } catch (error) {
      next(error);
    }
  }

  async addDefaultMusic(req, res, next) {
    try {
      const { title: bodyTitle, artist, category, type } = req.body;

      if (!req.file) {
        return errorResponse(res, 'File musik harus diunggah.', 400);
      }

      const musicCategory = category || type || 'wedding';
      const musicUrl = `/uploads/music/${req.file.filename}`;
      const originalTitle = path.basename(
        req.file.originalname,
        path.extname(req.file.originalname)
      );
      const title = bodyTitle || originalTitle;

      const created = await DefaultMusic.create({
        title,
        artist: artist || null,
        category: musicCategory,
        url: musicUrl,
      });

      successResponse(
        res,
        {
          message: 'Lagu default berhasil ditambahkan',
          data: {
            id: created.id,
            title,
            artist: artist || null,
            category: musicCategory,
            url: musicUrl,
          },
        },
        201
      );
    } catch (error) {
      next(error);
    }
  }

  async uploadMusicFile(req, res, next) {
    try {
      if (!req.file) {
        return errorResponse(res, 'File musik harus diunggah.', 400);
      }

      const musicUrl = `/uploads/custom_music/${req.file.filename}`;
      const originalTitle = path.basename(
        req.file.originalname,
        path.extname(req.file.originalname)
      );
      const title = req.body.title || originalTitle;

      if (req.body.previous_url) {
        await deleteCustomMusicFile(req.body.previous_url);
      }

      successResponse(
        res,
        {
          message: 'File musik berhasil diunggah',
          data: {
            title,
            url: musicUrl,
          },
        },
        201
      );
    } catch (error) {
      next(error);
    }
  }

  // ── Default Blessings ──────────────────────────────────────────
  async getDefaultBlessings(req, res, next) {
    try {
      const rows = await DefaultBlessing.findAll({
        order: [['id', 'ASC']],
        raw: true,
      });
      successResponse(res, { message: 'Daftar ucapan default berhasil diambil', data: rows });
    } catch (error) {
      next(error);
    }
  }

  async addDefaultBlessing(req, res, next) {
    try {
      const { content } = req.body;
      if (!content) return errorResponse(res, 'Konten ucapan harus diisi.', 400);
      const created = await DefaultBlessing.create({ content });
      successResponse(
        res,
        { message: 'Ucapan default berhasil ditambahkan', data: { id: created.id, content } },
        201
      );
    } catch (error) {
      next(error);
    }
  }

  // ── Default Quotes ─────────────────────────────────────────────
  async getDefaultQuotes(req, res, next) {
    try {
      const rows = await DefaultQuote.findAll({
        order: [['id', 'ASC']],
        raw: true,
      });
      successResponse(res, { message: 'Daftar kutipan default berhasil diambil', data: rows });
    } catch (error) {
      next(error);
    }
  }

  async addDefaultQuote(req, res, next) {
    try {
      const { content, source } = req.body;
      if (!content) return errorResponse(res, 'Konten kutipan harus diisi.', 400);
      const created = await DefaultQuote.create({ content, source: source || null });
      successResponse(
        res,
        {
          message: 'Kutipan default berhasil ditambahkan',
          data: { id: created.id, content, source: source || null },
        },
        201
      );
    } catch (error) {
      next(error);
    }
  }

  // ── Default Cover Quotes ───────────────────────────────────────
  async getDefaultCoverQuotes(req, res, next) {
    try {
      const rows = await DefaultCoverQuote.findAll({
        order: [['id', 'ASC']],
        raw: true,
      });
      successResponse(res, {
        message: 'Daftar kutipan sampul default berhasil diambil',
        data: rows,
      });
    } catch (error) {
      next(error);
    }
  }

  async addDefaultCoverQuote(req, res, next) {
    try {
      const { content, source } = req.body;
      if (!content) return errorResponse(res, 'Konten kutipan sampul harus diisi.', 400);
      const created = await DefaultCoverQuote.create({ content, source: source || null });
      successResponse(
        res,
        {
          message: 'Kutipan sampul default berhasil ditambahkan',
          data: { id: created.id, content, source: source || null },
        },
        201
      );
    } catch (error) {
      next(error);
    }
  }

  async deleteComment(req, res, next) {
    try {
      const { weddingId, commentId } = req.params;

      const wedding = await WeddingInfo.findByPk(weddingId, {
        attributes: ['id', 'user_id'],
        raw: true,
      });
      if (!wedding) {
        return errorResponse(res, 'Undangan tidak ditemukan', 404);
      }
      if (wedding.user_id !== req.user.id) {
        return errorResponse(res, 'Akses tidak sah', 403);
      }

      const deleted = await GuestAttendance.destroy({
        where: { id: commentId, wedding_id: weddingId },
      });
      if (deleted > 0) {
        successResponse(res, { message: 'Komentar/ucapan berhasil dihapus' });
      } else {
        errorResponse(res, 'Komentar tidak ditemukan', 404);
      }
    } catch (error) {
      next(error);
    }
  }

  async deleteDraft(req, res, next) {
    try {
      const { id } = req.params;

      const wedding = await WeddingInfo.findByPk(id, {
        attributes: ['id', 'user_id', 'status'],
        raw: true,
      });
      if (!wedding) {
        return errorResponse(res, 'Undangan tidak ditemukan', 404);
      }

      if (wedding.user_id !== req.user.id && req.user.role !== 'admin') {
        return errorResponse(res, 'Akses tidak sah', 403);
      }

      if (wedding.status !== 'draft') {
        return errorResponse(res, 'Hanya undangan berstatus draft yang dapat dihapus.', 400);
      }

      const { deleted, filesToCleanup } = await InvitationModel.deleteDraft(id);
      if (!deleted) {
        return errorResponse(res, 'Draft undangan tidak dapat dihapus.', 400);
      }

      // Safely clean up uploaded files belonging only to this deleted draft
      if (filesToCleanup) {
        const unlinkIfSafe = async (rawUrl, allowedPrefix, ModelClass, column) => {
          if (!rawUrl || typeof rawUrl !== 'string') return;
          const cleanUrl = rawUrl.replace(/^https?:\/\/[^/]+/, '');
          if (!cleanUrl.startsWith(allowedPrefix)) return;
          try {
            if (ModelClass && column) {
              const used = await ModelClass.findOne({
                where: { [column]: cleanUrl },
                attributes: ['id'],
                raw: true,
              });
              if (used) return;
            }
            await storageService.deleteFile(cleanUrl);
          } catch (err) {
            console.error('Failed to cleanup draft asset:', err.message);
          }
        };

        for (const p of filesToCleanup.profiles) {
          await unlinkIfSafe(p, '/uploads/profiles/', BrideGroom, 'photo_url');
        }
        for (const m of filesToCleanup.moments) {
          await deleteMomentFile(m);
        }
        for (const s of filesToCleanup.stories) {
          await deleteStoryFile(s);
        }
        for (const mu of filesToCleanup.music) {
          await deleteCustomMusicFile(mu);
        }
        for (const sf of filesToCleanup.selfies) {
          await unlinkIfSafe(sf, '/uploads/selfies/', GuestAttendance, 'photo_selfie_url');
        }
      }

      successResponse(res, { message: 'Draft undangan berhasil dihapus' });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new InvitationController();
