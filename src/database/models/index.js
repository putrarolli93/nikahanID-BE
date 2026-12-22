const { Sequelize } = require('sequelize');
const sequelize = require('../../config/database');

const User = require('./User')(sequelize);
const Template = require('./Template')(sequelize);
const WeddingInfo = require('./WeddingInfo')(sequelize);
const BrideGroom = require('./BrideGroom')(sequelize);
const EventSchedule = require('./EventSchedule')(sequelize);
const Quote = require('./Quote')(sequelize);
const Blessing = require('./Blessing')(sequelize);
const Moment = require('./Moment')(sequelize);
const Music = require('./Music')(sequelize);
const GiftInfo = require('./GiftInfo')(sequelize);
const BankAccount = require('./BankAccount')(sequelize);
const Guest = require('./Guest')(sequelize);
const GuestAttendance = require('./GuestAttendance')(sequelize);
const LoveStory = require('./LoveStory')(sequelize);
const Commission = require('./Commission')(sequelize);
const Withdrawal = require('./Withdrawal')(sequelize);
const Payment = require('./Payment')(sequelize);
const SiteAnalytics = require('./SiteAnalytics')(sequelize);
const DefaultAvatar = require('./DefaultAvatar')(sequelize);
const DefaultBank = require('./DefaultBank')(sequelize);
const DefaultBlessing = require('./DefaultBlessing')(sequelize);
const DefaultCoverQuote = require('./DefaultCoverQuote')(sequelize);
const DefaultGiftMessage = require('./DefaultGiftMessage')(sequelize);
const DefaultMusic = require('./DefaultMusic')(sequelize);
const DefaultQuote = require('./DefaultQuote')(sequelize);

// Associations
User.hasMany(WeddingInfo, { foreignKey: 'user_id', as: 'weddings', onDelete: 'CASCADE' });
WeddingInfo.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Template.hasMany(WeddingInfo, { foreignKey: 'template_id', as: 'weddings' });
WeddingInfo.belongsTo(Template, { foreignKey: 'template_id', as: 'template' });

WeddingInfo.hasMany(BrideGroom, { foreignKey: 'wedding_id', as: 'bride_groom', onDelete: 'CASCADE' });
BrideGroom.belongsTo(WeddingInfo, { foreignKey: 'wedding_id', as: 'wedding' });

WeddingInfo.hasMany(EventSchedule, { foreignKey: 'wedding_id', as: 'schedules', onDelete: 'CASCADE' });
EventSchedule.belongsTo(WeddingInfo, { foreignKey: 'wedding_id', as: 'wedding' });

WeddingInfo.hasMany(Quote, { foreignKey: 'wedding_id', as: 'quotes', onDelete: 'CASCADE' });
Quote.belongsTo(WeddingInfo, { foreignKey: 'wedding_id', as: 'wedding' });

WeddingInfo.hasMany(Blessing, { foreignKey: 'wedding_id', as: 'blessings', onDelete: 'CASCADE' });
Blessing.belongsTo(WeddingInfo, { foreignKey: 'wedding_id', as: 'wedding' });

WeddingInfo.hasMany(Moment, { foreignKey: 'wedding_id', as: 'moments', onDelete: 'CASCADE' });
Moment.belongsTo(WeddingInfo, { foreignKey: 'wedding_id', as: 'wedding' });

WeddingInfo.hasMany(Music, { foreignKey: 'wedding_id', as: 'musics', onDelete: 'CASCADE' });
Music.belongsTo(WeddingInfo, { foreignKey: 'wedding_id', as: 'wedding' });

WeddingInfo.hasMany(GiftInfo, { foreignKey: 'wedding_id', as: 'gifts', onDelete: 'CASCADE' });
GiftInfo.belongsTo(WeddingInfo, { foreignKey: 'wedding_id', as: 'wedding' });

GiftInfo.hasMany(BankAccount, { foreignKey: 'gift_id', as: 'bank_accounts', onDelete: 'CASCADE' });
BankAccount.belongsTo(GiftInfo, { foreignKey: 'gift_id', as: 'gift' });

WeddingInfo.hasMany(Guest, { foreignKey: 'wedding_id', as: 'guests', onDelete: 'CASCADE' });
Guest.belongsTo(WeddingInfo, { foreignKey: 'wedding_id', as: 'wedding' });

WeddingInfo.hasMany(GuestAttendance, { foreignKey: 'wedding_id', as: 'comments', onDelete: 'CASCADE' });
GuestAttendance.belongsTo(WeddingInfo, { foreignKey: 'wedding_id', as: 'wedding' });

WeddingInfo.hasMany(LoveStory, { foreignKey: 'wedding_id', as: 'love_stories', onDelete: 'CASCADE' });
LoveStory.belongsTo(WeddingInfo, { foreignKey: 'wedding_id', as: 'wedding' });

User.hasMany(Commission, { foreignKey: 'reseller_id', as: 'commissions', onDelete: 'CASCADE' });
Commission.belongsTo(User, { foreignKey: 'reseller_id', as: 'reseller' });

User.hasMany(Withdrawal, { foreignKey: 'reseller_id', as: 'withdrawals', onDelete: 'CASCADE' });
Withdrawal.belongsTo(User, { foreignKey: 'reseller_id', as: 'reseller' });

Withdrawal.hasMany(Commission, { foreignKey: 'withdrawal_id', as: 'commissions' });
Commission.belongsTo(Withdrawal, { foreignKey: 'withdrawal_id', as: 'withdrawal' });

User.hasMany(Payment, { foreignKey: 'user_id', as: 'payments' });
Payment.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

WeddingInfo.hasMany(Payment, { foreignKey: 'wedding_id', as: 'payments' });
Payment.belongsTo(WeddingInfo, { foreignKey: 'wedding_id', as: 'wedding' });

module.exports = {
  sequelize,
  Sequelize,
  User,
  Template,
  WeddingInfo,
  BrideGroom,
  EventSchedule,
  Quote,
  Blessing,
  Moment,
  Music,
  GiftInfo,
  BankAccount,
  Guest,
  GuestAttendance,
  LoveStory,
  Commission,
  Withdrawal,
  Payment,
  SiteAnalytics,
  DefaultAvatar,
  DefaultBank,
  DefaultBlessing,
  DefaultCoverQuote,
  DefaultGiftMessage,
  DefaultMusic,
  DefaultQuote,
};
