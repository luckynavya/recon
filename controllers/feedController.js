const mongoose = require('mongoose');
const Post = require('../models/Post');
const User = require('../models/User');
const Followers = require('../models/Followers');

// In-memory storage as Redis alternative
const memoryStore = {
  // Rate limiting storage
  rateLimits: new Map(),
  
  // Cache storage
  cache: new Map(),
  
  // Cleanup intervals
  cleanupInterval: null,
  
  // Initialize cleanup
  init() {
    // Clean up expired entries every 5 minutes
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 5 * 60 * 1000);
    console.log('✅ In-memory storage initialized');
  },
  
  // Cleanup expired entries
  cleanup() {
    const now = Date.now();
    
    // Clean rate limits
    for (const [key, data] of this.rateLimits.entries()) {
      if (data.expiresAt < now) {
        this.rateLimits.delete(key);
      }
    }
    
    // Clean cache
    for (const [key, data] of this.cache.entries()) {
      if (data.expiresAt < now) {
        this.cache.delete(key);
      }
    }
  },
  
  // Rate limiting methods
  async incr(key) {
    const now = Date.now();
    const data = this.rateLimits.get(key) || { count: 0, expiresAt: now + (60 * 1000) }; // 1 minute TTL
    data.count++;
    this.rateLimits.set(key, data);
    return data.count;
  },
  
  async expire(key, seconds) {
    const data = this.rateLimits.get(key);
    if (data) {
      data.expiresAt = Date.now() + (seconds * 1000);
      this.rateLimits.set(key, data);
    }
  },
  
  // Cache methods
  async get(key) {
    const data = this.cache.get(key);
    if (data && data.expiresAt > Date.now()) {
      return data.value;
    }
    if (data) {
      this.cache.delete(key); // Remove expired
    }
    return null;
  },
  
  async setex(key, seconds, value) {
    const expiresAt = Date.now() + (seconds * 1000);
    this.cache.set(key, { value, expiresAt });
  },
  
  // Check if storage is available
  get isOpen() {
    return true; // Always available
  }
};

// Initialize memory store
memoryStore.init();

// Rate limiting configuration
const RATE_LIMIT_WINDOW = 60; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 120; // 120 requests per minute

// Feed configuration
const FEED_CACHE_TTL = 5; // 5 seconds cache
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

// Scoring weights
const SCORING_WEIGHTS = {
  OWN_POST: 5,
  FOLLOWING: 4,
  MUTUAL_FOLLOW: 4.5,
  FRIEND_OF_FRIEND: 2,
  INTEREST_MATCH: 3,
  RECENCY_DECAY_HOURS: 24,
  ENGAGEMENT_BOOST: 1
};

/**
 * Rate limiting middleware
 */
const rateLimit = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const key = `rate_limit:feed:${userId}`;
    const current = await memoryStore.incr(key);
    
    if (current === 1) {
      await memoryStore.expire(key, RATE_LIMIT_WINDOW);
    }
    
    if (current > RATE_LIMIT_MAX_REQUESTS) {
      return res.status(429).json({
        success: false,
        message: 'Rate limit exceeded. Please try again later.',
        retryAfter: RATE_LIMIT_WINDOW
      });
    }
    
    next();
  } catch (error) {
    console.error('Rate limit error:', error);
    next(); // Continue on error
  }
};

/**
 * Decode cursor for pagination
 */
const decodeCursor = (cursor) => {
  if (!cursor) return null;
  try {
    const decoded = Buffer.from(cursor, 'base64').toString('utf8');
    return JSON.parse(decoded);
  } catch (error) {
    console.error('Invalid cursor:', error);
    return null;
  }
};

/**
 * Encode cursor for pagination
 */
const encodeCursor = (lastCreatedAt, lastId) => {
  const cursor = {
    lastCreatedAt: lastCreatedAt.toISOString(),
    lastId: lastId.toString()
  };
  return Buffer.from(JSON.stringify(cursor)).toString('base64');
};

/**
 * Calculate post score based on user relationship and engagement
 */
