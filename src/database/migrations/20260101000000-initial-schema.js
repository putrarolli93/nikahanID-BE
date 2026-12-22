'use strict';

/**
 * Baseline migration representing the full initial MySQL schema of nikahanID-BE.
 * Safe to run on both:
 *  - A brand new empty database (creates all 25 tables with FKs and indexes)
 *  - An existing database with live data (skips tables that already exist)
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const existingRaw = await queryInterface.showAllTables();
    const existingTables = new Set(
      existingRaw.map((t) => (typeof t === 'string' ? t : t.tableName || Object.values(t)[0]).toLowerCase())
    );

    const createIfMissing = async (tableName, attributes, options = {}) => {
      if (existingTables.has(tableName.toLowerCase())) return false;
      await queryInterface.createTable(tableName, attributes, {
        charset: 'utf8mb4',
        collate: 'utf8mb4_0900_ai_ci',
        ...options,
      });
      return true;
    };

    // 1. users
    await createIfMissing('users', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      name: { type: Sequelize.STRING(255), allowNull: false },
      email: { type: Sequelize.STRING(255), allowNull: false, unique: true },
      phone: { type: Sequelize.STRING(20), allowNull: true },
      password: { type: Sequelize.STRING(255), allowNull: false },
      email_verified_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      referral_code: { type: Sequelize.STRING(50), allowNull: true, unique: true },
      commission_balance: { type: Sequelize.DECIMAL(10, 2), allowNull: true, defaultValue: 0.0 },
      bank_name: { type: Sequelize.STRING(50), allowNull: true },
      bank_account_number: { type: Sequelize.STRING(50), allowNull: true },
      bank_account_name: { type: Sequelize.STRING(100), allowNull: true },
      role: { type: Sequelize.STRING(20), allowNull: true, defaultValue: 'user' },
    });

    // 2. templates
    await createIfMissing('templates', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      name: { type: Sequelize.STRING(255), allowNull: false },
      slug: { type: Sequelize.STRING(100), allowNull: false, unique: true },
      thumbnail_url: { type: Sequelize.STRING(255), allowNull: true },
      preview_url: { type: Sequelize.STRING(255), allowNull: true },
      category: { type: Sequelize.STRING(50), allowNull: true, defaultValue: 'wedding' },
      is_premium: { type: Sequelize.TINYINT, allowNull: true, defaultValue: 0 },
      is_active: { type: Sequelize.TINYINT, allowNull: true, defaultValue: 1 },
      preview_url_mobile: { type: Sequelize.STRING(255), allowNull: true },
      description: { type: Sequelize.TEXT, allowNull: true },
      price: { type: Sequelize.INTEGER, allowNull: true, defaultValue: 0 },
      features: { type: Sequelize.JSON, allowNull: true },
      is_guestbook_active: { type: Sequelize.TINYINT, allowNull: true, defaultValue: 0 },
    });

    // 3. wedding_info
    await createIfMissing('wedding_info', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      template_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'templates', key: 'id' },
      },
      slug: { type: Sequelize.STRING(100), allowNull: true, unique: true },
      title: { type: Sequelize.STRING(255), allowNull: false, defaultValue: 'The Wedding of' },
      opening_text: { type: Sequelize.TEXT, allowNull: true },
      closing_text: { type: Sequelize.TEXT, allowNull: true },
      status: { type: Sequelize.ENUM('draft', 'active', 'expired'), allowNull: true, defaultValue: 'draft' },
      is_premium: { type: Sequelize.TINYINT, allowNull: true, defaultValue: 0 },
      view_count: { type: Sequelize.INTEGER, allowNull: true, defaultValue: 0 },
      published_at: { type: Sequelize.DATE, allowNull: true },
      expires_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: true,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
      },
      custom_wa_msg: { type: Sequelize.TEXT, allowNull: true },
    });

    // 4. bride_groom
    await createIfMissing('bride_groom', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      wedding_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'wedding_info', key: 'id' },
        onDelete: 'CASCADE',
      },
      type: { type: Sequelize.ENUM('bride', 'groom'), allowNull: false },
      full_name: { type: Sequelize.STRING(255), allowNull: false },
      nickname: { type: Sequelize.STRING(50), allowNull: true },
      description: { type: Sequelize.TEXT, allowNull: true },
      mother_name: { type: Sequelize.STRING(255), allowNull: true },
      father_name: { type: Sequelize.STRING(255), allowNull: true },
      address: { type: Sequelize.TEXT, allowNull: true },
      instagram_username: { type: Sequelize.STRING(50), allowNull: true },
      photo_url: { type: Sequelize.STRING(255), allowNull: true },
    });

    // 5. event_schedule
    await createIfMissing('event_schedule', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      wedding_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'wedding_info', key: 'id' },
        onDelete: 'CASCADE',
      },
      event_name: { type: Sequelize.STRING(255), allowNull: false },
      event_address: { type: Sequelize.TEXT, allowNull: true },
      google_map_link: { type: Sequelize.STRING(255), allowNull: true },
      event_date: { type: Sequelize.DATEONLY, allowNull: true },
      start_time: { type: Sequelize.TIME, allowNull: true },
      end_time: { type: Sequelize.TIME, allowNull: true },
      timezone: { type: Sequelize.STRING(50), allowNull: true },
    });

    // 6. quotes
    await createIfMissing('quotes', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      wedding_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'wedding_info', key: 'id' },
        onDelete: 'CASCADE',
      },
      content: { type: Sequelize.TEXT, allowNull: false },
      source: { type: Sequelize.STRING(255), allowNull: true },
    });

    // 7. blessings
    await createIfMissing('blessings', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      wedding_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'wedding_info', key: 'id' },
        onDelete: 'CASCADE',
      },
      type: { type: Sequelize.STRING(50), allowNull: false },
      content: { type: Sequelize.TEXT, allowNull: false },
    });

    // 8. moments
    await createIfMissing('moments', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      wedding_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'wedding_info', key: 'id' },
        onDelete: 'CASCADE',
      },
      photo_url: { type: Sequelize.STRING(255), allowNull: true },
      type: { type: Sequelize.ENUM('slider', 'gallery'), allowNull: true, defaultValue: 'gallery' },
      caption: { type: Sequelize.TEXT, allowNull: true },
    });

    // 9. music
    await createIfMissing('music', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      wedding_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'wedding_info', key: 'id' },
        onDelete: 'CASCADE',
      },
      title: { type: Sequelize.STRING(255), allowNull: true },
      artist: { type: Sequelize.STRING(255), allowNull: true },
      url: { type: Sequelize.STRING(255), allowNull: true },
      autoplay: { type: Sequelize.TINYINT, allowNull: true, defaultValue: 1 },
    });

    // 10. gift_info
    await createIfMissing('gift_info', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      wedding_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'wedding_info', key: 'id' },
        onDelete: 'CASCADE',
      },
      title: { type: Sequelize.STRING(255), allowNull: true, defaultValue: 'Titip Hadiah' },
      message: { type: Sequelize.TEXT, allowNull: true },
      shipping_address: { type: Sequelize.TEXT, allowNull: true },
    });

    // 11. bank_account
    await createIfMissing('bank_account', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      gift_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'gift_info', key: 'id' },
        onDelete: 'CASCADE',
      },
      bank_name: { type: Sequelize.STRING(100), allowNull: false },
      account_number: { type: Sequelize.STRING(100), allowNull: false },
      account_holder: { type: Sequelize.STRING(255), allowNull: false },
      notes: { type: Sequelize.TEXT, allowNull: true },
      logo_url: { type: Sequelize.STRING(255), allowNull: true },
    });

    // 12. guests
    await createIfMissing('guests', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      wedding_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'wedding_info', key: 'id' },
        onDelete: 'CASCADE',
      },
      name: { type: Sequelize.STRING(255), allowNull: false },
      phone_number: { type: Sequelize.STRING(50), allowNull: true },
      is_sent: { type: Sequelize.TINYINT, allowNull: true, defaultValue: 0 },
      created_at: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: true,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
      },
      passcode: { type: Sequelize.STRING(50), allowNull: true, unique: true },
      is_checked_in: { type: Sequelize.INTEGER, allowNull: true, defaultValue: 0 },
      checked_in_at: { type: Sequelize.DATE, allowNull: true },
    });

    // 13. guest_attendance
    await createIfMissing('guest_attendance', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      wedding_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'wedding_info', key: 'id' },
        onDelete: 'CASCADE',
      },
      guest_name: { type: Sequelize.STRING(255), allowNull: false },
      phone: { type: Sequelize.STRING(20), allowNull: true },
      comment_date: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      message: { type: Sequelize.TEXT, allowNull: true },
      will_attend: { type: Sequelize.TINYINT, allowNull: true },
      jumlah_tamu: { type: Sequelize.INTEGER, allowNull: true, defaultValue: 1 },
      photo_selfie_url: { type: Sequelize.STRING(255), allowNull: true },
      passcode: { type: Sequelize.STRING(50), allowNull: true },
    });

    // 14. love_stories
    await createIfMissing('love_stories', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      wedding_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'wedding_info', key: 'id' },
        onDelete: 'CASCADE',
      },
      title: { type: Sequelize.STRING(255), allowNull: false },
      story_date: { type: Sequelize.STRING(100), allowNull: true },
      description: { type: Sequelize.TEXT, allowNull: false },
      photo_url: { type: Sequelize.STRING(255), allowNull: true },
      order_index: { type: Sequelize.INTEGER, allowNull: true, defaultValue: 0 },
    });

    // 15. withdrawals
    await createIfMissing('withdrawals', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      reseller_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      amount: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
      status: { type: Sequelize.STRING(50), allowNull: true, defaultValue: 'completed' },
      created_at: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      proof_image: { type: Sequelize.STRING(255), allowNull: true },
    });

    // 16. commissions
    await createIfMissing('commissions', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      reseller_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      wedding_title: { type: Sequelize.STRING(255), allowNull: false },
      template_price: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
      amount: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      status: { type: Sequelize.ENUM('ongoing', 'completed'), allowNull: true, defaultValue: 'ongoing' },
      withdrawal_id: { type: Sequelize.INTEGER, allowNull: true },
    });

    // 17. payments
    await createIfMissing('payments', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
      },
      wedding_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'wedding_info', key: 'id' },
      },
      package: { type: Sequelize.ENUM('standar', 'pro'), allowNull: false },
      amount: { type: Sequelize.INTEGER, allowNull: false },
      status: { type: Sequelize.ENUM('pending', 'paid', 'failed', 'expired'), allowNull: true, defaultValue: 'pending' },
      payment_method: { type: Sequelize.STRING(50), allowNull: true },
      payment_proof_url: { type: Sequelize.STRING(255), allowNull: true },
      external_id: { type: Sequelize.STRING(255), allowNull: true },
      paid_at: { type: Sequelize.DATE, allowNull: true },
      expired_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    // 18. site_analytics
    const analyticsCreated = await createIfMissing('site_analytics', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      page_path: { type: Sequelize.STRING(255), allowNull: false },
      visitor_id: { type: Sequelize.STRING(100), allowNull: false },
      user_agent: { type: Sequelize.TEXT, allowNull: true },
      ip_address: { type: Sequelize.STRING(45), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    if (analyticsCreated) {
      await queryInterface.addIndex('site_analytics', ['created_at'], { name: 'idx_created_at' });
      await queryInterface.addIndex('site_analytics', ['visitor_id'], { name: 'idx_visitor_id' });
      await queryInterface.addIndex('site_analytics', ['page_path'], { name: 'idx_page_path' });
    }

    // 19-25. default_* lookup tables
    await createIfMissing('default_avatars', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      name: { type: Sequelize.STRING(100), allowNull: false },
      gender: { type: Sequelize.ENUM('groom', 'bride'), allowNull: false },
      photo_url: { type: Sequelize.STRING(255), allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    await createIfMissing('default_banks', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      name: { type: Sequelize.STRING(100), allowNull: false, unique: true },
      logo_url: { type: Sequelize.STRING(255), allowNull: true },
    });

    await createIfMissing('default_blessings', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      content: { type: Sequelize.TEXT, allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    await createIfMissing('default_cover_quotes', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      content: { type: Sequelize.TEXT, allowNull: false },
      source: { type: Sequelize.STRING(255), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    await createIfMissing('default_gift_messages', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      message: { type: Sequelize.TEXT, allowNull: false },
    });

    await createIfMissing('default_music', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      title: { type: Sequelize.STRING(255), allowNull: false },
      artist: { type: Sequelize.STRING(255), allowNull: true },
      category: { type: Sequelize.STRING(50), allowNull: false, defaultValue: 'wedding' },
      url: { type: Sequelize.STRING(500), allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    await createIfMissing('default_quotes', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      content: { type: Sequelize.TEXT, allowNull: false },
      source: { type: Sequelize.STRING(255), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: true, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
  },

  async down(queryInterface) {
    const tablesInDropOrder = [
      'default_quotes',
      'default_music',
      'default_gift_messages',
      'default_cover_quotes',
      'default_blessings',
      'default_banks',
      'default_avatars',
      'site_analytics',
      'payments',
      'commissions',
      'withdrawals',
      'love_stories',
      'guest_attendance',
      'guests',
      'bank_account',
      'gift_info',
      'music',
      'moments',
      'blessings',
      'quotes',
      'event_schedule',
      'bride_groom',
      'wedding_info',
      'templates',
      'users',
    ];

    for (const table of tablesInDropOrder) {
      await queryInterface.dropTable(table);
    }
  },
};
