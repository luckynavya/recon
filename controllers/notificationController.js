const Notification = require('../models/Notification');
const User = require('../models/User');

class NotificationController {
    // Get all notifications for a user
    async getNotifications(req, res) {
        try {
            const { userId } = req.params;
            const { page = 1, limit = 20, type, unreadOnly = false, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Getting notifications for user: ${userId}`);
            console.log(`📢 [NOTIFICATION CONTROLLER] Filters: page=${page}, limit=${limit}, type=${type}, unreadOnly=${unreadOnly}`);
            
            // Build query
            const query = { userId };
            
            if (type) {
                query.type = type;
            }
            
            if (unreadOnly === 'true') {
                query.isRead = false;
            }
            
            // Calculate pagination
            const skip = (parseInt(page) - 1) * parseInt(limit);
            
            // Build sort object
            const sort = {};
            sort[sortBy] = sortOrder === 'desc' ? -1 : 1;
            
            // Get notifications with pagination
            const notifications = await Notification.find(query)
                .populate('fromUserId', 'name profileImage')
                .sort(sort)
                .skip(skip)
                .limit(parseInt(limit));
            
            // Get total count for pagination
            const totalCount = await Notification.countDocuments(query);
            
            // Get unread count
            const unreadCount = await Notification.countDocuments({ 
                userId, 
                isRead: false 
            });
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Found ${notifications.length} notifications (${unreadCount} unread)`);
            
            // Format notifications
            const formattedNotifications = notifications.map(notification => ({
                id: notification._id,
                type: notification.type,
                title: notification.title,
                message: notification.message,
                isRead: notification.isRead,
                priority: notification.priority,
                age: notification.age,
                createdAt: notification.createdAt,
                fromUser: notification.fromUserId ? {
                    id: notification.fromUserId._id,
                    name: notification.fromUserId.name,
                    profileImage: notification.fromUserId.profileImage
                } : null,
                relatedData: notification.relatedData
            }));
            
            const response = {
                success: true,
                data: formattedNotifications,
                pagination: {
                    currentPage: parseInt(page),
                    totalPages: Math.ceil(totalCount / parseInt(limit)),
                    totalCount,
                    unreadCount,
                    hasMore: skip + notifications.length < totalCount
                }
            };
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Complete Response:`, JSON.stringify(response, null, 2));
            
            res.json(response);
            
        } catch (error) {
            console.error('❌ [NOTIFICATION CONTROLLER] Error getting notifications:', error);
            res.status(500).json({
                success: false,
                message: 'Error getting notifications',
                error: error.message
            });
        }
    }

    // Get unread notifications count
    async getUnreadCount(req, res) {
        try {
            const { userId } = req.params;
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Getting unread count for user: ${userId}`);
            
            const unreadCount = await Notification.countDocuments({ 
                userId, 
                isRead: false 
            });
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Unread count: ${unreadCount}`);
            
            const response = {
                success: true,
                unreadCount
            };
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Complete Response:`, JSON.stringify(response, null, 2));
            