const calculatePostScore = (post, user, userInterests, followingSet, mutualSet, friendsOfFriendsSet) => {
  let score = 0;
  let sourceType = 'random';
  
  const authorId = post.author._id.toString();
  const userId = user._id.toString();
  
  // Source scoring
  if (authorId === userId) {
    score += SCORING_WEIGHTS.OWN_POST;
    sourceType = 'own';
  } else if (followingSet.has(authorId)) {
    score += SCORING_WEIGHTS.FOLLOWING;
    sourceType = 'following';
  } else if (mutualSet.has(authorId)) {
    score += SCORING_WEIGHTS.MUTUAL_FOLLOW;
    sourceType = 'mutual';
  } else if (friendsOfFriendsSet.has(authorId)) {
    score += SCORING_WEIGHTS.FRIEND_OF_FRIEND;
    sourceType = 'friend_of_friend';
  }
  
  // Interest matching
  const interestMatches = post.interests.filter(interest => 
    userInterests.includes(interest.toLowerCase())
  ).length;
  score += interestMatches * SCORING_WEIGHTS.INTEREST_MATCH;
  
  if (interestMatches > 0) {
    sourceType = sourceType === 'random' ? 'interest' : `${sourceType}_interest`;
  }
  
  // Recency decay
  const ageInHours = (Date.now() - new Date(post.createdAt).getTime()) / (1000 * 60 * 60);
  const recencyDecay = Math.exp(-ageInHours / SCORING_WEIGHTS.RECENCY_DECAY_HOURS);
  
  // Engagement boost
  const engagementBoost = Math.log(1 + 
    post.engagement.totalLikes + 
    (post.engagement.totalComments * 1.5) + 
    (post.engagement.totalShares * 2)
  );
  
  const finalScore = (score * recencyDecay) + engagementBoost;
  
  return {
    score: finalScore,
    sourceType,
    interestMatches,
    recencyDecay,
    engagementBoost
  };
};

/**
 * Get personalized feed for user
 */
