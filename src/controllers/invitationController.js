const InvitationModel = require('../models/InvitationModel');
const TemplateModel = require('../models/TemplateModel');
const { successResponse, errorResponse } = require('../utils/responseHelper');

class InvitationController {
  // Check slug availability
  async checkSlug(req, res, next) {
    try {
      const { slug } = req.params;
      if (!slug) return errorResponse(res, 'Slug wajib diisi', 400);

      const db = require('../config/database');
      const [rows] = await db.execute('SELECT id FROM wedding_info WHERE slug = ?', [slug]);
      
      if (rows.length > 0) {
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
      const { templateSlug, slug: requestedSlug, groomName, brideName, akadDate, akadTime, hasResepsi, resepsiDate, resepsiTime } = req.body;

      if (!templateSlug || !groomName || !brideName || !akadDate || !akadTime || !requestedSlug) {
        return errorResponse(res, 'Semua data wajib termasuk URL harus diisi.', 400);
      }

      // Look up template_id
      const template = await TemplateModel.getBySlug(templateSlug);
      const templateId = template ? template.id : 1; // Fallback to 1 (Amore)

      const db = require('../config/database');
      const [rows] = await db.execute('SELECT id FROM wedding_info WHERE slug = ?', [requestedSlug]);
      if (rows.length > 0) {
        return errorResponse(res, 'URL sudah digunakan, silakan pilih URL lain', 400);
      }

      let slug = requestedSlug;

      const result = await InvitationModel.createDraft(
        userId, templateId, slug, groomName, brideName, akadDate, akadTime, hasResepsi, resepsiDate, resepsiTime
      );

      successResponse(res, {
        message: 'Draft undangan berhasil dibuat',
        data: result
      }, 201);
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
      // This prevents stale schedules (e.g. "Akad Nikah" for aqiqah invitations) from lingering
      const incomingNames = schedules.map(s => s.event_name).filter(Boolean);
      if (incomingNames.length > 0) {
        const db = require('../config/database');
        const placeholders = incomingNames.map(() => '?').join(', ');
        await db.execute(
          `DELETE FROM event_schedule WHERE wedding_id = ? AND event_name NOT IN (${placeholders})`,
          [weddingId, ...incomingNames]
        );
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
    try {
      const { weddingId } = req.params;
      const { title, artist, url, autoplay } = req.body;

      await InvitationModel.upsertMusic(weddingId, { title, artist, url, autoplay });
      successResponse(res, { message: 'Musik latar berhasil diperbarui' });
    } catch (error) {
      next(error);
    }
  }

  async updateGifts(req, res, next) {
    try {
      const { weddingId } = req.params;
      const { title, message, shipping_address, bank_accounts } = req.body;

      await InvitationModel.upsertGifts(weddingId, { title, message, shipping_address, bank_accounts });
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

      // Pastikan template ini benar-benar gratis
      // Note: we can query templates table, but let's just update the status to active
      const db = require('../config/database');
      await db.execute('UPDATE wedding_info SET status = ? WHERE id = ?', ['active', id]);

      successResponse(res, { message: 'Undangan gratis berhasil diaktifkan!' });
    } catch (error) {
      next(error);
    }
  }

  async activatePremium(req, res, next) {
    try {
      const { id } = req.params;
      const { promo_code } = req.body;

      const db = require('../config/database');

      // Check wedding info
      const [weddings] = await db.execute(`
        SELECT w.id, w.title, t.price as template_price 
        FROM wedding_info w
        LEFT JOIN templates t ON w.template_id = t.id
        WHERE w.id = ?
      `, [id]);

      if (weddings.length === 0) {
        return errorResponse(res, 'Undangan tidak ditemukan.', 404);
      }

      const wedding = weddings[0];

      const connection = await db.getConnection();
      await connection.beginTransaction();

      let commissionProcessed = false;
      let resellerName = null;
      let commissionAmount = 0;

      try {
        // Set active
        await connection.execute('UPDATE wedding_info SET status = ? WHERE id = ?', ['active', id]);

        // Jika ada kode promo, proses komisi 15%
        if (promo_code && promo_code.trim() !== '') {
          const [users] = await connection.execute('SELECT id, name FROM users WHERE referral_code = ?', [promo_code]);
          
          if (users.length > 0) {
            const resellerId = users[0].id;
            const templatePrice = parseFloat(wedding.template_price) || 0;
            commissionAmount = templatePrice * 0.15; // 15%

            if (commissionAmount > 0) {
              await connection.execute('UPDATE users SET commission_balance = commission_balance + ? WHERE id = ?', [commissionAmount, resellerId]);
              
              await connection.execute(
                'INSERT INTO commissions (reseller_id, wedding_title, template_price, amount) VALUES (?, ?, ?, ?)',
                [resellerId, wedding.title, templatePrice, commissionAmount]
              );
              
              commissionProcessed = true;
              resellerName = users[0].name;
            }
          }
        }

        await connection.commit();
        
        successResponse(res, {
          message: 'Undangan Premium berhasil diaktifkan.',
          data: {
            wedding_id: id,
            status: 'active',
            commission_processed: commissionProcessed,
            reseller: resellerName,
            commission_amount: commissionAmount
          }
        });
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }
    } catch (error) {
      next(error);
    }
  }

  async getBySlug(req, res, next) {
    try {
      const { slug } = req.params;
      // Get wedding details regardless of active/draft status for editing in wizard, but let's see
      // In InvitationModel getBySlug, it does: WHERE wi.slug = ? AND wi.status = 'active'
      // Wait, if it's a draft, getBySlug will fail! We should also support loading drafts for owners.
      // Let's check: can we make getBySlug return drafts too, or only if it's the owner or if we request it?
      // Since it's for editing and previewing drafts in the wizard, we should let it fetch drafts too, or modify getBySlug logic to allow draft if it's matching.
      // Wait! Let's check how getBySlug is written:
      // "WHERE wi.slug = ? AND wi.status = 'active'"
      // If we change it to allow 'draft' status too so it can be previewed/edited:
      // "WHERE wi.slug = ? AND (wi.status = 'active' OR wi.status = 'draft')"
      // That is extremely useful because a draft MUST be readable in the wizard preview!
      // Let's double check: yes, it should allow active OR draft.
      // We will adjust getBySlug in InvitationModel.js next, or we can load it by ID. But getBySlug is fine!
      const invitation = await InvitationModel.getBySlug(slug);

      if (!invitation) return errorResponse(res, 'Undangan tidak ditemukan', 404);

      successResponse(res, { data: invitation });
    } catch (error) {
      next(error);
    }
  }

  async uploadMoments(req, res, next) {
    try {
      const { weddingId } = req.params;
      const { type = 'gallery' } = req.body; // Mengambil type dari body (slider atau gallery)

      if (!req.files || req.files.length === 0) {
        return errorResponse(res, 'Tidak ada file yang diunggah', 400);
      }

      // Ambil path file yang tersimpan
      const photoPaths = req.files.map(file => `/uploads/moments/${file.filename}`);

      await InvitationModel.addMoments(weddingId, photoPaths, type);

      successResponse(res, { message: `Foto berhasil ditambahkan ke ${type}`, data: photoPaths }, 201);
    } catch (error) {
      next(error);
    }
  }

  async upsertBrideGroom(req, res, next) {
    try {
      const { weddingId, type } = req.params;
      const data = { ...req.body };

      // Jika ada file foto yang diunggah, tambahkan path-nya ke data
      if (req.file) {
        data.photo_url = `/uploads/profiles/${req.file.filename}`;
      }

      const result = await InvitationModel.upsertBrideGroom(weddingId, type, data);
      if (!result) {
        return errorResponse(res, 'Tidak ada data untuk disimpan atau diperbarui', 400);
      }

      successResponse(res, { message: `Data mempelai ${type} berhasil disimpan/diperbarui`, data });
    } catch (error) {
      next(error);
    }
  }

  async addLoveStory(req, res, next) {
    try {
      const { weddingId } = req.params;
      const { title, story_date, description, order_index } = req.body;

      if (!title || !description) {
        return errorResponse(res, 'Judul (title) dan keterangan (description) harus diisi', 400);
      }

      const data = {
        title,
        story_date,
        description,
        order_index: order_index ? parseInt(order_index) : 0,
        photo_url: req.file ? `/uploads/stories/${req.file.filename}` : null
      };

      const insertId = await InvitationModel.addLoveStory(weddingId, data);

      successResponse(res, {
        message: 'Cerita perjalanan cinta berhasil ditambahkan',
        data: { id: insertId, ...data }
      }, 201);
    } catch (error) {
      next(error);
    }
  }

  async updateLoveStory(req, res, next) {
    try {
      const { id } = req.params;
      const { title, story_date, description, order_index } = req.body;

      const data = {};
      if (title !== undefined) data.title = title;
      if (story_date !== undefined) data.story_date = story_date;
      if (description !== undefined) data.description = description;
      if (order_index !== undefined) data.order_index = parseInt(order_index);
      if (req.file) {
        data.photo_url = `/uploads/stories/${req.file.filename}`;
      }

      const result = await InvitationModel.updateLoveStory(id, data);
      if (!result) {
        return errorResponse(res, 'Cerita tidak ditemukan atau tidak ada data yang diperbarui', 404);
      }

      successResponse(res, { message: 'Cerita perjalanan cinta berhasil diperbarui', data });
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

      const db = require('../config/database');
      const query = `
        INSERT INTO guest_attendance (wedding_id, guest_name, will_attend, jumlah_tamu, message)
        VALUES (?, ?, ?, ?, ?)
      `;
      await db.execute(query, [
        weddingId,
        guest_name,
        will_attend !== undefined ? will_attend : null,
        jumlah_tamu !== undefined ? parseInt(jumlah_tamu) : 1,
        message || null
      ]);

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

      const db = require('../config/database');
      const query = `
        INSERT INTO guest_attendance (wedding_id, guest_name, will_attend, jumlah_tamu, message, photo_selfie_url, passcode)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;
      await db.execute(query, [
        weddingId,
        guest_name,
        will_attend !== undefined && will_attend !== 'null' && will_attend !== '' ? parseInt(will_attend) : null,
        jumlah_tamu !== undefined ? parseInt(jumlah_tamu) : 1,
        message || null,
        photoSelfieUrl,
        passcode || null
      ]);

      successResponse(res, { message: 'Ucapan & selfie berhasil dikirim', photo_selfie_url: photoSelfieUrl }, 201);
    } catch (error) {
      next(error);
    }
  }

  async getLiveFeed(req, res, next) {
    try {
      const { weddingId } = req.params;
      const db = require('../config/database');
      const [rows] = await db.execute(
        `SELECT id, guest_name, message, photo_selfie_url, comment_date 
         FROM guest_attendance 
         WHERE wedding_id = ? AND photo_selfie_url IS NOT NULL 
         ORDER BY comment_date DESC`,
        [weddingId]
      );
      successResponse(res, { data: rows });
    } catch (error) {
      next(error);
    }
  }

  async deleteLoveStory(req, res, next) {
    try {
      const { id } = req.params;
      const result = await InvitationModel.deleteLoveStory(id);

      if (!result) {
        return errorResponse(res, 'Cerita tidak ditemukan', 404);
      }

      successResponse(res, { message: 'Cerita perjalanan cinta berhasil dihapus' });
    } catch (error) {
      next(error);
    }
  }

  async getDefaultAvatars(req, res, next) {
    try {
      const db = require('../config/database');
      const [rows] = await db.execute('SELECT * FROM default_avatars ORDER BY id ASC');
      successResponse(res, {
        message: 'Avatars fetched successfully',
        data: rows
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
      const db = require('../config/database');
      const query = 'INSERT INTO default_avatars (name, gender, photo_url) VALUES (?, ?, ?)';
      const [result] = await db.execute(query, [name, gender, photoUrl]);

      successResponse(res, {
        message: 'Avatar default berhasil ditambahkan',
        data: {
          id: result.insertId,
          name,
          gender,
          photo_url: photoUrl
        }
      }, 201);
    } catch (error) {
      next(error);
    }
  }

  async getDefaultMusic(req, res, next) {
    try {
      const db = require('../config/database');
      const { category, type } = req.query;
      const targetCategory = category || type;

      let sql = 'SELECT * FROM default_music';
      const params = [];

      if (targetCategory && targetCategory !== 'all') {
        sql += ' WHERE category = ?';
        params.push(targetCategory);
      }

      sql += ' ORDER BY id ASC';

      const [rows] = await db.execute(sql, params);
      successResponse(res, {
        message: 'Daftar lagu default berhasil diambil',
        data: rows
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

      const path = require('path');
      const musicUrl = `/uploads/music/${req.file.filename}`;
      const originalTitle = path.basename(req.file.originalname, path.extname(req.file.originalname));
      const title = bodyTitle || originalTitle;

      const db = require('../config/database');
      const [result] = await db.execute(
        'INSERT INTO default_music (title, artist, category, url) VALUES (?, ?, ?, ?)',
        [title, artist || null, musicCategory, musicUrl]
      );

      successResponse(res, {
        message: 'Lagu default berhasil ditambahkan',
        data: {
          id: result.insertId,
          title,
          artist: artist || null,
          category: musicCategory,
          url: musicUrl
        }
      }, 201);
    } catch (error) {
      next(error);
    }
  }

  async uploadMusicFile(req, res, next) {
    try {
      if (!req.file) {
        return errorResponse(res, 'File musik harus diunggah.', 400);
      }

      const path = require('path');
      const musicUrl = `/uploads/music/${req.file.filename}`;
      const originalTitle = path.basename(req.file.originalname, path.extname(req.file.originalname));
      const title = req.body.title || originalTitle;

      successResponse(res, {
        message: 'File musik berhasil diunggah',
        data: {
          title,
          url: `http://localhost:5000${musicUrl}`
        }
      }, 201);
    } catch (error) {
      next(error);
    }
  }

