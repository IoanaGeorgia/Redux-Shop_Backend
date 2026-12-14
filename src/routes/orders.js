import express from 'express';
import { createOrder, applyVoucher } from '../controllers/orderController.js';

const router = express.Router();

router.post('/', createOrder);
router.post('/voucher', applyVoucher);

export default router;