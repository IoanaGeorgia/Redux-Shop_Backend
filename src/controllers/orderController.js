import { sequelize } from '../config/db.js';
import { Order, OrderItem, Voucher, UserVoucher, ProductVariant, User, Product } from '../models/index.js';

export const createOrder = async (req, res) => {
  let transaction;

  try {
    transaction = await sequelize.transaction();

    const sessionUserId = req.session?.user?.id || null;

    if (!sessionUserId) {
      await transaction.rollback();
      return res.status(401).json({ error: "Nu ești autentificat." });
    }

    const { totalSum, billingAddress, shippingAddress, items, voucherId } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      await transaction.rollback();
      return res.status(400).json({ error: 'Coșul de cumpărături este gol.' });
    }

    let calculatedTotal = Number(totalSum);
    let appliedVoucher = null;

    if (voucherId) {
      appliedVoucher = await Voucher.findByPk(voucherId, { transaction });

      if (!appliedVoucher) {
        await transaction.rollback();
        return res.status(400).json({ error: 'Voucher-ul introdus nu există.' });
      }

      if (!appliedVoucher.active) {
        await transaction.rollback();
        return res.status(400).json({ error: 'Voucher-ul introdus nu mai este activ.' });
      }

      if (appliedVoucher.expirationDate && new Date(appliedVoucher.expirationDate) < new Date()) {
        await transaction.rollback();
        return res.status(400).json({ error: 'Voucher-ul introdus a expirat.' });
      }

      if (appliedVoucher.percent) {
        const discount = (calculatedTotal * Number(appliedVoucher.sum)) / 100;
        calculatedTotal = calculatedTotal - discount;
      } else {
        calculatedTotal = calculatedTotal - Number(appliedVoucher.sum);
      }

      calculatedTotal = Math.max(0, calculatedTotal);
    }

    const formatAddress = (addr) => {
      if (!addr) return '';
      return typeof addr === 'object' ? JSON.stringify(addr) : String(addr);
    };

    const newOrder = await Order.create(
      {
        userId: sessionUserId,
        totalSum: calculatedTotal,
        shippingAddress: formatAddress(shippingAddress),
        billingAddress: formatAddress(billingAddress),
        status: 'pending',
      },
      { transaction }
    );

    const itemsWithOrderId = [];

    for (const item of items) {
      const pId = item.productId || item.id;
      const vId = item.variantId || item.variant?.id || null;

      if (!pId) {
        await transaction.rollback();
        return res.status(400).json({ error: "Fiecare produs din coș trebuie să aibă un productId valid." });
      }

      if (vId) {
        const variantExists = await ProductVariant.findByPk(vId, { transaction });
        if (!variantExists) {
          await transaction.rollback();
          return res.status(400).json({ error: `Varianta cu ID-ul ${vId} nu există.` });
        }
      }

      itemsWithOrderId.push({
        orderId: newOrder.id,
        productId: pId,
        variantId: vId,
        quantity: item.quantity || 1,
        price: Number(item.price) || 0,
      });
    }

    await OrderItem.bulkCreate(itemsWithOrderId, { transaction });

    if (appliedVoucher && sessionUserId) {
      await UserVoucher.create(
        {
          userId: sessionUserId,
          voucherId: appliedVoucher.id,
          orderId: newOrder.id,
          code: appliedVoucher.code,
        },
        { transaction }
      );
    }

    await transaction.commit();

    return res.status(201).json({
      message: 'Comanda a fost plasată cu succes!',
      orderId: newOrder.id,
      totalSum: newOrder.totalSum,
      discountApplied: Boolean(appliedVoucher),
    });
  } catch (error) {
    if (transaction) {
      await transaction.rollback();
    }

    return res.status(500).json({
      error: "Internal Server Error",
      details: error.message,
    });
  }
};

