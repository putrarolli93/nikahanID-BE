const { Op } = require('sequelize');
const { sequelize, SiteAnalytics, User, WeddingInfo } = require('../database/models');

class AnalyticsModel {
  static async recordPageView({ page_path, visitor_id, user_agent, ip_address }) {
    const created = await SiteAnalytics.create({
      page_path: page_path || '/',
      visitor_id: visitor_id || 'anonymous',
      user_agent: user_agent || null,
      ip_address: ip_address || null,
    });
    return created.id;
  }

  static async getSummary() {
    const [
      totalVisits,
      todayVisits,
      todayUnique,
      totalUnique,
      totalUsers,
      totalInvitations,
      popularPagesRaw,
      dailyTrendRaw,
      recentActivity,
    ] = await Promise.all([
      SiteAnalytics.count(),
      SiteAnalytics.count({
        where: sequelize.where(
          sequelize.fn('DATE', sequelize.col('created_at')),
          sequelize.literal('CURRENT_DATE()')
        ),
      }),
      SiteAnalytics.count({
        distinct: true,
        col: 'visitor_id',
        where: sequelize.where(
          sequelize.fn('DATE', sequelize.col('created_at')),
          sequelize.literal('CURRENT_DATE()')
        ),
      }),
      SiteAnalytics.count({
        distinct: true,
        col: 'visitor_id',
      }),
      User.count(),
      WeddingInfo.count(),
      SiteAnalytics.findAll({
        attributes: [
          'page_path',
          [sequelize.fn('COUNT', sequelize.col('*')), 'visit_count'],
        ],
        group: ['page_path'],
        order: [[sequelize.literal('visit_count'), 'DESC']],
        limit: 8,
        raw: true,
      }),
      SiteAnalytics.findAll({
        attributes: [
          [sequelize.fn('DATE_FORMAT', sequelize.col('created_at'), '%Y-%m-%d'), 'date'],
          [sequelize.fn('COUNT', sequelize.col('*')), 'views'],
          [sequelize.fn('COUNT', sequelize.fn('DISTINCT', sequelize.col('visitor_id'))), 'unique_visitors'],
        ],
        where: {
          created_at: {
            [Op.gte]: sequelize.literal('DATE_SUB(CURRENT_DATE(), INTERVAL 7 DAY)'),
          },
        },
        group: [sequelize.fn('DATE_FORMAT', sequelize.col('created_at'), '%Y-%m-%d')],
        order: [[sequelize.literal('date'), 'ASC']],
        raw: true,
      }),
      SiteAnalytics.findAll({
        attributes: ['id', 'page_path', 'visitor_id', 'created_at'],
        order: [['id', 'DESC']],
        limit: 10,
        raw: true,
      }),
    ]);

    const popularPages = popularPagesRaw.map((row) => ({
      ...row,
      visit_count: Number(row.visit_count),
    }));

    const dailyTrend = dailyTrendRaw.map((row) => ({
      ...row,
      views: Number(row.views),
      unique_visitors: Number(row.unique_visitors),
    }));

    return {
      totalVisits,
      todayVisits,
      todayUnique,
      totalUnique,
      totalUsers,
      totalInvitations,
      popularPages,
      dailyTrend,
      recentActivity,
    };
  }
}

module.exports = AnalyticsModel;
