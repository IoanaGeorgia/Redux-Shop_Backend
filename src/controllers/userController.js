import bcrypt from 'bcrypt';
import { Product, Order, OrderItem, User, ProductVariant, BackendUser } from '../models/index.js';

export const getUserHistory = async (req, res) => {
  try {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ message: "Neautorizat. Te rugăm să te autentifici." });
    }

    const userId = req.session.user.id;
    const user = await User.findByPk(userId, {
      attributes: { exclude: ['password'] },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const userOrders = await Order.findAll({
      where: { userId },
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: OrderItem,
          as: 'items',
          include: [
            {
              model: Product,
            },
            {
              model: ProductVariant,
            },
          ],
        },
      ],
    });

    return res.status(200).json({
      message: "User info fetched successfully",
      data: {
        userInfo: user,
        userHistory: userOrders,
      },
    });
  } catch (error) {
    console.error("Error fetching history:", error);
    return res.status(500).json({
      error: "Internal Server Error",
      details: error.message,
    });
  }
};

export const deleteUser = async (req, res) => {
  try {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const userId = req.session.user.id;
    const user = await User.findOne({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    await user.destroy();

    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ error: "User deleted, but session cleanup failed" });
      }
      res.clearCookie('connect.sid');
      return res.status(200).json({ message: "User account deleted successfully" });
    });
  } catch (error) {
    return res.status(500).json({ error: "Internal Server Error" });
  }
};

export const editUser = async (req, res) => {
  try {
    const { email, password, username } = req.body;

    if (username === undefined || email === undefined || password === undefined) {
      return res.status(400).json({ error: "Missing either username, email or password" });
    }

    if (!req.session || !req.session.user || !req.session.user.id) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const userId = req.session.user.id;
    const userToEdit = await User.findOne({ where: { id: userId } });

    if (!userToEdit) {
      return res.status(404).json({ error: "User not found" });
    }

    const userNewInfo = {};

    if (username !== userToEdit.username) {
      userNewInfo.username = username;
    }

    if (email !== userToEdit.email) {
      userNewInfo.email = email;
    }

    if (password && password.trim() !== "") {
      const isPasswordSame = await bcrypt.compare(password, userToEdit.password);

      if (!isPasswordSame) {
        const hashedPassword = await bcrypt.hash(password, 10);
        userNewInfo.password = hashedPassword;
      }
    }

    if (Object.keys(userNewInfo).length === 0) {
      return res.status(200).json({ message: "No changes made", data: userToEdit });
    }

    const [affectedRows] = await User.update(userNewInfo, { where: { id: userToEdit.id } });

    if (affectedRows === 0) {
      return res.status(400).json({ error: "Failed to update user" });
    }

    const updatedUser = await User.findOne({
      where: { id: userToEdit.id },
      attributes: { exclude: ['password'] },
    });

    req.session.user = {
      ...req.session.user,
      username: updatedUser.username,
      email: updatedUser.email,
    };

    return res.status(200).json({ message: "User successfully updated", data: updatedUser });
  } catch (error) {
    return res.status(500).json({ error: "Internal Server Error" });
  }
};


export const getBackendUsers = async (req, res) => {
  try {
    const users = await BackendUser.findAll({
      attributes: { exclude: ['password'] },
      order: [['createdAt', 'DESC']],
    });

    return res.status(200).json(users);
  } catch (error) {
    return res.status(500).json({
      error: "Internal Server Error",
      message: error.message,
    });
  }
};

export const editBackendUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { firstName, lastName, email, phone, role, password } = req.body;

    const userToEdit = await BackendUser.findByPk(id);

    if (!userToEdit) {
      return res.status(404).json({ error: "User not found" });
    }

    const updatedFields = {};

    if (firstName) updatedFields.firstName = firstName;
    if (lastName) updatedFields.lastName = lastName;
    if (email) updatedFields.email = email;
    if (phone) updatedFields.phone = phone;
    if (role) updatedFields.role = role;


    if (password && password.trim() !== "") {
      const isPasswordSame = await bcrypt.compare(password, userToEdit.password);
      if (!isPasswordSame) {
        updatedFields.password = await bcrypt.hash(password, 10);
      }
    }

    if (Object.keys(updatedFields).length === 0) {
      return res.status(200).json({ message: "No changes detected." });
    }

    await userToEdit.update(updatedFields);

    const updatedUser = await BackendUser.findByPk(id, {
      attributes: { exclude: ['password'] },
    });

    return res.status(200).json({
      message: "User updated successfully",
      data: updatedUser,
    });
  } catch (error) {
    return res.status(500).json({
      error: "Internal Server Error",
      message: error.message,
    });
  }
};

export const deleteBackendUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ error: "User ID is required" });
    }

    const user = await BackendUser.findOne({ where: { id } });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    await user.destroy();

    return res.status(200).json({ message: "Backend user deleted successfully" });
  } catch (error) {
    return res.status(500).json({ error: "Internal Server Error" });
  }
};


export const getAllUsers = async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: { exclude: ['password'] },
      order: [['createdAt', 'DESC']],
    });

    for(let user of users){
      let orders = await Order.findAll({
        where: {userId: user.id}
      })

      user.dataValues.orders = orders.length ? orders : 0;
    }

    return res.status(200).json(users);
  } catch (error) {
    return res.status(500).json({
      error: "Internal Server Error",
      message: error.message,
    });
  }
};

export const editUserFromAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { username, email, termsAccepted, password } = req.body;

    const userToEdit = await User.findByPk(id);

    if (!userToEdit) {
      return res.status(404).json({ error: "User not found" });
    }

    const updatedFields = {};

    if (username) updatedFields.username = username;
    if (email) updatedFields.email = email;
    if (termsAccepted) updatedFields.termsAccepted = termsAccepted;


    if (password && password.trim() !== "") {
      const isPasswordSame = await bcrypt.compare(password, userToEdit.password);
      if (!isPasswordSame) {
        updatedFields.password = await bcrypt.hash(password, 10);
      }
    }

    if (Object.keys(updatedFields).length === 0) {
      return res.status(200).json({ message: "No changes detected." });
    }

    await userToEdit.update(updatedFields);

    const updatedUser = await User.findByPk(id, {
      attributes: { exclude: ['password'] },
    });

    return res.status(200).json({
      message: "User updated successfully",
      data: updatedUser,
    });
  } catch (error) {
    return res.status(500).json({
      error: "Internal Server Error",
      message: error.message,
    });
  }
};


export const deleteUserFromBackend = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ error: "User ID is required" });
    }

    const user = await User.findOne({ where: { id } });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    await user.destroy();

    return res.status(200).json({ message: "Backend user deleted successfully" });
  } catch (error) {
    return res.status(500).json({ error: "Internal Server Error" });
  }
};

