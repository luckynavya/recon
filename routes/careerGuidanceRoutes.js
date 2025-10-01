const express = require('express');
const router = express.Router();
const { getCareerGuidance, getAIChat } = require('../controllers/careerGuidanceController');
const { authenticateToken } = require('../middleware/auth');

// Career Guidance Routes

/**
 * @route POST /api/career-guidance/guidance
 * @desc Get personalized career guidance based on user data
 * @access Private
 * @body { userId, occupation, userData?, category? }
 */
router.post('/guidance', authenticateToken, getCareerGuidance);

/**
 * @route POST /api/career-guidance/chat
 * @desc Get AI chat response for career-related questions
 * @access Private
 * @body { message, category?, userId? }
 */
router.post('/chat', authenticateToken, getAIChat);

/**
 * @route POST /api/career-guidance/guidance/public
 * @desc Get career guidance without authentication (for testing)
 * @access Public
 * @body { userId, occupation, userData?, category? }
 */
router.post('/guidance/public', getCareerGuidance);

/**
 * @route POST /api/career-guidance/chat/public
 * @desc Get AI chat response without authentication (for testing)
 * @access Public
 * @body { message, category?, userId? }
 */
router.post('/chat/public', getAIChat);

module.exports = router;
