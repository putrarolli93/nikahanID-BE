const db = require('../config/database');

class InvitationModel {
  static async getById(id) {
    const query = `SELECT * FROM wedding_info WHERE id = ?`;
    const [rows] = await db.execute(query, [id]);
    return rows[0];
  }

  static async getBySlug(slug) {
    const query = `
      SELECT 
        wi.*, 
        t.name as template_name, 
        t.slug as template_slug,
        t.preview_url as template_preview_url,
        t.price as template_price,
        t.is_premium as template_is_premium,
        t.is_guestbook_active as template_is_guestbook_active
      FROM wedding_info wi
      JOIN templates t ON wi.template_id = t.id
      WHERE wi.slug = ? AND (wi.status = 'active' OR wi.status = 'draft')
    `;
    const [rows] = await db.execute(query, [slug]);
    const invitation = rows[0];

    if (!invitation) return null;

    const weddingId = invitation.id;

    // Ambil semua data terkait secara paralel
    const [
      brideGroom,
      quotes,
      blessings,
      schedules,
      moments,
      music,
      giftInfo,
      guestAttendance,
      loveStories
    ] = await Promise.all([
      db.execute('SELECT * FROM bride_groom WHERE wedding_id = ?', [weddingId]),
      db.execute('SELECT * FROM quotes WHERE wedding_id = ?', [weddingId]),
      db.execute('SELECT * FROM blessings WHERE wedding_id = ?', [weddingId]),
      db.execute('SELECT * FROM event_schedule WHERE wedding_id = ?', [weddingId]),
      db.execute('SELECT * FROM moments WHERE wedding_id = ? ORDER BY id ASC', [weddingId]),
      db.execute('SELECT * FROM music WHERE wedding_id = ?', [weddingId]),
      db.execute('SELECT * FROM gift_info WHERE wedding_id = ?', [weddingId]),
      db.execute('SELECT * FROM guest_attendance WHERE wedding_id = ? ORDER BY comment_date DESC', [weddingId]),
      db.execute('SELECT * FROM love_stories WHERE wedding_id = ? ORDER BY order_index ASC', [weddingId])
    ]);

    // Khusus untuk gift_info, kita ambil juga data bank_account-nya jika ada
    const gifts = giftInfo[0];
    if (gifts && gifts.length > 0) {
      await Promise.all(gifts.map(async (gift) => {
        const [accounts] = await db.execute('SELECT * FROM bank_account WHERE gift_id = ?', [gift.id]);
        gift.bank_accounts = accounts;
      }));
    }

    // Susun objek data lengkap
    return {
      ...invitation,
      bride_groom: brideGroom[0],
      quotes: quotes[0],
      blessings: blessings[0],
      schedules: schedules[0],
      moments: moments[0],
      music: music[0] ? music[0][0] : null, // Biasanya cuma 1 lagu
      gifts: gifts,
      comments: guestAttendance[0],
      love_stories: loveStories[0]
    };
  }

  static async getByUserId(userId) {
    const query = `
      SELECT 
        wi.id, wi.slug, wi.title, wi.status, wi.created_at, wi.updated_at,
        t.name as template_name, 
        t.slug as template_slug,
        t.preview_url as template_preview_url,
        t.price as template_price,
        t.is_premium as template_is_premium,
        t.is_guestbook_active as template_is_guestbook_active,
        (SELECT COUNT(*) FROM guests WHERE wedding_id = wi.id) as total_guests,
        (SELECT COUNT(*) FROM guests WHERE wedding_id = wi.id AND is_checked_in = 1) as checked_in_guests,
        (SELECT COUNT(*) FROM guest_attendance WHERE wedding_id = wi.id AND passcode IS NOT NULL AND passcode <> '') as total_wishes,
        (SELECT COUNT(*) FROM guest_attendance WHERE wedding_id = wi.id AND passcode IS NOT NULL AND passcode <> '' AND photo_selfie_url IS NOT NULL AND photo_selfie_url <> '') as selfie_wishes
      FROM wedding_info wi
      LEFT JOIN templates t ON wi.template_id = t.id
      WHERE wi.user_id = ?
      ORDER BY wi.updated_at DESC
    `;
    const [rows] = await db.execute(query, [userId]);
    return rows;
  }