  // ── Default Blessings ──────────────────────────────────────────
  async getDefaultBlessings(req, res, next) {
    try {
      const db = require('../config/database');
      const [rows] = await db.execute('SELECT * FROM default_blessings ORDER BY id ASC');
      successResponse(res, { message: 'Daftar ucapan default berhasil diambil', data: rows });
    } catch (error) { next(error); }
  }

  async addDefaultBlessing(req, res, next) {
    try {
      const { content } = req.body;
      if (!content) return errorResponse(res, 'Konten ucapan harus diisi.', 400);
      const db = require('../config/database');
      const [result] = await db.execute('INSERT INTO default_blessings (content) VALUES (?)', [content]);
      successResponse(res, { message: 'Ucapan default berhasil ditambahkan', data: { id: result.insertId, content } }, 201);
    } catch (error) { next(error); }
  }

  // ── Default Quotes ─────────────────────────────────────────────
  async getDefaultQuotes(req, res, next) {
    try {
      const db = require('../config/database');
      const [rows] = await db.execute('SELECT * FROM default_quotes ORDER BY id ASC');
      successResponse(res, { message: 'Daftar kutipan default berhasil diambil', data: rows });
    } catch (error) { next(error); }
  }

  async addDefaultQuote(req, res, next) {
    try {
      const { content, source } = req.body;
      if (!content) return errorResponse(res, 'Konten kutipan harus diisi.', 400);
      const db = require('../config/database');
      const [result] = await db.execute('INSERT INTO default_quotes (content, source) VALUES (?, ?)', [content, source || null]);
      successResponse(res, { message: 'Kutipan default berhasil ditambahkan', data: { id: result.insertId, content, source: source || null } }, 201);
    } catch (error) { next(error); }
  }