exports.getPersonalizedFeed = async (req, res) => {
  try {
    const startTime = Date.now();
    const userId = req.params.userId;
    const limit = Math.min(parseInt(req.body.limit) || DEFAULT_LIMIT, MAX_LIMIT);
    const cursor = req.body.cursor;
    
    console.log(`🎯 [FEED DEBUG] Getting feed for userId: ${userId}, limit: ${limit}, cursor: ${cursor ? 'provided' : 'none'}`);
    
    // Validate user
    const user = await User.findById(userId).select('interests name');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    // Check cache first
    try {
      const cacheKey = `feed:${userId}:${limit}:${cursor || 'initial'}`;
      const cachedFeed = await memoryStore.get(cacheKey);
      
      if (cachedFeed) {
        console.log(`📦 [FEED DEBUG] Returning cached feed`);
        const feedData = JSON.parse(cachedFeed);
        return res.json({
          success: true,
          data: feedData,
          meta: {
            ...feedData.meta,
            cached: true,
            responseTime: Date.now() - startTime
          }
        });
      }
    } catch (cacheError) {
      console.log('⚠️ Cache read error, continuing without cache:', cacheError.message);
    }
    
    // Build candidate author set
    const candidateAuthors = await buildCandidateAuthorSet(userId);
    console.log(`👥 [FEED DEBUG] Candidate authors: ${candidateAuthors.size} users`);
    
    // Decode cursor for pagination
    const cursorData = decodeCursor(cursor);
    
    // Build aggregation pipeline
    const pipeline = buildFeedAggregationPipeline(
      candidateAuthors,
      user.interests || [],
      limit,
      cursorData
    );
    
    // Execute aggregation
    const posts = await Post.aggregate(pipeline);
    console.log(`📝 [FEED DEBUG] Found ${posts.length} posts from aggregation`);
    
    // Calculate scores and categorize
    const scoredPosts = posts.map(post => {
      const scoring = calculatePostScore(
        post,
        user,
        user.interests || [],
        candidateAuthors.following,
        candidateAuthors.mutual,
        candidateAuthors.friendsOfFriends
      );
      
      return {
        ...post,
        feedScore: scoring.score,
        sourceType: scoring.sourceType,
        interestMatches: scoring.interestMatches
      };
    });
    
    // Sort by score and apply final limit
    scoredPosts.sort((a, b) => {
      if (b.feedScore !== a.feedScore) {
        return b.feedScore - a.feedScore;
      }
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
    
    const finalPosts = scoredPosts.slice(0, limit);
    
    // Fill remaining slots with random posts if needed
    let randomPosts = [];
    if (finalPosts.length < limit) {
      const excludeIds = finalPosts.map(p => p._id);
      randomPosts = await getRandomPosts(limit - finalPosts.length, excludeIds);
      console.log(`🎲 [FEED DEBUG] Added ${randomPosts.length} random posts`);
    }
    
    // Combine and deduplicate
    const allPosts = [...finalPosts, ...randomPosts];
    const uniquePosts = deduplicatePosts(allPosts);
    const finalResult = uniquePosts.slice(0, limit);
    
    // Generate next cursor
    let nextCursor = null;
    if (finalResult.length === limit) {
      const lastPost = finalResult[finalResult.length - 1];
      nextCursor = encodeCursor(lastPost.createdAt, lastPost._id);
    }
    
    // Calculate source breakdown
    const sourceBreakdown = calculateSourceBreakdown(finalResult);
    
    // Prepare response
    const feedData = {
      posts: finalResult,
      nextCursor,
      meta: {
        totalPosts: finalResult.length,
        sourceBreakdown,
        hasMore: nextCursor !== null,
        responseTime: Date.now() - startTime
      }
    };
    
    // Cache the result
    try {
      const cacheKey = `feed:${userId}:${limit}:${cursor || 'initial'}`;
      await memoryStore.setex(cacheKey, FEED_CACHE_TTL, JSON.stringify(feedData));
      console.log(`💾 [FEED DEBUG] Cached feed data`);
    } catch (cacheError) {
      console.log('⚠️ Cache write error:', cacheError.message);
    }
    
    console.log(`✅ [FEED DEBUG] Feed generated successfully in ${Date.now() - startTime}ms`);
    
    res.json({
      success: true,
      data: feedData
    });
    
  } catch (error) {
    console.error('❌ [FEED ERROR] Get personalized feed failed:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get personalized feed',
      error: error.message
    });
  }
};

/**
 * Build candidate author set (following, mutual, friends-of-friends)
 */
const buildCandidateAuthorSet = async (userId) => {
  try {
    // Get following users
    const following = await Followers.find({
      followerId: userId,
      status: 'accepted',
      isActive: true
    }).select('followingId');
    
    const followingIds = following.map(f => f.followingId.toString());
    const followingSet = new Set(followingIds);
    
    // Get followers (for mutual connections)
    const followers = await Followers.find({
      followingId: userId,
      status: 'accepted',
      isActive: true
    }).select('followerId');
    
    const followerIds = followers.map(f => f.followerId.toString());
    const mutualSet = new Set(
      followingIds.filter(id => followerIds.includes(id))
    );
    
    // Get friends-of-friends (limited to 200 for performance)
    const friendsOfFriends = new Set();
    if (followingIds.length > 0) {
      const friendsOfFriendsData = await Followers.find({
        followerId: { $in: followingIds },
        status: 'accepted',
        isActive: true
      }).select('followingId').limit(200);
      
      friendsOfFriendsData.forEach(f => {
        const friendId = f.followingId.toString();
        if (friendId !== userId && !followingSet.has(friendId)) {
          friendsOfFriends.add(friendId);
        }
      });
    }
    
    return {
      following: followingSet,
      mutual: mutualSet,
      friendsOfFriends: friendsOfFriends,
      all: new Set([userId, ...followingIds, ...Array.from(friendsOfFriends)])
    };
    
  } catch (error) {
    console.error('Error building candidate author set:', error);
    return {
      following: new Set(),
      mutual: new Set(),
      friendsOfFriends: new Set(),
      all: new Set([userId])
    };
  }
};

/**
 * Build MongoDB aggregation pipeline for feed
 */
const buildFeedAggregationPipeline = (candidateAuthors, userInterests, limit, cursorData) => {
  const pipeline = [];
  
  // Match stage - get posts from candidate authors or with matching interests
  const matchConditions = {
    isActive: true,
    visibility: 'public'
  };
  
  // Add author conditions
  if (candidateAuthors.all.size > 0) {
    matchConditions.$or = [
      { author: { $in: Array.from(candidateAuthors.all) } }
    ];
    
    // Add interest matching if user has interests
    if (userInterests.length > 0) {
      matchConditions.$or.push({
        interests: { $in: userInterests.map(i => i.toLowerCase()) }
      });
    }
  }
  
  // Add cursor conditions for pagination
  if (cursorData) {
    matchConditions.$or = matchConditions.$or || [];
    matchConditions.$and = [
      {
        $or: [
          { createdAt: { $lt: new Date(cursorData.lastCreatedAt) } },
          {
            createdAt: new Date(cursorData.lastCreatedAt),
            _id: { $lt: new mongoose.Types.ObjectId(cursorData.lastId) }
          }
        ]
      }
    ];
  }
  
  pipeline.push({ $match: matchConditions });
  
  // Lookup author details
  pipeline.push({
    $lookup: {
      from: 'users',
      localField: 'author',
      foreignField: '_id',
      as: 'author',
      pipeline: [
        {
          $project: {
            name: 1,
            profileImage: 1,
            interests: 1
          }
        }
      ]
    }
  });
  
  // Unwind author
  pipeline.push({ $unwind: '$author' });
  
  // Add computed fields for scoring
  pipeline.push({
    $addFields: {
      // Calculate age in hours
      ageInHours: {
        $divide: [
          { $subtract: [new Date(), '$createdAt'] },
          1000 * 60 * 60
        ]
      },
      // Calculate engagement score
      engagementScore: {
        $add: [
          '$engagement.totalLikes',
          { $multiply: ['$engagement.totalComments', 1.5] },
          { $multiply: ['$engagement.totalShares', 2] }
        ]
      }
    }
  });
  
  // Sort by creation date (for cursor pagination)
  pipeline.push({ $sort: { createdAt: -1, _id: -1 } });
  
  // Limit to get more than needed (for scoring and filtering)
  pipeline.push({ $limit: limit * 3 });
  
  return pipeline;
};

/**
 * Get random posts to fill remaining slots
 */
const getRandomPosts = async (count, excludeIds = []) => {
  try {
    const pipeline = [
      {
        $match: {
          isActive: true,
          visibility: 'public',
          _id: { $nin: excludeIds }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: 'author',
          foreignField: '_id',
          as: 'author',
          pipeline: [
            {
              $project: {
                name: 1,
                profileImage: 1,
                interests: 1
              }
            }
          ]
        }
      },
      { $unwind: '$author' },
      { $sample: { size: count } }
    ];
    
    return await Post.aggregate(pipeline);
  } catch (error) {
    console.error('Error getting random posts:', error);
    return [];
  }
};

/**
 * Deduplicate posts by _id
 */
const deduplicatePosts = (posts) => {
  const seen = new Set();
  return posts.filter(post => {
    const id = post._id.toString();
    if (seen.has(id)) {
      return false;
    }
    seen.add(id);
    return true;
  });
};

/**
 * Calculate source breakdown for analytics
 */
const calculateSourceBreakdown = (posts) => {
  const breakdown = {
    own: 0,
    following: 0,
    mutual: 0,
    friend_of_friend: 0,
    interest: 0,
    random: 0
  };
  
  posts.forEach(post => {
    const sourceType = post.sourceType || 'random';
    if (breakdown.hasOwnProperty(sourceType)) {
      breakdown[sourceType]++;
    } else {
      breakdown.random++;
    }
  });
  
  return breakdown;
};

// Export rate limiting middleware
exports.rateLimit = rateLimit;