  static async touchUpdatedAt(weddingId) {
    if (!weddingId) return;
    await db.execute('UPDATE wedding_info SET updated_at = NOW() WHERE id = ?', [weddingId]);
  }

  static async addMoments(weddingId, photoPaths, type = 'gallery') {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const inserted = [];
      for (const photoPath of photoPaths) {
        const [result] = await connection.execute(
          'INSERT INTO moments (wedding_id, photo_url, type) VALUES (?, ?, ?)',
          [weddingId, photoPath, type]
        );
        inserted.push({
          id: result.insertId,
          wedding_id: Number(weddingId),
          photo_url: photoPath,
          type
        });
      }
      await connection.execute('UPDATE wedding_info SET updated_at = NOW() WHERE id = ?', [weddingId]);
      await connection.commit();
      return inserted;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  static async deleteMoment(weddingId, momentId) {
    const [rows] = await db.execute(
      'SELECT id, photo_url, type FROM moments WHERE id = ? AND wedding_id = ?',
      [momentId, weddingId]
    );
    if (rows.length === 0) return null;

    const [result] = await db.execute(
      'DELETE FROM moments WHERE id = ? AND wedding_id = ?',
      [momentId, weddingId]
    );
    if (result.affectedRows > 0) {
      await this.touchUpdatedAt(weddingId);
      return rows[0];
    }
    return null;
  }

  static async upsertBrideGroom(weddingId, type, data) {
    // 1. Cek dulu apakah data mempelai sudah ada
    const [existing] = await db.execute(
      'SELECT id FROM bride_groom WHERE wedding_id = ? AND type = ?',
      [weddingId, type]
    );

    const allowedFields = [
      'full_name', 'nickname', 'description', 'mother_name',
      'father_name', 'address', 'instagram_username', 'photo_url'
    ];

    const fieldsToProcess = Object.keys(data).filter(key => allowedFields.includes(key));
    if (fieldsToProcess.length === 0) return false; // Tidak ada data valid untuk diproses

    let query;
    let queryParams;

    if (existing.length > 0) {
      // 2. Jika sudah ada, lakukan UPDATE
      const updateFields = fieldsToProcess.map(key => `${key} = ?`).join(', ');
      queryParams = fieldsToProcess.map(key => data[key]);
      queryParams.push(weddingId, type);
      query = `UPDATE bride_groom SET ${updateFields} WHERE wedding_id = ? AND type = ?`;
    } else {
      // 3. Jika belum ada, lakukan INSERT
      const insertData = { wedding_id: weddingId, type: type, full_name: '', ...data };
      const insertFields = Object.keys(insertData).filter(key => allowedFields.includes(key) || key === 'wedding_id' || key === 'type');
      queryParams = insertFields.map(key => insertData[key]);
      query = `INSERT INTO bride_groom (${insertFields.join(', ')}) VALUES (${insertFields.map(() => '?').join(', ')})`;
    }

    const [result] = await db.execute(query, queryParams);
    if (result.affectedRows > 0) {
      await this.touchUpdatedAt(weddingId);
    }
    return result.affectedRows > 0;
  }

  static async addLoveStory(weddingId, data) {
    const { title, story_date, description, photo_url, order_index = 0 } = data;
    const query = `
      INSERT INTO love_stories (wedding_id, title, story_date, description, photo_url, order_index)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await db.execute(query, [weddingId, title, story_date, description, photo_url, order_index]);
    await this.touchUpdatedAt(weddingId);
    return result.insertId;
  }

  static async updateLoveStory(id, data) {
    const allowedFields = ['title', 'story_date', 'description', 'photo_url', 'order_index'];
    const fieldsToUpdate = Object.keys(data).filter(key => allowedFields.includes(key));
    if (fieldsToUpdate.length === 0) return false;

    const setClause = fieldsToUpdate.map(key => `${key} = ?`).join(', ');
    const queryParams = fieldsToUpdate.map(key => data[key]);
    queryParams.push(id);

    const query = `UPDATE love_stories SET ${setClause} WHERE id = ?`;
    const [result] = await db.execute(query, queryParams);
    if (result.affectedRows > 0) {
      const [rows] = await db.execute('SELECT wedding_id FROM love_stories WHERE id = ?', [id]);
      if (rows[0]?.wedding_id) await this.touchUpdatedAt(rows[0].wedding_id);
    }
    return result.affectedRows > 0;
  }

  static async deleteLoveStory(id) {
    const [rows] = await db.execute('SELECT wedding_id FROM love_stories WHERE id = ?', [id]);
    const query = 'DELETE FROM love_stories WHERE id = ?';
    const [result] = await db.execute(query, [id]);
    if (result.affectedRows > 0 && rows[0]?.wedding_id) {
      await this.touchUpdatedAt(rows[0].wedding_id);
    }
    return result.affectedRows > 0;
  }

  static async createDraft(userId, templateId, slug, groomName, brideName, akadDate, akadTime, hasResepsi, resepsiDate, resepsiTime, akadEndTime = null, resepsiEndTime = null, category = 'wedding') {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      const isAqiqah = category === 'aqiqah';
      const isKhitan = category === 'khitan';
      const isChildEvent = isAqiqah || isKhitan;

      // 1. Insert into wedding_info
      const title = isAqiqah
        ? `Tasyakuran Aqiqah ${groomName}`
        : isKhitan
          ? `Tasyakuran Khitanan ${groomName}`
          : `The Wedding of ${groomName} & ${brideName}`;
      const queryWedding = `
        INSERT INTO wedding_info (user_id, template_id, slug, title, status)
        VALUES (?, ?, ?, ?, 'draft')
      `;
      const [resultWedding] = await connection.execute(queryWedding, [userId, templateId, slug, title]);
      const weddingId = resultWedding.insertId;

      // 2. Insert into bride_groom (groom / child)
      if (isChildEvent) {
        const queryChild = `
          INSERT INTO bride_groom (wedding_id, type, full_name, nickname)
          VALUES (?, 'groom', ?, ?)
        `;
        await connection.execute(queryChild, [weddingId, groomName, brideName || groomName.split(' ')[0]]);
      } else {
        const queryGroom = `
          INSERT INTO bride_groom (wedding_id, type, full_name)
          VALUES (?, 'groom', ?)
        `;
        await connection.execute(queryGroom, [weddingId, groomName]);

        // 3. Insert into bride_groom (bride - wedding only)
        const queryBride = `
          INSERT INTO bride_groom (wedding_id, type, full_name)
          VALUES (?, 'bride', ?)
        `;
        await connection.execute(queryBride, [weddingId, brideName]);
      }

      // 4. Insert into event_schedule (Primary event)
      const mainEventName = isAqiqah
        ? 'Tasyakuran & Aqiqah'
        : isKhitan
          ? 'Tasyakuran Khitanan'
          : 'Akad Nikah';
      const queryAkad = `
        INSERT INTO event_schedule (wedding_id, event_name, event_date, start_time, end_time)
        VALUES (?, ?, ?, ?, ?)
      `;
      await connection.execute(queryAkad, [weddingId, mainEventName, akadDate, akadTime, akadEndTime || null]);

      // 5. Insert into event_schedule (Resepsi, wedding only if hasResepsi)
      if (!isChildEvent && hasResepsi && resepsiDate && resepsiTime) {
        const queryResepsi = `
          INSERT INTO event_schedule (wedding_id, event_name, event_date, start_time, end_time)
          VALUES (?, 'Resepsi', ?, ?, ?)
        `;
        await connection.execute(queryResepsi, [weddingId, resepsiDate, resepsiTime, resepsiEndTime || null]);
      }

      await connection.commit();
      return { id: weddingId, slug };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  static async upsertEventSchedule(weddingId, schedules) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      for (const schedule of schedules) {
        const { event_name, event_address, google_map_link, event_date, start_time, end_time } = schedule;
        const [existing] = await connection.execute(
          'SELECT id FROM event_schedule WHERE wedding_id = ? AND event_name = ?',
          [weddingId, event_name]
        );
        if (existing.length > 0) {
          await connection.execute(
            `UPDATE event_schedule 
             SET event_address = ?, google_map_link = ?, event_date = ?, start_time = ?, end_time = ?
             WHERE wedding_id = ? AND event_name = ?`,
            [event_address || null, google_map_link || null, event_date || null, start_time || null, end_time || null, weddingId, event_name]
          );
        } else {
          await connection.execute(
            `INSERT INTO event_schedule (wedding_id, event_name, event_address, google_map_link, event_date, start_time, end_time)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [weddingId, event_name, event_address || null, google_map_link || null, event_date || null, start_time || null, end_time || null]
          );
        }
      }
      await connection.execute('UPDATE wedding_info SET updated_at = NOW() WHERE id = ?', [weddingId]);
      await connection.commit();
      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  static async upsertQuotes(weddingId, data) {
    const { content, source } = data;
    const [existing] = await db.execute('SELECT id FROM quotes WHERE wedding_id = ?', [weddingId]);
    let ok = false;
    if (existing.length > 0) {
      const [res] = await db.execute(
        'UPDATE quotes SET content = ?, source = ? WHERE wedding_id = ?',
        [content, source || null, weddingId]
      );
      ok = res.affectedRows > 0;
    } else {
      const [res] = await db.execute(
        'INSERT INTO quotes (wedding_id, content, source) VALUES (?, ?, ?)',
        [weddingId, content, source || null]
      );
      ok = res.insertId > 0;
    }
    if (ok) await this.touchUpdatedAt(weddingId);
    return ok;
  }

  static async upsertBlessings(weddingId, blessings) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      for (const blessing of blessings) {
        const { type, content } = blessing;
        const [existing] = await connection.execute(
          'SELECT id FROM blessings WHERE wedding_id = ? AND type = ?',
          [weddingId, type]
        );
        if (existing.length > 0) {
          await connection.execute(
            'UPDATE blessings SET content = ? WHERE wedding_id = ? AND type = ?',
            [content, weddingId, type]
          );
        } else {
          await connection.execute(
            'INSERT INTO blessings (wedding_id, type, content) VALUES (?, ?, ?)',
            [weddingId, type, content]
          );
        }
      }
      await connection.execute('UPDATE wedding_info SET updated_at = NOW() WHERE id = ?', [weddingId]);
      await connection.commit();
      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  static async upsertMusic(weddingId, data) {
    const { title, artist, url, autoplay = true } = data;
    const [existing] = await db.execute('SELECT id FROM music WHERE wedding_id = ?', [weddingId]);
    let ok = false;
    if (existing.length > 0) {
      const [res] = await db.execute(
        'UPDATE music SET title = ?, artist = ?, url = ?, autoplay = ? WHERE wedding_id = ?',
        [title || null, artist || null, url || null, autoplay ? 1 : 0, weddingId]
      );
      ok = res.affectedRows > 0;
    } else {
      const [res] = await db.execute(
        'INSERT INTO music (wedding_id, title, artist, url, autoplay) VALUES (?, ?, ?, ?, ?)',
        [weddingId, title || null, artist || null, url || null, autoplay ? 1 : 0]
      );
      ok = res.insertId > 0;
    }
    await this.touchUpdatedAt(weddingId);
    return ok;
  }

  static async upsertGifts(weddingId, giftData) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      
      const { title = "Titip Hadiah", message, shipping_address, bank_accounts = [] } = giftData;
      
      // 1. Upsert gift_info
      let giftId;
      const [existingGift] = await connection.execute('SELECT id FROM gift_info WHERE wedding_id = ?', [weddingId]);
      if (existingGift.length > 0) {
        giftId = existingGift[0].id;
        await connection.execute(
          'UPDATE gift_info SET title = ?, message = ?, shipping_address = ? WHERE id = ?',
          [title, message || null, shipping_address || null, giftId]
        );
      } else {
        const [res] = await connection.execute(
          'INSERT INTO gift_info (wedding_id, title, message, shipping_address) VALUES (?, ?, ?, ?)',
          [weddingId, title, message || null, shipping_address || null]
        );
        giftId = res.insertId;
      }

      // 2. Delete existing bank accounts for this giftId and re-insert
      await connection.execute('DELETE FROM bank_account WHERE gift_id = ?', [giftId]);
      for (const acc of bank_accounts) {
        const { bank_name, account_number, account_holder, notes } = acc;
        await connection.execute(
          'INSERT INTO bank_account (gift_id, bank_name, account_number, account_holder, notes) VALUES (?, ?, ?, ?, ?)',
          [giftId, bank_name, account_number, account_holder, notes || null]
        );
      }
      
      await connection.execute('UPDATE wedding_info SET updated_at = NOW() WHERE id = ?', [weddingId]);
      await connection.commit();
      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  static async deleteDraft(weddingId) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      // Collect uploaded media URLs before deleting child records
      const [bgRows] = await connection.execute('SELECT photo_url FROM bride_groom WHERE wedding_id = ?', [weddingId]);
      const [momentRows] = await connection.execute('SELECT photo_url FROM moments WHERE wedding_id = ?', [weddingId]);
      const [storyRows] = await connection.execute('SELECT photo_url FROM love_stories WHERE wedding_id = ?', [weddingId]);
      const [musicRows] = await connection.execute('SELECT url FROM music WHERE wedding_id = ?', [weddingId]);
      const [selfieRows] = await connection.execute('SELECT photo_selfie_url FROM guest_attendance WHERE wedding_id = ?', [weddingId]);

      const filesToCleanup = {
        profiles: bgRows.map(r => r.photo_url).filter(Boolean),
        moments: momentRows.map(r => r.photo_url).filter(Boolean),
        stories: storyRows.map(r => r.photo_url).filter(Boolean),
        music: musicRows.map(r => r.url).filter(Boolean),
        selfies: selfieRows.map(r => r.photo_selfie_url).filter(Boolean),
      };

      // Delete bank accounts linked to gift_info of this wedding
      const [giftRows] = await connection.execute('SELECT id FROM gift_info WHERE wedding_id = ?', [weddingId]);
      if (giftRows.length > 0) {
        const giftIds = giftRows.map(g => g.id);
        const placeholders = giftIds.map(() => '?').join(', ');
        await connection.execute(`DELETE FROM bank_account WHERE gift_id IN (${placeholders})`, giftIds);
      }

      // Delete all related child tables
      await connection.execute('DELETE FROM gift_info WHERE wedding_id = ?', [weddingId]);
      await connection.execute('DELETE FROM bride_groom WHERE wedding_id = ?', [weddingId]);
      await connection.execute('DELETE FROM quotes WHERE wedding_id = ?', [weddingId]);
      await connection.execute('DELETE FROM blessings WHERE wedding_id = ?', [weddingId]);
      await connection.execute('DELETE FROM event_schedule WHERE wedding_id = ?', [weddingId]);
      await connection.execute('DELETE FROM moments WHERE wedding_id = ?', [weddingId]);
      await connection.execute('DELETE FROM music WHERE wedding_id = ?', [weddingId]);
      await connection.execute('DELETE FROM love_stories WHERE wedding_id = ?', [weddingId]);
      await connection.execute('DELETE FROM guests WHERE wedding_id = ?', [weddingId]);
      await connection.execute('DELETE FROM guest_attendance WHERE wedding_id = ?', [weddingId]);

      // Delete main wedding_info row ONLY if status is still draft
      const [res] = await connection.execute(
        `DELETE FROM wedding_info WHERE id = ? AND status = 'draft'`,
        [weddingId]
      );

      if (res.affectedRows === 0) {
        await connection.rollback();
        return { deleted: false, filesToCleanup: null };
      }

      await connection.commit();
      return { deleted: true, filesToCleanup };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}

module.exports = InvitationModel;