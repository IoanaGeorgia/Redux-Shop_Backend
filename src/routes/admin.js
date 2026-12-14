import express from 'express';
import { loginBackend, createBackendUser, getMeBackend, register } from '../controllers/authController.js';
import {getBackendUsers, editBackendUser, deleteBackendUser, getAllUsers, editUserFromAdmin, deleteUserFromBackend} from '../controllers/userController.js';
import { addProduct, deleteProduct, editAdminProduct, getAdminProduct, getAdminProducts, searchProducts } from '../controllers/productController.js';
import {createVoucher, deleteOrder, deleteVoucher, editVoucher, getAllOrders, getAllVouchers, updateOrder} from '../controllers/orderController.js';
import { deleteContactSubmission, getContactSubmissions } from '../controllers/contactController.js';

const router = express.Router();

router.post("/login", loginBackend)
router.post("/createBackendUser", createBackendUser)
router.get("/meBackend", getMeBackend);
router.get("/backendUsers", getBackendUsers)
router.put("/editBackendUser/:id", editBackendUser)
router.delete('/deleteBackendUser/:id', deleteBackendUser)
router.delete('/deleteUser/:id', deleteUserFromBackend)
router.delete('/deleteProduct/:id', deleteProduct)
router.get("/allUsers", getAllUsers)
router.post("/createUser", register)
router.put("/editUser/:id", editUserFromAdmin)
router.get("/getAllProducts", getAdminProducts)
router.post("/addProduct", addProduct)
router.get("/product/:id", getAdminProduct)
router.put("/editProduct/:id", editAdminProduct )
router.get("/orders", getAllOrders)
router.put("/editOrder/:orderId/", updateOrder)
router.delete("/deleteOrder/:orderId", deleteOrder)
router.get("/vouchers", getAllVouchers)
router.get('/searchProducts/search', searchProducts);
router.put("/editVoucher/:editVoucherId", editVoucher)
router.delete("/deleteVoucher/:deleteVoucherId", deleteVoucher)
router.post("/createVoucher", createVoucher)
router.get("/getContactSubmissions", getContactSubmissions)
router.delete("/deleteContactSubmission/:deleteContactId", deleteContactSubmission)


export default router;