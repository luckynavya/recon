const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../server');
const User = require('../models/User');
const Post = require('../models/Post');
const Followers = require('../models/Followers');

describe('Feed API', () => {
  let testUser;
  let testToken;
  let testPosts = [];

  beforeAll(async () => {
    // Create test user
    testUser = new User({
      name: 'Test User',
      mobile: '1234567890',
      password: 'testpassword',
      interests: ['technology', 'programming', 'flutter'],
      isVerified: true,
      hasPersonalDetails: true,
      hasOccupation: true,
    });
    await testUser.save();
    testToken = testUser.generateToken();

    // Create test posts
    const postData = [
      {
        title: 'Test Post 1',
        description: 'This is a test post about technology',
        author: testUser._id,
        tags: ['technology', 'programming'],
        interests: ['technology'],
        type: 'text',
        category: 'general',
        visibility: 'public',
        isActive: true,
        engagement: {
          totalLikes: 10,
          totalComments: 5,
          totalShares: 2,
          totalViews: 100,
        },
      },
      {
        title: 'Test Post 2',
        description: 'This is another test post about Flutter development',
        author: testUser._id,
        tags: ['flutter', 'mobile'],
        interests: ['programming', 'flutter'],
        type: 'text',
        category: 'general',
        visibility: 'public',
        isActive: true,
        engagement: {
          totalLikes: 15,
          totalComments: 8,
          totalShares: 3,
          totalViews: 150,
        },
      },
      {
        title: 'Test Post 3',
        description: 'Random post content',
        author: testUser._id,
        tags: ['random'],
        interests: ['random'],
        type: 'text',
        category: 'general',
        visibility: 'public',
        isActive: true,
        engagement: {
          totalLikes: 5,
          totalComments: 2,
          totalShares: 1,
          totalViews: 50,
        },
      },
    ];

    for (const data of postData) {
      const post = new Post(data);
      await post.save();
      testPosts.push(post);
    }
  });

  afterAll(async () => {
    // Clean up test data
    await User.deleteMany({ mobile: '1234567890' });
    await Post.deleteMany({ author: testUser._id });
    await Followers.deleteMany({
      $or: [
        { followerId: testUser._id },
        { followingId: testUser._id },
      ],
    });
    await mongoose.connection.close();
  });

  describe('GET /api/feed/:userId', () => {
    it('should return personalized feed for authenticated user', async () => {
      const response = await request(app)
        .get(`/api/feed/${testUser._id}`)
        .set('Authorization', `Bearer ${testToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.posts).toBeInstanceOf(Array);
      expect(response.body.data.meta).toBeDefined();
      expect(response.body.data.meta.totalPosts).toBeGreaterThan(0);
      expect(response.body.data.meta.sourceBreakdown).toBeDefined();
    });

    it('should return 401 for unauthenticated request', async () => {
      await request(app)
        .get(`/api/feed/${testUser._id}`)
        .expect(401);
    });

    it('should return 404 for non-existent user', async () => {
      const fakeUserId = new mongoose.Types.ObjectId();
      await request(app)
        .get(`/api/feed/${fakeUserId}`)
        .set('Authorization', `Bearer ${testToken}`)
        .expect(404);
    });

    it('should respect limit parameter', async () => {
      const response = await request(app)
        .get(`/api/feed/${testUser._id}?limit=2`)
        .set('Authorization', `Bearer ${testToken}`)
        .expect(200);

      expect(response.body.data.posts.length).toBeLessThanOrEqual(2);
    });

    it('should return nextCursor for pagination', async () => {
      const response = await request(app)
        .get(`/api/feed/${testUser._id}?limit=1`)
        .set('Authorization', `Bearer ${testToken}`)
        .expect(200);

      if (response.body.data.posts.length > 0) {
        expect(response.body.data.nextCursor).toBeDefined();
        expect(response.body.data.meta.hasMore).toBe(true);
      }
    });

    it('should handle cursor pagination', async () => {
      // Get first page
      const firstResponse = await request(app)
        .get(`/api/feed/${testUser._id}?limit=1`)
        .set('Authorization', `Bearer ${testToken}`)
        .expect(200);

      if (firstResponse.body.data.nextCursor) {
        // Get second page
        const secondResponse = await request(app)
          .get(`/api/feed/${testUser._id}?limit=1&cursor=${firstResponse.body.data.nextCursor}`)
          .set('Authorization', `Bearer ${testToken}`)
          .expect(200);

        expect(secondResponse.body.data.posts).toBeInstanceOf(Array);
        
        // Ensure no duplicate posts
        const firstPostId = firstResponse.body.data.posts[0]?._id;
        const secondPostId = secondResponse.body.data.posts[0]?._id;
        
        if (firstPostId && secondPostId) {
          expect(firstPostId).not.toBe(secondPostId);
        }
      }
    });

    it('should include source breakdown in meta', async () => {
      const response = await request(app)
        .get(`/api/feed/${testUser._id}`)
        .set('Authorization', `Bearer ${testToken}`)
        .expect(200);

      const sourceBreakdown = response.body.data.meta.sourceBreakdown;
      expect(sourceBreakdown).toBeDefined();
      expect(sourceBreakdown.own).toBeDefined();
      expect(sourceBreakdown.following).toBeDefined();
      expect(sourceBreakdown.mutual).toBeDefined();
      expect(sourceBreakdown.friend_of_friend).toBeDefined();
      expect(sourceBreakdown.interest).toBeDefined();
      expect(sourceBreakdown.random).toBeDefined();
    });

    it('should include response time in meta', async () => {
      const response = await request(app)
        .get(`/api/feed/${testUser._id}`)
        .set('Authorization', `Bearer ${testToken}`)
        .expect(200);

      expect(response.body.data.meta.responseTime).toBeDefined();
      expect(typeof response.body.data.meta.responseTime).toBe('number');
      expect(response.body.data.meta.responseTime).toBeGreaterThan(0);
    });
  });

  describe('Rate Limiting', () => {
    it('should enforce rate limit after exceeding threshold', async () => {
      // Make multiple requests quickly
      const promises = [];
      for (let i = 0; i < 125; i++) {
        promises.push(
          request(app)
            .get(`/api/feed/${testUser._id}`)
            .set('Authorization', `Bearer ${testToken}`)
        );
      }

      const responses = await Promise.all(promises);
      
      // At least one request should be rate limited
      const rateLimitedResponses = responses.filter(r => r.status === 429);
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
      
      if (rateLimitedResponses.length > 0) {
        expect(rateLimitedResponses[0].body.message).toContain('Rate limit exceeded');
      }
    });
  });

  describe('Feed Scoring Algorithm', () => {
    it('should prioritize user\'s own posts', async () => {
      const response = await request(app)
        .get(`/api/feed/${testUser._id}`)
        .set('Authorization', `Bearer ${testToken}`)
        .expect(200);

      const posts = response.body.data.posts;
      const sourceBreakdown = response.body.data.meta.sourceBreakdown;
      
      // User's own posts should be included
      expect(sourceBreakdown.own).toBeGreaterThan(0);
    });

    it('should include posts matching user interests', async () => {
      const response = await request(app)
        .get(`/api/feed/${testUser._id}`)
        .set('Authorization', `Bearer ${testToken}`)
        .expect(200);

      const sourceBreakdown = response.body.data.meta.sourceBreakdown;
      
      // Should find posts matching user interests
      expect(sourceBreakdown.interest).toBeGreaterThan(0);
    });

    it('should fallback to random posts when needed', async () => {
      // Create a user with no interests and no following
      const isolatedUser = new User({
        name: 'Isolated User',
        mobile: '9876543210',
        password: 'testpassword',
        interests: [],
        isVerified: true,
        hasPersonalDetails: true,
        hasOccupation: true,
      });
      await isolatedUser.save();
      const isolatedToken = isolatedUser.generateToken();

      const response = await request(app)
        .get(`/api/feed/${isolatedUser._id}`)
        .set('Authorization', `Bearer ${isolatedToken}`)
        .expect(200);

      const sourceBreakdown = response.body.data.meta.sourceBreakdown;
      
      // Should include random posts
      expect(sourceBreakdown.random).toBeGreaterThan(0);

      // Clean up
      await User.deleteOne({ _id: isolatedUser._id });
    });
  });

  describe('Deduplication', () => {
    it('should not return duplicate posts in single response', async () => {
      const response = await request(app)
        .get(`/api/feed/${testUser._id}`)
        .set('Authorization', `Bearer ${testToken}`)
        .expect(200);

      const posts = response.body.data.posts;
      const postIds = posts.map(p => p._id);
      const uniqueIds = [...new Set(postIds)];
      
      expect(postIds.length).toBe(uniqueIds.length);
    });

    it('should not return duplicate posts across pages', async () => {
      // Get first page
      const firstResponse = await request(app)
        .get(`/api/feed/${testUser._id}?limit=2`)
        .set('Authorization', `Bearer ${testToken}`)
        .expect(200);

      if (firstResponse.body.data.nextCursor) {
        // Get second page
        const secondResponse = await request(app)
          .get(`/api/feed/${testUser._id}?limit=2&cursor=${firstResponse.body.data.nextCursor}`)
          .set('Authorization', `Bearer ${testToken}`)
          .expect(200);

        const firstPageIds = firstResponse.body.data.posts.map(p => p._id);
        const secondPageIds = secondResponse.body.data.posts.map(p => p._id);
        
        // Check for duplicates
        const allIds = [...firstPageIds, ...secondPageIds];
        const uniqueIds = [...new Set(allIds)];
        
        expect(allIds.length).toBe(uniqueIds.length);
      }
    });
  });
});
