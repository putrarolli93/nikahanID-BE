const { Op } = require('sequelize');
const { sequelize, Template } = require('../database/models');

const BASE_ATTRIBUTES = [
  'id',
  'name',
  'slug',
  'thumbnail_url',
  'preview_url',
  'preview_url_mobile',
  'category',
  'is_premium',
  'is_active',
  'description',
  'price',
  'features',
  'is_guestbook_active',
];

class TemplateModel {
  static async getAll(filters = {}) {
    const where = { is_active: 1 };

    if (filters.category && filters.category !== 'Semua') {
      where.category = filters.category;
    }

    if (filters.is_premium !== undefined) {
      where.is_premium = Number(filters.is_premium);
    }

    if (filters.search) {
      where.name = { [Op.like]: `%${filters.search}%` };
    }

    const rows = await Template.findAll({
      where,
      attributes: [
        ...BASE_ATTRIBUTES,
        [
          sequelize.literal("CASE WHEN is_premium = 1 THEN 'Premium' ELSE 'Gratis' END"),
          'price_type',
        ],
      ],
      order: [
        ['is_premium', 'ASC'],
        ['id', 'ASC'],
      ],
    });

    return rows.map((row) => row.get({ plain: true }));
  }

  static async getById(id) {
    const row = await Template.findOne({
      where: { id, is_active: 1 },
      attributes: BASE_ATTRIBUTES,
    });
    return row ? row.get({ plain: true }) : undefined;
  }

  static async getBySlug(slug) {
    const row = await Template.findOne({
      where: { slug, is_active: 1 },
      attributes: BASE_ATTRIBUTES,
    });
    return row ? row.get({ plain: true }) : undefined;
  }

  static async getCategories() {
    const rows = await Template.findAll({
      where: { is_active: 1 },
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('category')), 'category']],
      order: [['category', 'ASC']],
      raw: true,
    });
    return rows.map((row) => row.category);
  }

  static async create(data) {
    const created = await Template.create({
      name: data.name,
      slug: data.slug,
      thumbnail_url: data.thumbnail_url || null,
      preview_url: data.preview_url || null,
      preview_url_mobile: data.preview_url_mobile || null,
      category: data.category || 'wedding',
      is_premium: data.is_premium || 0,
      is_active: data.is_active !== undefined ? data.is_active : 1,
      description: data.description || null,
      price: data.price || 0,
      features: data.features || null,
      is_guestbook_active: data.is_guestbook_active || 0,
    });
    return created.id;
  }

  static async update(id, data) {
    const existing = await Template.findByPk(id, { attributes: ['id'] });
    if (!existing) return false;

    await Template.update(
      {
        name: data.name,
        slug: data.slug,
        thumbnail_url: data.thumbnail_url,
        preview_url: data.preview_url,
        preview_url_mobile: data.preview_url_mobile,
        category: data.category,
        is_premium: data.is_premium,
        is_active: data.is_active,
        description: data.description || null,
        price: data.price || 0,
        features: data.features || null,
        is_guestbook_active:
          data.is_guestbook_active !== undefined ? data.is_guestbook_active : 0,
      },
      { where: { id } }
    );
    return true;
  }

  static async delete(id) {
    const deleted = await Template.destroy({ where: { id } });
    return deleted > 0;
  }
}

module.exports = TemplateModel;
