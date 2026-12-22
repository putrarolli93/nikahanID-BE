const { User } = require('../database/models');

class UserModel {
  static async create(userData) {
    const { name, email, phone, password } = userData;
    const user = await User.create({
      name,
      email,
      phone: phone || null,
      password,
    });
    return user.id;
  }

  static async findByEmail(email) {
    const user = await User.findOne({
      where: { email },
      raw: true,
    });
    return user || undefined;
  }

  static async findById(id) {
    const user = await User.findByPk(id, {
      attributes: ['id', 'name', 'email', 'phone', 'role', 'created_at', 'email_verified_at'],
      raw: true,
    });
    return user || undefined;
  }

  static async findPasswordById(id) {
    const user = await User.findByPk(id, {
      attributes: ['id', 'password'],
      raw: true,
    });
    return user || null;
  }

  static async updatePassword(id, hashedPassword) {
    const [affected] = await User.update(
      { password: hashedPassword },
      { where: { id } }
    );
    return affected > 0;
  }

  static async getAllUsers() {
    return User.findAll({
      attributes: ['id', 'name', 'email', 'phone', 'role', 'created_at'],
      order: [['id', 'DESC']],
      raw: true,
    });
  }
}

module.exports = UserModel;
