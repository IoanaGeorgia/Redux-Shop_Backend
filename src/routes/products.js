import express from 'express';
import {
  getGallery,
  getTopProducts,
  getProductById,
} from '../controllers/productController.js';

const router = express.Router();

router.get("/gallery", getGallery);
router.get("/topProducts", getTopProducts);
router.get("/:id", getProductById);

export default router;