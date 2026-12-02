import { Router } from 'express';
import { commentController } from './comment.controller';

const router = Router({ mergeParams: true });

router.get('/', commentController.list);
router.post('/', commentController.create);

export default router;
