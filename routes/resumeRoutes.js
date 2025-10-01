const express = require('express');
const router = express.Router();
const {
    getResume,
    createOrUpdateResume,
    deleteResume,
    getPublicResumes,
    getResumeStats,
    updateResumeSettings
} = require('../controllers/resumeController');
const { authenticateToken } = require('../middleware/auth');

// @route   GET /api/resumes/:userId
// @desc    Get resume by user ID
// @access  Private
router.get('/:userId', authenticateToken, getResume);

// @route   POST /api/resumes/:userId
// @desc    Create or update resume
// @access  Private
router.post('/:userId', authenticateToken, createOrUpdateResume);

// @route   DELETE /api/resumes/:userId
// @desc    Delete resume
// @access  Private
router.delete('/:userId', authenticateToken, deleteResume);

// @route   GET /api/resumes/public
// @desc    Get public resumes
// @access  Public
router.get('/public', getPublicResumes);

// @route   GET /api/resumes/:userId/stats
// @desc    Get resume statistics
// @access  Private
router.get('/:userId/stats', authenticateToken, getResumeStats);

// @route   PUT /api/resumes/:userId/settings
// @desc    Update resume settings
// @access  Private
router.put('/:userId/settings', authenticateToken, updateResumeSettings);

module.exports = router;
