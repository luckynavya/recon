const mongoose = require('mongoose');
const Cuts = require('../models/Cuts');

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
 * Build candidate author set (following, mutual, friends-of-friends)
 */
const buildCandidateAuthorSet = async (userId) => {
    try {
        const Followers = require('../models/Followers');
        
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
 * Calculate cut score based on user relationship and engagement
 */
const calculateCutScore = (cut, user, userInterests, followingSet, mutualSet, friendsOfFriendsSet) => {
    let score = 0;
    let sourceType = 'random';
    
    const authorId = cut.user_id._id.toString();
    const userId = user._id.toString();
    
    // Source scoring
    if (authorId === userId) {
        score += 5; // Own cut
        sourceType = 'own';
    } else if (followingSet.has(authorId)) {
        score += 4; // Following
        sourceType = 'following';
    } else if (mutualSet.has(authorId)) {
        score += 4.5; // Mutual follow
        sourceType = 'mutual';
    } else if (friendsOfFriendsSet.has(authorId)) {
        score += 2; // Friend of friend
        sourceType = 'friend_of_friend';
    }
    
    // Interest matching
    const interestMatches = cut.interests.filter(interest => 
        userInterests.includes(interest.toLowerCase())
    ).length;
    score += interestMatches * 3; // Interest match boost
    
    if (interestMatches > 0) {
        sourceType = sourceType === 'random' ? 'interest' : `${sourceType}_interest`;
    }
    
    // Recency decay (24 hours)
    const ageInHours = (Date.now() - new Date(cut.createdAt).getTime()) / (1000 * 60 * 60);
    const recencyDecay = Math.exp(-ageInHours / 24);
    
    // Engagement boost
    const engagementBoost = Math.log(1 + 
        cut.engagement.likesCount + 
        (cut.engagement.commentsCount * 1.5) + 
        (cut.engagement.sharesCount * 2)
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
 * Build MongoDB aggregation pipeline for cuts feed
 */
const buildCutsFeedAggregationPipeline = (candidateAuthors, userInterests, limit, cursorData) => {
    const pipeline = [];
    
    // Match stage - get cuts from candidate authors or with matching interests
    const matchConditions = {
        isActive: true,
        visibility: 'public'
    };
    
    // Add author conditions
    if (candidateAuthors.all.size > 0) {
        matchConditions.$or = [
            { user_id: { $in: Array.from(candidateAuthors.all) } }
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
    
    // Lookup user details
    pipeline.push({
        $lookup: {
            from: 'users',
            localField: 'user_id',
            foreignField: '_id',
            as: 'user_id',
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
    
    // Unwind user
    pipeline.push({ $unwind: '$user_id' });
    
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
                    '$engagement.likesCount',
                    { $multiply: ['$engagement.commentsCount', 1.5] },
                    { $multiply: ['$engagement.sharesCount', 2] }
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
 * Get random cuts to fill remaining slots
 */
const getRandomCuts = async (count, excludeIds = []) => {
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
                    localField: 'user_id',
                    foreignField: '_id',
                    as: 'user_id',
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
            { $unwind: '$user_id' },
            { $sample: { size: count } }
        ];
        
        return await Cuts.aggregate(pipeline);
    } catch (error) {
        console.error('Error getting random cuts:', error);
        return [];
    }
};

/**
 * Deduplicate cuts by _id
 */
const deduplicateCuts = (cuts) => {
    const seen = new Set();
    return cuts.filter(cut => {
        const id = cut._id.toString();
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
const calculateCutsSourceBreakdown = (cuts) => {
    const breakdown = {
        own: 0,
        following: 0,
        mutual: 0,
        friend_of_friend: 0,
        interest: 0,
        random: 0
    };
    
    cuts.forEach(cut => {
        const sourceType = cut.sourceType || 'random';
        if (breakdown.hasOwnProperty(sourceType)) {
            breakdown[sourceType]++;
        } else {
            breakdown.random++;
        }
    });
    
    return breakdown;
};

module.exports = {
    decodeCursor,
    encodeCursor,
    buildCandidateAuthorSet,
    calculateCutScore,
    buildCutsFeedAggregationPipeline,
    getRandomCuts,
    deduplicateCuts,
    calculateCutsSourceBreakdown
};