            res.json(response);
            
        } catch (error) {
            console.error('❌ [NOTIFICATION CONTROLLER] Error getting unread count:', error);
            res.status(500).json({
                success: false,
                message: 'Error getting unread count',
                error: error.message
            });
        }
    }

    // Mark a single notification as read
    async markAsRead(req, res) {
        try {
            const { notificationId, userId } = req.params;
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Marking notification ${notificationId} as read for user: ${userId}`);
            
            const notification = await Notification.findOne({
                _id: notificationId,
                userId: userId
            });
            
            if (!notification) {
                return res.status(404).json({
                    success: false,
                    message: 'Notification not found'
                });
            }
            
            await notification.markAsRead();
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Notification ${notificationId} marked as read`);
            
            const response = {
                success: true,
                message: 'Notification marked as read',
                notification: notification.getSummary()
            };
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Complete Response:`, JSON.stringify(response, null, 2));
            
            res.json(response);
            
        } catch (error) {
            console.error('❌ [NOTIFICATION CONTROLLER] Error marking notification as read:', error);
            res.status(500).json({
                success: false,
                message: 'Error marking notification as read',
                error: error.message
            });
        }
    }

    // Mark multiple notifications as read
    async markMultipleAsRead(req, res) {
        try {
            const { notificationIds, userId } = req.body;
            
            if (!notificationIds || !Array.isArray(notificationIds)) {
                return res.status(400).json({
                    success: false,
                    message: 'notificationIds array is required'
                });
            }
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Marking ${notificationIds.length} notifications as read for user: ${userId}`);
            
            const result = await Notification.updateMany(
                { 
                    _id: { $in: notificationIds },
                    userId: userId,
                    isRead: false 
                },
                { isRead: true }
            );
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Marked ${result.modifiedCount} notifications as read`);
            
            const response = {
                success: true,
                message: `Marked ${result.modifiedCount} notifications as read`,
                modifiedCount: result.modifiedCount
            };
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Complete Response:`, JSON.stringify(response, null, 2));
            
            res.json(response);
            
        } catch (error) {
            console.error('❌ [NOTIFICATION CONTROLLER] Error marking multiple notifications as read:', error);
            res.status(500).json({
                success: false,
                message: 'Error marking notifications as read',
                error: error.message
            });
        }
    }

    // Mark all notifications as read
    async markAllAsRead(req, res) {
        try {
            const { userId } = req.params;
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Marking all notifications as read for user: ${userId}`);
            
            const result = await Notification.updateMany(
                { userId, isRead: false },
                { isRead: true }
            );
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Marked ${result.modifiedCount} notifications as read`);
            
            const response = {
                success: true,
                message: `Marked ${result.modifiedCount} notifications as read`,
                modifiedCount: result.modifiedCount
            };
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Complete Response:`, JSON.stringify(response, null, 2));
            
            res.json(response);
            
        } catch (error) {
            console.error('❌ [NOTIFICATION CONTROLLER] Error marking all notifications as read:', error);
            res.status(500).json({
                success: false,
                message: 'Error marking all notifications as read',
                error: error.message
            });
        }
    }

    // Mark a notification as unread
    async markAsUnread(req, res) {
        try {
            const { notificationId, userId } = req.params;
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Marking notification ${notificationId} as unread for user: ${userId}`);
            
            const notification = await Notification.findOne({
                _id: notificationId,
                userId: userId
            });
            
            if (!notification) {
                return res.status(404).json({
                    success: false,
                    message: 'Notification not found'
                });
            }
            
            notification.isRead = false;
            await notification.save();
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Notification ${notificationId} marked as unread`);
            
            const response = {
                success: true,
                message: 'Notification marked as unread',
                notification: notification.getSummary()
            };
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Complete Response:`, JSON.stringify(response, null, 2));
            
            res.json(response);
            
        } catch (error) {
            console.error('❌ [NOTIFICATION CONTROLLER] Error marking notification as unread:', error);
            res.status(500).json({
                success: false,
                message: 'Error marking notification as unread',
                error: error.message
            });
        }
    }

    // Delete a single notification
    async deleteNotification(req, res) {
        try {
            const { notificationId, userId } = req.params;
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Deleting notification ${notificationId} for user: ${userId}`);
            
            const notification = await Notification.findOneAndDelete({
                _id: notificationId,
                userId: userId
            });
            
            if (!notification) {
                return res.status(404).json({
                    success: false,
                    message: 'Notification not found'
                });
            }
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Notification ${notificationId} deleted`);
            
            const response = {
                success: true,
                message: 'Notification deleted successfully'
            };
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Complete Response:`, JSON.stringify(response, null, 2));
            
            res.json(response);
            
        } catch (error) {
            console.error('❌ [NOTIFICATION CONTROLLER] Error deleting notification:', error);
            res.status(500).json({
                success: false,
                message: 'Error deleting notification',
                error: error.message
            });
        }
    }

    // Delete multiple notifications
    async deleteMultipleNotifications(req, res) {
        try {
            const { notificationIds, userId } = req.body;
            
            if (!notificationIds || !Array.isArray(notificationIds)) {
                return res.status(400).json({
                    success: false,
                    message: 'notificationIds array is required'
                });
            }
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Deleting ${notificationIds.length} notifications for user: ${userId}`);
            
            const result = await Notification.deleteMany({
                _id: { $in: notificationIds },
                userId: userId
            });
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Deleted ${result.deletedCount} notifications`);
            
            const response = {
                success: true,
                message: `Deleted ${result.deletedCount} notifications`,
                deletedCount: result.deletedCount
            };
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Complete Response:`, JSON.stringify(response, null, 2));
            
            res.json(response);
            
        } catch (error) {
            console.error('❌ [NOTIFICATION CONTROLLER] Error deleting multiple notifications:', error);
            res.status(500).json({
                success: false,
                message: 'Error deleting notifications',
                error: error.message
            });
        }
    }

    // Clear all notifications
    async clearAllNotifications(req, res) {
        try {
            const { userId } = req.params;
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Clearing all notifications for user: ${userId}`);
            
            const result = await Notification.deleteMany({ userId });
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Deleted ${result.deletedCount} notifications`);
            
            const response = {
                success: true,
                message: `Deleted ${result.deletedCount} notifications`,
                deletedCount: result.deletedCount
            };
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Complete Response:`, JSON.stringify(response, null, 2));
            
            res.json(response);
            
        } catch (error) {
            console.error('❌ [NOTIFICATION CONTROLLER] Error clearing all notifications:', error);
            res.status(500).json({
                success: false,
                message: 'Error clearing all notifications',
                error: error.message
            });
        }
    }

    // Get notification statistics
    async getNotificationStats(req, res) {
        try {
            const { userId } = req.params;
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Getting notification stats for user: ${userId}`);
            
            const [
                totalCount,
                unreadCount,
                typeStats,
                priorityStats
            ] = await Promise.all([
                Notification.countDocuments({ userId }),
                Notification.countDocuments({ userId, isRead: false }),
                Notification.aggregate([
                    { $match: { userId } },
                    { $group: { _id: '$type', count: { $sum: 1 } } },
                    { $sort: { count: -1 } }
                ]),
                Notification.aggregate([
                    { $match: { userId } },
                    { $group: { _id: '$priority', count: { $sum: 1 } } },
                    { $sort: { count: -1 } }
                ])
            ]);
            
            const stats = {
                total: totalCount,
                unread: unreadCount,
                read: totalCount - unreadCount,
                byType: typeStats.reduce((acc, stat) => {
                    acc[stat._id] = stat.count;
                    return acc;
                }, {}),
                byPriority: priorityStats.reduce((acc, stat) => {
                    acc[stat._id] = stat.count;
                    return acc;
                }, {})
            };
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Stats:`, stats);
            
            const response = {
                success: true,
                stats
            };
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Complete Response:`, JSON.stringify(response, null, 2));
            
            res.json(response);
            
        } catch (error) {
            console.error('❌ [NOTIFICATION CONTROLLER] Error getting notification stats:', error);
            res.status(500).json({
                success: false,
                message: 'Error getting notification stats',
                error: error.message
            });
        }
    }

    // Get notifications by type
    async getNotificationsByType(req, res) {
        try {
            const { userId, type } = req.params;
            const { page = 1, limit = 20, unreadOnly = false } = req.query;
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Getting ${type} notifications for user: ${userId}`);
            
            // Build query
            const query = { userId, type };
            
            if (unreadOnly === 'true') {
                query.isRead = false;
            }
            
            // Calculate pagination
            const skip = (parseInt(page) - 1) * parseInt(limit);
            
            // Get notifications with pagination
            const notifications = await Notification.find(query)
                .populate('fromUserId', 'name profileImage')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(parseInt(limit));
            
            // Get total count for pagination
            const totalCount = await Notification.countDocuments(query);
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Found ${notifications.length} ${type} notifications`);
            
            // Format notifications
            const formattedNotifications = notifications.map(notification => ({
                id: notification._id,
                type: notification.type,
                title: notification.title,
                message: notification.message,
                isRead: notification.isRead,
                priority: notification.priority,
                age: notification.age,
                createdAt: notification.createdAt,
                fromUser: notification.fromUserId ? {
                    id: notification.fromUserId._id,
                    name: notification.fromUserId.name,
                    profileImage: notification.fromUserId.profileImage
                } : null,
                relatedData: notification.relatedData
            }));
            
            const response = {
                success: true,
                data: formattedNotifications,
                pagination: {
                    currentPage: parseInt(page),
                    totalPages: Math.ceil(totalCount / parseInt(limit)),
                    totalCount,
                    hasMore: skip + notifications.length < totalCount
                }
            };
            
            console.log(`📢 [NOTIFICATION CONTROLLER] Complete Response:`, JSON.stringify(response, null, 2));
            
            res.json(response);
            
        } catch (error) {
            console.error('❌ [NOTIFICATION CONTROLLER] Error getting notifications by type:', error);
            res.status(500).json({
                success: false,
                message: 'Error getting notifications by type',
                error: error.message
            });
        }
    }
}

module.exports = new NotificationController();
