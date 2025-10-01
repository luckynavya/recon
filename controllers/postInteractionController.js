const Post = require('../models/Post');
const User = require('../models/User');
const Notification = require('../models/Notification');

/**
 * Toggle like on a post
 */
const toggleLike = async (req, res) => {
  try {
    const { postId } = req.params;
    const userId = req.user.id;

    console.log(`👍 [LIKE] User ${userId} toggling like on post ${postId}`);

    // Find the post
    const post = await Post.findById(postId);
    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check if user already liked the post
    const existingLikeIndex = post.likes.findIndex(
      like => like.user.toString() === userId
    );

    let isLiked = false;
    let totalLikes = post.likes.length;

    if (existingLikeIndex > -1) {
      // Remove like
      post.likes.splice(existingLikeIndex, 1);
      post.engagement.totalLikes = post.likes.length;
      totalLikes = post.likes.length;
      isLiked = false;
      console.log(`👍 [LIKE] Like removed. Total likes: ${totalLikes}`);
    } else {
      // Add like
      post.likes.push({
        user: userId,
        likedAt: new Date()
      });
      post.engagement.totalLikes = post.likes.length;
      totalLikes = post.likes.length;
      isLiked = true;
      console.log(`👍 [LIKE] Like added. Total likes: ${totalLikes}`);
    }

    // Save the post
    await post.save();

    // Create notification if post was liked (not unliked)
    if (isLiked) {
      try {
        await Notification.createPostLikeNotification(
          post.author.toString(),
          postId,
          userId
        );
        console.log(`📢 [NOTIFICATION] Post like notification created for post ${postId}`);
      } catch (notificationError) {
        console.error('❌ [NOTIFICATION] Error creating post like notification:', notificationError);
        // Don't fail the like operation if notification fails
      }
    }

    res.json({
      success: true,
      data: {
        isLiked,
        totalLikes,
        postId
      },
      message: isLiked ? 'Post liked' : 'Post unliked'
    });

  } catch (error) {
    console.error('❌ [LIKE] Error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to toggle like',
      error: error.message
    });
  }
};

/**
 * Add comment to a post
 */
const addComment = async (req, res) => {
  try {
    const { postId } = req.params;
    const { content } = req.body;
    const userId = req.user.id;

    console.log(`💬 [COMMENT] User ${userId} adding comment to post ${postId}`);

    if (!content || content.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Comment content is required'
      });
    }

    // Find the post
    const post = await Post.findById(postId);
    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Get user details for the comment
    const user = await User.findById(userId).select('name profileImage');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Create comment
    const newComment = {
      user: userId,
      content: content.trim(),
      createdAt: new Date()
    };

    // Add comment to post
    post.comments.push(newComment);
    post.engagement.totalComments = post.comments.length;

    // Save the post
    await post.save();

    // Create notification for comment
    try {
      await Notification.createPostCommentNotification(
        post.author.toString(),
        postId,
        userId,
        post.comments[post.comments.length - 1]._id
      );
      console.log(`📢 [NOTIFICATION] Post comment notification created for post ${postId}`);
    } catch (notificationError) {
      console.error('❌ [NOTIFICATION] Error creating post comment notification:', notificationError);
      // Don't fail the comment operation if notification fails
    }

    // Return comment with user details
    const commentWithUser = {
      _id: post.comments[post.comments.length - 1]._id,
      user: {
        _id: user._id,
        name: user.name,
        profileImage: user.profileImage
      },
      content: newComment.content,
      createdAt: newComment.createdAt
    };

    res.json({
      success: true,
      data: {
        comment: commentWithUser,
        totalComments: post.engagement.totalComments,
        postId
      },
      message: 'Comment added successfully'
    });

  } catch (error) {
    console.error('❌ [COMMENT] Error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add comment',
      error: error.message
    });
  }
};

/**
 * Get comments for a post
 */
const getComments = async (req, res) => {
  try {
    const { postId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    console.log(`💬 [COMMENTS] Getting comments for post ${postId}`);

    const post = await Post.findById(postId)
      .populate('comments.user', 'name profileImage')
      .select('comments');

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Paginate comments
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    const paginatedComments = post.comments.slice(startIndex, endIndex);

    res.json({
      success: true,
      data: {
        comments: paginatedComments,
        totalComments: post.comments.length,
        hasMore: endIndex < post.comments.length,
        page: parseInt(page),
        limit: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('❌ [COMMENTS] Error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get comments',
      error: error.message
    });
  }
};

/**
 * Toggle save on a post
 */
const toggleSave = async (req, res) => {
  try {
    const { postId } = req.params;
    const userId = req.user.id;

    console.log(`🔖 [SAVE] User ${userId} toggling save on post ${postId}`);

    // Find the user
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if post exists
    const post = await Post.findById(postId);
    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Initialize savedPosts array if it doesn't exist
    if (!user.savedPosts) {
      user.savedPosts = [];
    }

    // Check if post is already saved
    const existingSaveIndex = user.savedPosts.findIndex(
      savedPost => savedPost.toString() === postId
    );

    let isSaved = false;

    if (existingSaveIndex > -1) {
      // Remove from saved
      user.savedPosts.splice(existingSaveIndex, 1);
      isSaved = false;
      console.log(`🔖 [SAVE] Post removed from saved`);
    } else {
      // Add to saved
      user.savedPosts.push(postId);
      isSaved = true;
      console.log(`🔖 [SAVE] Post added to saved`);
    }

    // Save the user
    await user.save();

    res.json({
      success: true,
      data: {
        isSaved,
        postId
      },
      message: isSaved ? 'Post saved' : 'Post unsaved'
    });

  } catch (error) {
    console.error('❌ [SAVE] Error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to toggle save',
      error: error.message
    });
  }
};

/**
 * Get saved posts for a user
 */
const getSavedPosts = async (req, res) => {
  try {
    const userId = req.user.id;
    const { page = 1, limit = 20 } = req.query;

    console.log(`🔖 [SAVED] Getting saved posts for user ${userId}`);

    const user = await User.findById(userId).populate({
      path: 'savedPosts',
      populate: {
        path: 'author',
        select: 'name profileImage'
      },
      options: {
        sort: { createdAt: -1 },
        skip: (page - 1) * limit,
        limit: parseInt(limit)
      }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.json({
      success: true,
      data: {
        posts: user.savedPosts || [],
        totalPosts: user.savedPosts ? user.savedPosts.length : 0,
        hasMore: user.savedPosts && user.savedPosts.length > page * limit,
        page: parseInt(page),
        limit: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('❌ [SAVED] Error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get saved posts',
      error: error.message
    });
  }
};

// Get user's saved post IDs for initialization
const getSavedPostIds = async (req, res) => {
  try {
    const userId = req.user.id;
    
    console.log(`🔖 [SAVED] Getting saved post IDs for user ${userId}`);

    const user = await User.findById(userId).select('savedPosts');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const savedPostIds = user.savedPosts.map(postId => postId.toString());

    res.json({
      success: true,
      data: savedPostIds,
      message: 'Saved post IDs retrieved successfully'
    });

  } catch (error) {
    console.error('❌ [SAVED] Error getting saved post IDs:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get saved post IDs',
      error: error.message
    });
  }
};

module.exports = {
  toggleLike,
  addComment,
  getComments,
  toggleSave,
  getSavedPosts,
  getSavedPostIds
};