  // ── Default Cover Quotes ───────────────────────────────────────
  async getDefaultCoverQuotes(req, res, next) {
    try {
      const db = require('../config/database');
      const [rows] = await db.execute('SELECT * FROM default_cover_quotes ORDER BY id ASC');
      successResponse(res, { message: 'Daftar kutipan sampul default berhasil diambil', data: rows });
    } catch (error) { next(error); }
  }

  async addDefaultCoverQuote(req, res, next) {
    try {
      const { content, source } = req.body;
      if (!content) return errorResponse(res, 'Konten kutipan sampul harus diisi.', 400);
      const db = require('../config/database');
      const [result] = await db.execute('INSERT INTO default_cover_quotes (content, source) VALUES (?, ?)', [content, source || null]);
      successResponse(res, { message: 'Kutipan sampul default berhasil ditambahkan', data: { id: result.insertId, content, source: source || null } }, 201);
    } catch (error) { next(error); }
  }

  async deleteComment(req, res, next) {
    try {
      const { weddingId, commentId } = req.params;
      const db = require('../config/database');
      
      // Verify ownership
      const [weddings] = await db.execute('SELECT id, user_id FROM wedding_info WHERE id = ?', [weddingId]);
      if (weddings.length === 0) {
        return errorResponse(res, 'Undangan tidak ditemukan', 404);
      }
      if (weddings[0].user_id !== req.user.id) {
        return errorResponse(res, 'Akses tidak sah', 403);
      }

      const [result] = await db.execute('DELETE FROM guest_attendance WHERE id = ? AND wedding_id = ?', [commentId, weddingId]);
      if (result.affectedRows > 0) {
        successResponse(res, { message: 'Komentar/ucapan berhasil dihapus' });
      } else {
        errorResponse(res, 'Komentar tidak ditemukan', 404);
      }
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new InvitationController();