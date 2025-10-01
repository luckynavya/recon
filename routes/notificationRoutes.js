const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const { authenticateToken } = require('../middleware/auth');

// @route   GET /api/notifications/:userId
// @desc    Get all notifications for a specific user
// @access  Private
router.get('/:userId', authenticateToken, notificationController.getNotifications);

// @route   GET /api/notifications/:userId/unread-count
// @desc    Get unread notifications count for a specific user
// @access  Private
router.get('/:userId/unread-count', authenticateToken, notificationController.getUnreadCount);

// @route   PUT /api/notifications/:userId/:notificationId/read
// @desc    Mark a notification as read for a specific user
// @access  Private
router.put('/:userId/:notificationId/read', authenticateToken, notificationController.markAsRead);

// @route   PUT /api/notifications/mark-multiple-read
// @desc    Mark multiple notifications as read
// @access  Private
router.put('/mark-multiple-read', authenticateToken, notificationController.markMultipleAsRead);

// @route   PUT /api/notifications/:userId/mark-all-read
// @desc    Mark all notifications as read for a specific user
// @access  Private
router.put('/:userId/mark-all-read', authenticateToken, notificationController.markAllAsRead);

// @route   PUT /api/notifications/:userId/:notificationId/unread
// @desc    Mark a notification as unread for a specific user
// @access  Private
router.put('/:userId/:notificationId/unread', authenticateToken, notificationController.markAsUnread);

// @route   DELETE /api/notifications/:userId/:notificationId
// @desc    Delete a notification for a specific user
// @access  Private
router.delete('/:userId/:notificationId', authenticateToken, notificationController.deleteNotification);

// @route   DELETE /api/notifications/delete-multiple
// @desc    Delete multiple notifications
// @access  Private
router.delete('/delete-multiple', authenticateToken, notificationController.deleteMultipleNotifications);

// @route   DELETE /api/notifications/:userId/clear-all
// @desc    Delete all notifications for a specific user
// @access  Private
router.delete('/:userId/clear-all', authenticateToken, notificationController.clearAllNotifications);

// @route   GET /api/notifications/:userId/stats
// @desc    Get notification statistics for a specific user
// @access  Private
router.get('/:userId/stats', authenticateToken, notificationController.getNotificationStats);

// @route   GET /api/notifications/:userId/type/:type
// @desc    Get notifications by type for a specific user
// @access  Private
router.get('/:userId/type/:type', authenticateToken, notificationController.getNotificationsByType);

module.exports = router;
