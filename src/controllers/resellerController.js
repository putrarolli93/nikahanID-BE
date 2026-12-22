const { sequelize, User, Commission, Withdrawal } = require('../database/models');
const { errorResponse, successResponse } = require('../utils/responseHelper');

class ResellerController {
  // Get dashboard data
  async getDashboard(req, res, next) {
    try {
      const userId = req.user.id;

      const profile = await User.findByPk(userId, {
        attributes: [
          'referral_code',
          'commission_balance',
          'bank_name',
          'bank_account_number',
          'bank_account_name',
        ],
        raw: true,
      });

      if (!profile) {
        return errorResponse(res, 'User tidak ditemukan', 404);
      }

      const [commissions, withdrawals] = await Promise.all([
        Commission.findAll({
          where: { reseller_id: userId },
          attributes: [
            'id',
            'wedding_title',
            'template_price',
            'amount',
            'status',
            'withdrawal_id',
            'created_at',
          ],
          order: [['created_at', 'DESC']],
          raw: true,
        }),
        Withdrawal.findAll({
          where: { reseller_id: userId },
          attributes: ['id', 'amount', 'status', 'proof_image', 'created_at'],
          order: [['created_at', 'DESC']],
          raw: true,
        }),
      ]);

      const groupedWithdrawals = withdrawals.map((w) => ({
        ...w,
        commissions: commissions.filter((c) => c.withdrawal_id === w.id),
      }));

      successResponse(res, {
        data: {
          profile,
          commissions,
          withdrawals: groupedWithdrawals,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  // Update profile (Bank info & referral code)
  async updateProfile(req, res, next) {
    try {
      const userId = req.user.id;
      const { bank_name, bank_account_number, bank_account_name, referral_code } = req.body;

      const currentUser = await User.findByPk(userId, {
        attributes: ['referral_code'],
        raw: true,
      });
      const currentCode = currentUser?.referral_code;

      let finalReferralCode = currentCode;

      // Jika belum punya kode referral, baru boleh diset
      if (!currentCode) {
        if (!referral_code) {
          return errorResponse(res, 'Kode referral tidak boleh kosong', 400);
        }

        const existing = await User.findOne({
          where: { referral_code },
          attributes: ['id'],
          raw: true,
        });
        if (existing) {
          return errorResponse(res, 'Kode referral sudah digunakan, silakan pilih yang lain', 400);
        }

        finalReferralCode = referral_code;
      }

      await User.update(
        {
          bank_name,
          bank_account_number,
          bank_account_name,
          referral_code: finalReferralCode,
        },
        { where: { id: userId } }
      );

      successResponse(res, { message: 'Profil reseller berhasil diperbarui' });
    } catch (error) {
      console.error('Update profile error:', error);
      next(error);
    }
  }

  // Withdraw balance
  async withdraw(req, res, next) {
    try {
      const userId = req.user.id;

      const user = await User.findByPk(userId, {
        attributes: [
          'commission_balance',
          'bank_name',
          'bank_account_number',
          'bank_account_name',
        ],
        raw: true,
      });

      if (!user) return errorResponse(res, 'User tidak ditemukan', 404);

      if (parseFloat(user.commission_balance) < 100000) {
        return errorResponse(res, 'Saldo minimal penarikan adalah Rp 100.000', 400);
      }

      if (!user.bank_name || !user.bank_account_number || !user.bank_account_name) {
        return errorResponse(res, 'Harap lengkapi data rekening bank terlebih dahulu di pengaturan', 400);
      }

      const amountToWithdraw = user.commission_balance;

      await sequelize.transaction(async (t) => {
        await User.update(
          { commission_balance: 0 },
          { where: { id: userId }, transaction: t }
        );

        await Withdrawal.create(
          {
            reseller_id: userId,
            amount: amountToWithdraw,
            status: 'completed',
          },
          { transaction: t }
        );
      });

      successResponse(res, { message: 'Penarikan berhasil dicatat', amount: amountToWithdraw });
    } catch (error) {
      next(error);
    }
  }

  // Check promo code (Protected endpoint, used during checkout)
  async checkPromo(req, res, next) {
    try {
      const { code } = req.params;
      const userId = req.user.id;

      if (!code) return errorResponse(res, 'Kode promo wajib diisi', 400);

      const user = await User.findOne({
        where: { referral_code: code },
        attributes: ['id', 'name'],
        raw: true,
      });

      if (!user) {
        return errorResponse(res, 'Kode promo tidak valid', 404);
      }

      if (user.id === userId) {
        return errorResponse(res, 'Anda tidak bisa menggunakan kode referral milik Anda sendiri', 400);
      }

      successResponse(res, {
        message: 'Kode promo valid',
        data: { reseller_name: user.name },
      });
    } catch (error) {
      next(error);
    }
  }

  // Reset Commission (Admin API)
  async resetCommission(req, res, next) {
    try {
      const { id } = req.params; // reseller_id
      const proofImage = req.file ? `/uploads/proofs/${req.file.filename}` : null;

      if (!proofImage) {
        return errorResponse(res, 'Bukti transfer (proof_image) wajib diunggah', 400);
      }

      const user = await User.findByPk(id, {
        attributes: ['commission_balance'],
        raw: true,
      });
      if (!user) {
        return errorResponse(res, 'Reseller tidak ditemukan', 404);
      }

      const balance = parseFloat(user.commission_balance) || 0;

      await sequelize.transaction(async (t) => {
        await User.update(
          { commission_balance: 0 },
          { where: { id }, transaction: t }
        );

        let withdrawalId = null;
        if (balance > 0) {
          const withdrawal = await Withdrawal.create(
            {
              reseller_id: id,
              amount: balance,
              status: 'completed',
              proof_image: proofImage,
            },
            { transaction: t }
          );
          withdrawalId = withdrawal.id;
        }

        const updatePayload = withdrawalId
          ? { status: 'completed', withdrawal_id: withdrawalId }
          : { status: 'completed' };

        await Commission.update(updatePayload, {
          where: { reseller_id: id, status: 'ongoing' },
          transaction: t,
        });
      });

      successResponse(res, { message: 'Komisi berhasil di-reset, dibayarkan, dan dikelompokkan' });
    } catch (error) {
      next(error);
    }
  }

  // Get Reseller Detail (Admin API)
  async getResellerDetail(req, res, next) {
    try {
      const { id } = req.params; // reseller_id

      const profile = await User.findByPk(id, {
        attributes: [
          'name',
          'email',
          'referral_code',
          'commission_balance',
          'bank_name',
          'bank_account_number',
          'bank_account_name',
        ],
        raw: true,
      });

      if (!profile) {
        return errorResponse(res, 'Reseller tidak ditemukan', 404);
      }

      const commissions = await Commission.findAll({
        where: { reseller_id: id },
        attributes: ['id', 'wedding_title', 'template_price', 'amount', 'status', 'created_at'],
        order: [['created_at', 'DESC']],
        raw: true,
      });

      const ongoing = commissions.filter((c) => c.status === 'ongoing');
      const completed = commissions.filter((c) => c.status === 'completed');

      successResponse(res, {
        message: 'Detail Reseller berhasil diambil',
        data: {
          profile: {
            name: profile.name,
            email: profile.email,
            referral_code: profile.referral_code,
            commission_balance: parseFloat(profile.commission_balance) || 0,
            bank_name: profile.bank_name,
            bank_account_number: profile.bank_account_number,
            bank_account_name: profile.bank_account_name,
          },
          commissions: {
            ongoing,
            completed,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ResellerController();
