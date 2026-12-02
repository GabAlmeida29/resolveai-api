import { Router } from 'express';
import { authenticate, authorize } from '../../shared/auth/middlewares';
import { imageUpload } from '../../shared/http/upload';
import commentRoutes from '../comments/comment.routes';
import ratingRoutes from '../ratings/rating.routes';
import { occurrenceController } from './occurrence.controller';

const router = Router();
const managerOnly = authorize('GESTOR');

router.use(authenticate);

router.post('/', imageUpload.single('image'), occurrenceController.create);
router.get('/', occurrenceController.list);
router.get('/:id', occurrenceController.getById);
router.get('/:id/image', occurrenceController.getImage);
router.get('/:id/history', occurrenceController.history);
router.patch('/:id/status', occurrenceController.changeStatus);
router.patch('/:id/priority', managerOnly, occurrenceController.changePriority);
router.patch('/:id/assignee', managerOnly, occurrenceController.assign);
router.use('/:id/comments', commentRoutes);
router.use('/:id/rating', ratingRoutes);

export default router;
