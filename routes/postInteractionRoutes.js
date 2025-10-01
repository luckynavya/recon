const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const {
  toggleLike,
  addComment,
  getComments,
  toggleSave,
  getSavedPosts,
  getSavedPostIds
} = require('../controllers/postInteractionController');

// Apply authentication to all routes
router.use(authenticateToken);

// Like routes
router.post('/:postId/like', toggleLike);

// Comment routes
router.post('/:postId/comments', addComment);
router.get('/:postId/comments', getComments);

// Save routes
router.post('/:postId/save', toggleSave);
router.get('/saved', getSavedPosts);
router.get('/saved-ids', getSavedPostIds);

module.exports = router;
