const express = require('express');
const router = express.Router();
const { getPersonalizedFeed, rateLimit } = require('../controllers/feedController');
const { authenticateToken } = require('../middleware/auth');

// Apply authentication and rate limiting to all feed routes
router.use(authenticateToken);
router.use(rateLimit);

// POST /api/feed/:userId - Get personalized feed for user
router.post('/:userId', getPersonalizedFeed);

module.exports = router;