export const applyVoucher = async (req, res) => {
  try {
    const { voucherCode } = req.body;

    if (!voucherCode) {
      return res.status(400).json({ error: "Voucher is missing" });
    }

    if (!req.session || !req.session.user) {
      return res.status(401).json({ message: "Neautorizat. Te rugăm să te autentifici." });
    }

    const voucher = await Voucher.findOne({ where: { code: voucherCode } });
    if (!voucher) {
      return res.status(404).json({ error: "No voucher found!", code: "NO_VOUCHER" });
    }

    if (!voucher.active) {
      return res.status(400).json({ error: "Voucher is not active" });
    }

    const now = new Date();
    const expiry = new Date(voucher.expirationDate);

    if (!(expiry >= now)) {
      return res.status(400).json({ error: "Voucher has expired!", code: "VOUCHER_EXPIRED" });
    }

    return res.status(200).json({ message: "Voucher successfully returned", data: voucher });
  } catch (error) {
    return res.status(500).json({ error: "Internal Server Error" });
  }
};


export const getAllOrders = async (req, res) => {
  try {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ message: "Neautorizat. Te rugăm să te autentifici." });
    }

    const orders = await Order.findAll({
      include: [
        { model: User, attributes: ['id', 'email'] },
        { model: UserVoucher, include: [{ model: Voucher }] },
        {
          model: OrderItem,
          as: 'items',
          attributes: ['productId', 'variantId', 'quantity', 'price'],
          include: [
            {
              model: Product,
              attributes: ['id', 'name'],
              include: [
                {
                  model: ProductVariant,
                  attributes: ['id', 'price', 'sku']
                }
              ]
            }
          ]
        }
      ]
    });

    if (orders) {
      return res.status(200).json({ data: orders });
    }
    return res.status(400).json({ message: "Error fetching orders" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Internal Server Error", details: error.message });
  }
};



export const updateOrder = async (req, res) => {
  try {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ message: "Neautorizat. Te rugăm să te autentifici." });
    }

    const { orderId } = req.params;
    const { customer, totalSum, billingAddress, shippingAddress, items, voucherId } = req.body;

    const updatedOrder = await sequelize.transaction(async (t) => {

      const order = await Order.findByPk(orderId, { transaction: t });
      if (!order) {
        throw new Error("Order not found");
      }

      let newOrderInfo = {};

      if (totalSum !== undefined) newOrderInfo.totalSum = totalSum;
      if (billingAddress !== undefined) newOrderInfo.billingAddress = billingAddress;
      if (shippingAddress !== undefined) newOrderInfo.shippingAddress = shippingAddress;

      if (customer) {
        newOrderInfo.userId = customer;
      }

      await order.update(newOrderInfo, { transaction: t });

      if (voucherId !== undefined) {
        const existingUserVoucher = await UserVoucher.findOne({
          where: { orderId: orderId },
          transaction: t
        });

        if (voucherId) {

          const voucher = await Voucher.findByPk(voucherId, { transaction: t });
          if (!voucher) {
            throw new Error("Voucher not found");
          }

          if (existingUserVoucher) {

            await existingUserVoucher.update({
              voucherId: voucherId,
              code: voucher.code
            }, { transaction: t });
          } else {

            await UserVoucher.create({
              orderId: orderId,
              voucherId: voucherId,
              userId: order.userId,
              code: voucher.code
            }, { transaction: t });
          }
        } else {
          if (existingUserVoucher) {
            await existingUserVoucher.destroy({ transaction: t });
          }
        }
      }

      if (items && Array.isArray(items)) {
        await OrderItem.destroy({
          where: { orderId: orderId },
          transaction: t
        });

        const newItems = items.map(item => ({
          ...item,
          orderId: orderId,
          variantId: item.variantId === "" ? null : item.variantId
        }));

        await OrderItem.bulkCreate(newItems, { transaction: t });
      }

      return order;
    });

    return res.status(200).json({
      message: "Order updated successfully",
      data: updatedOrder
    });

  } catch (error) {
    console.error("Update Order Error:", error);

    if (error.message === "Order not found") {
      return res.status(404).json({ error: "Order not found" });
    }
    if (error.message === "Voucher not found") {
      return res.status(404).json({ error: "Voucher not found" });
    }

    return res.status(500).json({ error: "Internal Server Error", details: error.message });
  }
};


