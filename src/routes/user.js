import express from 'express';
import { getUserHistory, deleteUser, editUser} from '../controllers/userController.js';

const router = express.Router();

router.get("/history", getUserHistory);
router.delete("/delete", deleteUser);
router.put("/edit", editUser);


export default router;