export const deleteOrder = async (req, res) => {
  try {

    if (!req.session || !req.session.user) {
      return res.status(401).json({ message: "Neautorizat. Te rugăm să te autentifici." });
    }

    const { orderId } = req.params;

    if (!orderId) {
      return res.json(400).json({ error: "Order ID is required" });
    }

    const order = await Order.findByPk(orderId);

    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }

    await order.destroy();

    return res.status(200).json({ message: "Order deleted successfully" });

  } catch (error) {
    return res.status(500).json({ error: "Internal Server Error" });
  }
}

export const getAllVouchers = async (req, res) => {
  try {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ message: "Neautorizat. Te rugăm să te autentifici." });
    }

    const vouchers = await Voucher.findAll({ where: { active: true } });

    return res.status(200).json({ data: vouchers });

  } catch (error) {
    return res.status(500).json({ error: "Internal Server Error" });
  }
}

export const editVoucher = async (req, res) => {
  try {

    if (!req.session || !req.session.user) {
      return res.status(400).json({ error: 'Neautorizat. Te rugăm să te autentifici.' })
    }

    let { editVoucherId } = req.params

    if (!editVoucherId) {
      return res.status(400).json({ error: "Voucher id is required" })
    }

    const { code, sum, percent, expirationDate, active } = req.body

    const voucherToEdit = await Voucher.findByPk(editVoucherId)

    if (!voucherToEdit) {
      return res.status(400).json({ errror: "Voucher not found by id" })
    }

    voucherToEdit.code = code ?? voucherToEdit.code
    voucherToEdit.sum = sum ?? voucherToEdit.sum
    voucherToEdit.percent = percent ?? voucherToEdit.percent
    voucherToEdit.active = active ?? voucherToEdit.active

    if (expirationDate) {
      voucherToEdit.expirationDate = expirationDate
    }
    await voucherToEdit.save()

    return res.status(200).json({message:"Voucher edited properly"})

  }
  catch (error) {
    return res.status(500).json({ error: "Internal server errror" })
  }
}

export const deleteVoucher = async (req, res) => {
  try {

    if (!req.session || !req.session.user) {
      return res.status(400).json({ error: 'Neautorizat. Te rugăm să te autentifici.' })
    }

    let { deleteVoucherId } = req.params

    if (!deleteVoucherId) {
      return res.status(400).json({ error: "Voucher id is required" })
    }


    const voucherToDelete = await Voucher.findByPk(deleteVoucherId)

    if (!voucherToDelete) {
      return res.status(400).json({ error: "Voucher not found by id" })
    }

    await voucherToDelete.destroy()

    return res.status(200).json({ message: "Voucher has been deleted" })
  }
  catch (error) {
    return res.status(500).json({ error: "Internal server errror", data:error })
  }
}


export const createVoucher = async (req, res) => {

  try {

    if (!req.session || !req.session.user) {
      return res.status(400).json({ error: 'Neautorizat. Te rugăm să te autentifici.' })
    }

    const { code, sum, percent, expirationDate, active } = req.body

    const requiredKeys = ['code', 'sum', 'percent', 'expirationDate', 'active'];

    for (const key of requiredKeys) {
      if (req.body[key] === undefined) {
        return res.status(400).json({ error: `Field '${key}' is required!` });
      }
    }

    const newVoucher = await Voucher.create({
      code: code.trim().toUpperCase(),
      sum: Number(sum),
      percent: Boolean(percent),
      expirationDate: new Date(expirationDate),
      active: Boolean(active)
    })


    await newVoucher.save()

    return res.status(200).json({message:"Voucher successfully added to the database"})

  }
  catch (error) {
    return res.status(500).json({ error: "Internal server error" })
  }
}
